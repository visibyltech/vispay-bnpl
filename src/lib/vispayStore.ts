import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, PRIMARY_ADMIN_EMAIL } from './firebase.ts';
import { handleFirestoreError, OperationType } from './firestoreErrors.ts';
import {
  calculateBnplBreakdown,
  DEFAULT_PROVIDERS,
  generateCode,
  getProviderById,
  round2,
  sanitizeId,
  VISPAY_COMMISSION_RATE,
} from './finance.ts';
import { generateRandomApiKey, generateWebhookSecret, sha256Hex } from './crypto.ts';
import type {
  ApiKeyRecord,
  AuditLogRecord,
  Currency,
  HostedCheckoutSession,
  LedgerEntry,
  Merchant,
  ProviderConfig,
  ProviderId,
  SettlementMode,
  SettlementRecord,
  SubscriptionTier,
  TeamMemberRecord,
  TransactionRecord,
  UserProfile,
  VerificationStatus,
  WebhookEventRecord,
} from './types.ts';

function sortByCreatedDesc<T extends { createdAt?: unknown }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const toMs = (v: unknown) => {
      if (!v) return 0;
      if (typeof v === 'object' && v !== null && 'toMillis' in v && typeof (v as { toMillis: () => number }).toMillis === 'function') {
        return (v as { toMillis: () => number }).toMillis();
      }
      if (v instanceof Date) return v.getTime();
      if (typeof v === 'string') return new Date(v).getTime() || 0;
      return 0;
    };
    return toMs(b.createdAt) - toMs(a.createdAt);
  });
}

export async function isAuthorizedAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if ((user.email || '').toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureUserProfile(user: User, isAdmin: boolean): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: UserProfile = {
      uid: user.uid,
      email: user.email || '',
      displayName: (user.displayName || user.email?.split('@')[0] || 'VisPay User').slice(0, 120),
      role: isAdmin ? 'admin' : 'merchant',
      merchantId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createAuditLog(input: {
  user: User;
  actorRole: 'merchant' | 'admin';
  merchantId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  severity?: 'info' | 'warning' | 'critical';
}): Promise<void> {
  const id = sanitizeId('aud');
  const path = `auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorUid: input.user.uid,
      actorEmail: (input.user.email || 'unknown@vispay.local').slice(0, 160),
      actorRole: input.actorRole,
      merchantId: input.merchantId.slice(0, 128),
      action: input.action.slice(0, 80),
      resourceType: input.resourceType.slice(0, 60),
      resourceId: input.resourceId.slice(0, 128),
      summary: input.summary.slice(0, 260),
      severity: input.severity ?? 'info',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchProviders(): Promise<ProviderConfig[]> {
  const path = 'providers';
  try {
    const snap = await getDocs(query(collection(db, path), limit(20)));
    if (snap.empty) {
      return DEFAULT_PROVIDERS;
    }
    return snap.docs.map((d) => d.data() as ProviderConfig);
  } catch {
    return DEFAULT_PROVIDERS;
  }
}

export async function seedDefaultProvidersIfAdmin(user: User): Promise<void> {
  const path = 'providers';
  try {
    const batch = writeBatch(db);
    for (const p of DEFAULT_PROVIDERS) {
      batch.set(doc(db, path, p.id), {
        ...p,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await createAuditLog({
      user,
      actorRole: 'admin',
      merchantId: '',
      action: 'providers.initialized',
      resourceType: 'provider',
      resourceId: 'catalog',
      summary: 'Initialized default BNPL provider configurations (CredPal, Credit Direct, VisPay Flex).',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProviderConfig(
  user: User,
  provider: ProviderConfig
): Promise<void> {
  const path = `providers/${provider.id}`;
  try {
    await setDoc(doc(db, 'providers', provider.id), {
      id: provider.id,
      name: provider.name.slice(0, 80),
      code: provider.code.slice(0, 40),
      enabled: provider.enabled,
      sandboxAvailable: provider.sandboxAvailable,
      minAmount: Math.max(0, Number(provider.minAmount)),
      maxAmount: Math.max(Number(provider.minAmount), Number(provider.maxAmount)),
      maxTenorMonths: Math.max(1, Math.min(36, Math.round(Number(provider.maxTenorMonths)))),
      interestRateMonthly: Math.max(0, Math.min(0.5, Number(provider.interestRateMonthly))),
      providerFeeRate: Math.max(0, Math.min(0.25, Number(provider.providerFeeRate))),
      approvalRate: Math.max(0, Math.min(100, Number(provider.approvalRate))),
      avgFundingTime: provider.avgFundingTime.slice(0, 40),
      description: provider.description.slice(0, 240),
      updatedAt: serverTimestamp(),
    });
    await createAuditLog({
      user,
      actorRole: 'admin',
      merchantId: '',
      action: 'provider.updated',
      resourceType: 'provider',
      resourceId: provider.id,
      summary: `Updated ${provider.name} (${provider.enabled ? 'enabled' : 'disabled'}, fee ${(provider.providerFeeRate * 100).toFixed(2)}%).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function registerMerchant(
  user: User,
  input: {
    businessName: string;
    businessEmail: string;
    category: string;
    country: string;
    rcNumber: string;
    websiteUrl: string;
    settlementBank: string;
    settlementAccount: string;
    settlementMode: SettlementMode;
    instantPayoutPercent: number;
    subscriptionTier: SubscriptionTier;
    webhookUrl: string;
  },
  isAdmin: boolean
): Promise<{ merchant: Merchant; initialSecretKey: string; initialPublicKey: string; initialWebhookSecret: string }> {
  const merchantId = sanitizeId('mch');
  const merchantCode = generateCode('VSP-MCH');
  const webhook = generateWebhookSecret();
  const path = `merchants/${merchantId}`;

  const merchant: Merchant = {
    id: merchantId,
    merchantCode,
    ownerUid: user.uid,
    businessName: input.businessName.trim().slice(0, 120),
    businessEmail: input.businessEmail.trim().slice(0, 160),
    category: input.category.trim().slice(0, 80),
    country: input.country.trim().slice(0, 60),
    rcNumber: input.rcNumber.trim().slice(0, 60),
    websiteUrl: input.websiteUrl.trim().slice(0, 240),
    settlementBank: input.settlementBank.trim().slice(0, 100),
    settlementAccount: input.settlementAccount.trim().slice(0, 30),
    verificationStatus: 'pending',
    subscriptionTier: input.subscriptionTier,
    subscriptionStatus: 'trialing',
    commissionRate: VISPAY_COMMISSION_RATE,
    settlementMode: input.settlementMode,
    instantPayoutPercent: Math.max(0, Math.min(100, Number(input.instantPayoutPercent) || 70)),
    webhookUrl: input.webhookUrl.trim().slice(0, 240),
    webhookSecretHint: webhook.hint,
    environment: 'sandbox',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'merchants', merchantId), merchant);
    await updateDoc(doc(db, 'users', user.uid), {
      merchantId,
      updatedAt: serverTimestamp(),
    });

    // Provision initial sandbox public + secret API keys (storing only SHA-256 hashes)
    const pubGen = generateRandomApiKey('sandbox', 'public');
    const secGen = generateRandomApiKey('sandbox', 'secret');
    const pubId = sanitizeId('key');
    const secId = sanitizeId('key');
    const pubHash = await sha256Hex(pubGen.rawKey);
    const secHash = await sha256Hex(secGen.rawKey);

    const keyBatch = writeBatch(db);
    keyBatch.set(doc(db, 'apiKeys', pubId), {
      id: pubId,
      merchantId,
      ownerUid: user.uid,
      label: 'Default Sandbox Publishable Key',
      environment: 'sandbox',
      keyType: 'public',
      prefix: pubGen.prefix,
      keyHash: pubHash,
      maskedValue: pubGen.maskedValue,
      status: 'active',
      createdAt: serverTimestamp(),
      lastUsedAt: 'Never',
    });
    keyBatch.set(doc(db, 'apiKeys', secId), {
      id: secId,
      merchantId,
      ownerUid: user.uid,
      label: 'Default Sandbox Secret Key',
      environment: 'sandbox',
      keyType: 'secret',
      prefix: secGen.prefix,
      keyHash: secHash,
      maskedValue: secGen.maskedValue,
      status: 'active',
      createdAt: serverTimestamp(),
      lastUsedAt: 'Never',
    });

    const ownerTeamId = sanitizeId('tm');
    keyBatch.set(doc(db, 'teamMembers', ownerTeamId), {
      id: ownerTeamId,
      merchantId,
      merchantOwnerUid: user.uid,
      name: (user.displayName || input.businessName).slice(0, 120),
      email: (user.email || input.businessEmail).slice(0, 160),
      role: 'owner',
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await keyBatch.commit();

    await createAuditLog({
      user,
      actorRole: isAdmin ? 'admin' : 'merchant',
      merchantId,
      action: 'merchant.onboarded',
      resourceType: 'merchant',
      resourceId: merchantId,
      summary: `Registered merchant ${merchant.businessName} (${merchantCode}) with sandbox API keys.`,
    });

    return {
      merchant,
      initialPublicKey: pubGen.rawKey,
      initialSecretKey: secGen.rawKey,
      initialWebhookSecret: webhook.rawSecret,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMerchantProfile(
  user: User,
  merchant: Merchant,
  updates: Partial<
    Pick<
      Merchant,
      | 'businessName'
      | 'businessEmail'
      | 'category'
      | 'country'
      | 'rcNumber'
      | 'websiteUrl'
      | 'settlementBank'
      | 'settlementAccount'
      | 'subscriptionTier'
      | 'subscriptionStatus'
      | 'settlementMode'
      | 'instantPayoutPercent'
      | 'webhookUrl'
      | 'webhookSecretHint'
      | 'environment'
    >
  >,
  actionLabel = 'merchant.updated'
): Promise<void> {
  const path = `merchants/${merchant.id}`;
  try {
    await updateDoc(doc(db, 'merchants', merchant.id), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    await createAuditLog({
      user,
      actorRole: 'merchant',
      merchantId: merchant.id,
      action: actionLabel,
      resourceType: 'merchant',
      resourceId: merchant.id,
      summary: `Updated merchant configuration for ${merchant.businessName}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateMerchantVerification(
  user: User,
  merchant: Merchant,
  verificationStatus: VerificationStatus
): Promise<void> {
  const path = `merchants/${merchant.id}`;
  try {
    await updateDoc(doc(db, 'merchants', merchant.id), {
      verificationStatus,
      updatedAt: serverTimestamp(),
    });
    await createAuditLog({
      user,
      actorRole: 'admin',
      merchantId: merchant.id,
      action: `merchant.${verificationStatus}`,
      resourceType: 'merchant',
      resourceId: merchant.id,
      summary: `Set ${merchant.businessName} verification status to ${verificationStatus}.`,
      severity: verificationStatus === 'suspended' || verificationStatus === 'rejected' ? 'warning' : 'info',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createMerchantApiKey(
  user: User,
  merchant: Merchant,
  input: { label: string; environment: 'sandbox' | 'live'; keyType: 'public' | 'secret' }
): Promise<{ record: ApiKeyRecord; rawKey: string }> {
  const generated = generateRandomApiKey(input.environment, input.keyType);
  const keyHash = await sha256Hex(generated.rawKey);
  const id = sanitizeId('key');
  const path = `apiKeys/${id}`;

  const record: ApiKeyRecord = {
    id,
    merchantId: merchant.id,
    ownerUid: user.uid,
    label: input.label.trim().slice(0, 80),
    environment: input.environment,
    keyType: input.keyType,
    prefix: generated.prefix,
    keyHash,
    maskedValue: generated.maskedValue,
    status: 'active',
    createdAt: serverTimestamp(),
    lastUsedAt: 'Never',
  };

  try {
    await setDoc(doc(db, 'apiKeys', id), record);
    await createAuditLog({
      user,
      actorRole: 'merchant',
      merchantId: merchant.id,
      action: 'apikey.created',
      resourceType: 'apiKey',
      resourceId: id,
      summary: `Created ${input.environment} ${input.keyType} key "${record.label}".`,
      severity: input.environment === 'live' && input.keyType === 'secret' ? 'warning' : 'info',
    });
    return { record, rawKey: generated.rawKey };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeMerchantApiKey(user: User, keyRecord: ApiKeyRecord): Promise<void> {
  const path = `apiKeys/${keyRecord.id}`;
  try {
    await updateDoc(doc(db, 'apiKeys', keyRecord.id), {
      status: 'revoked',
    });
    await createAuditLog({
      user,
      actorRole: 'merchant',
      merchantId: keyRecord.merchantId,
      action: 'apikey.revoked',
      resourceType: 'apiKey',
      resourceId: keyRecord.id,
      summary: `Revoked ${keyRecord.environment} ${keyRecord.keyType} key "${keyRecord.label}".`,
      severity: 'warning',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createHostedCheckoutSession(
  user: User,
  merchant: Merchant,
  input: { orderId: string; description: string; amount: number; currency: Currency; returnUrl: string }
): Promise<HostedCheckoutSession> {
  const id = sanitizeId('chk');
  const path = `hostedCheckouts/${id}`;
  const session: HostedCheckoutSession = {
    id,
    merchantId: merchant.id,
    merchantOwnerUid: user.uid,
    merchantName: merchant.businessName,
    orderId: input.orderId.trim().slice(0, 80),
    description: input.description.trim().slice(0, 180),
    amount: Math.max(100, round2(input.amount)),
    currency: input.currency,
    returnUrl: input.returnUrl.trim().slice(0, 240),
    environment: merchant.environment,
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'hostedCheckouts', id), session);
    await createAuditLog({
      user,
      actorRole: 'merchant',
      merchantId: merchant.id,
      action: 'checkout.created',
      resourceType: 'hostedCheckout',
      resourceId: id,
      summary: `Created hosted checkout session for order ${session.orderId} (${session.currency} ${session.amount}).`,
    });
    return session;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getHostedCheckoutById(sessionId: string): Promise<HostedCheckoutSession | null> {
  try {
    const snap = await getDoc(doc(db, 'hostedCheckouts', sessionId));
    return snap.exists() ? (snap.data() as HostedCheckoutSession) : null;
  } catch {
    return null;
  }
}

/**
 * Initiates a BNPL transaction. Commission is strictly 0 until funding is confirmed.
 */
export async function createBnplTransaction(
  user: User,
  merchant: Merchant,
  providers: ProviderConfig[],
  input: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    orderId: string;
    grossAmount: number;
    currency: Currency;
    providerId: ProviderId;
    tenorMonths: number;
    returnUrl: string;
    idempotencyKey?: string;
    hostedCheckoutId?: string;
  }
): Promise<TransactionRecord> {
  const id = sanitizeId('tx');
  const reference = generateCode('VSP-TX');
  const idempotencyKey = (input.idempotencyKey || sanitizeId('idem')).slice(0, 96);
  const provider = getProviderById(providers, input.providerId);
  const calc = calculateBnplBreakdown(input.grossAmount, provider, input.tenorMonths, merchant.instantPayoutPercent);
  const path = `transactions/${id}`;

  const tx: TransactionRecord = {
    id,
    reference,
    idempotencyKey,
    merchantId: merchant.id,
    merchantOwnerUid: merchant.ownerUid,
    merchantName: merchant.businessName,
    customerName: input.customerName.trim().slice(0, 120),
    customerEmail: input.customerEmail.trim().slice(0, 160),
    customerPhone: input.customerPhone.trim().slice(0, 40),
    orderId: input.orderId.trim().slice(0, 80),
    currency: input.currency,
    grossAmount: calc.grossAmount,
    commissionRate: VISPAY_COMMISSION_RATE,
    commissionAmount: 0, // Strictly zero until fundingConfirmed === true
    providerFee: 0,
    netSettlementAmount: 0,
    providerId: provider.id,
    providerName: provider.name,
    tenorMonths: calc.tenorMonths,
    monthlyInstallment: calc.monthlyInstallment,
    environment: merchant.environment,
    status: 'initiated',
    fundingConfirmed: false,
    settlementStatus: 'pending',
    returnUrl: input.returnUrl.trim().slice(0, 240),
    providerReference: `${provider.code}-${reference.slice(-6)}`,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'transactions', id), tx);
    if (input.hostedCheckoutId) {
      await updateDoc(doc(db, 'hostedCheckouts', input.hostedCheckoutId), {
        status: 'in_progress',
        updatedAt: serverTimestamp(),
      });
    }
    await emitWebhookEvent(user, merchant, 'transaction.initiated', tx);
    await createAuditLog({
      user,
      actorRole: 'merchant',
      merchantId: merchant.id,
      action: 'transaction.initiated',
      resourceType: 'transaction',
      resourceId: id,
      summary: `Initiated ${tx.reference} via ${provider.name} for ${tx.currency} ${tx.grossAmount.toLocaleString()}.`,
    });
    return tx;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function emitWebhookEvent(
  user: User,
  merchant: Merchant,
  eventType: string,
  tx: TransactionRecord,
  forcedStatus?: 'delivered' | 'failed'
): Promise<void> {
  const id = sanitizeId('whk');
  const hasUrl = Boolean(merchant.webhookUrl?.trim());
  const status = forcedStatus ?? (hasUrl ? 'delivered' : 'pending');
  const httpStatus = status === 'delivered' ? 200 : status === 'failed' ? 502 : 0;
  const path = `webhookEvents/${id}`;
  try {
    await setDoc(doc(db, 'webhookEvents', id), {
      id,
      merchantId: merchant.id,
      merchantOwnerUid: merchant.ownerUid,
      eventType: eventType.slice(0, 64),
      transactionId: tx.id,
      endpointUrl: (merchant.webhookUrl || 'Not configured').slice(0, 240),
      signatureHint: `HMAC-SHA256 (${merchant.webhookSecretHint || 'test'})`,
      httpStatus,
      attemptCount: status === 'pending' ? 0 : 1,
      status,
      payloadSummary: `${eventType} · ${tx.reference} · ${tx.currency} ${tx.grossAmount} · funded=${tx.fundingConfirmed}`.slice(0, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function retryWebhookEvent(user: User, event: WebhookEventRecord): Promise<void> {
  const path = `webhookEvents/${event.id}`;
  try {
    await updateDoc(doc(db, 'webhookEvents', event.id), {
      status: event.endpointUrl && event.endpointUrl !== 'Not configured' ? 'delivered' : 'pending',
      httpStatus: event.endpointUrl && event.endpointUrl !== 'Not configured' ? 200 : 0,
      attemptCount: Math.min(50, (event.attemptCount || 0) + 1),
      updatedAt: serverTimestamp(),
    });
    await createAuditLog({
      user,
      actorRole: 'merchant',
      merchantId: event.merchantId,
      action: 'webhook.retried',
      resourceType: 'webhookEvent',
      resourceId: event.id,
      summary: `Replayed webhook ${event.eventType} (attempt ${(event.attemptCount || 0) + 1}).`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Transitions a BNPL transaction through its strict lifecycle.
 * CRITICAL: 'approved' NEVER confirms funding or books 2.5% commission.
 * Only 'funded' sets fundingConfirmed: true, computes commission/fees, writes immutable ledger rows, and schedules hybrid settlement.
 */
export async function advanceTransactionStatus(
  user: User,
  merchant: Merchant,
  providers: ProviderConfig[],
  tx: TransactionRecord,
  nextStatus: 'application_submitted' | 'approved' | 'funded' | 'declined' | 'refunded' | 'reversed',
  actorRole: 'merchant' | 'admin' = 'merchant',
  hostedCheckoutId?: string
): Promise<void> {
  const provider = getProviderById(providers, tx.providerId);
  const calc = calculateBnplBreakdown(tx.grossAmount, provider, tx.tenorMonths, merchant.instantPayoutPercent);
  const isFunded = nextStatus === 'funded';
  const isRefundOrReverse = nextStatus === 'refunded' || nextStatus === 'reversed';

  const updatedFields: Partial<TransactionRecord> = {
    status: nextStatus,
    fundingConfirmed: isFunded ? true : isRefundOrReverse ? tx.fundingConfirmed : false,
    commissionAmount: isFunded ? calc.commissionAmount : isRefundOrReverse ? tx.commissionAmount : 0,
    providerFee: isFunded ? calc.providerFee : isRefundOrReverse ? tx.providerFee : 0,
    netSettlementAmount: isFunded ? calc.netSettlementAmount : isRefundOrReverse ? 0 : 0,
    settlementStatus: isFunded
      ? merchant.settlementMode === 'standard_t2'
        ? 'pending'
        : 'hybrid_partial'
      : isRefundOrReverse
        ? 'reversed'
        : 'pending',
    updatedAt: serverTimestamp(),
  };

  const path = `transactions/${tx.id}`;
  try {
    await updateDoc(doc(db, 'transactions', tx.id), updatedFields);

    if (hostedCheckoutId) {
      const checkoutStatus =
        nextStatus === 'application_submitted'
          ? 'in_progress'
          : nextStatus === 'approved'
            ? 'approved'
            : nextStatus === 'funded'
              ? 'funded'
              : nextStatus === 'declined'
                ? 'declined'
                : 'in_progress';
      await updateDoc(doc(db, 'hostedCheckouts', hostedCheckoutId), {
        status: checkoutStatus,
        updatedAt: serverTimestamp(),
      });
    }

    if (isFunded) {
      const batch = writeBatch(db);
      const lCredit = sanitizeId('ldg');
      const lComm = sanitizeId('ldg');
      const lFee = sanitizeId('ldg');
      batch.set(doc(db, 'ledgerEntries', lCredit), {
        id: lCredit,
        transactionId: tx.id,
        merchantId: merchant.id,
        merchantOwnerUid: merchant.ownerUid,
        entryType: 'funding_credit',
        amount: calc.grossAmount,
        currency: tx.currency,
        direction: 'credit',
        note: `Provider funding confirmed by ${provider.name} for ${tx.reference}`,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'ledgerEntries', lComm), {
        id: lComm,
        transactionId: tx.id,
        merchantId: merchant.id,
        merchantOwnerUid: merchant.ownerUid,
        entryType: 'commission_fee',
        amount: calc.commissionAmount,
        currency: tx.currency,
        direction: 'debit',
        note: `VisPay 2.5% commission on funded transaction ${tx.reference}`,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'ledgerEntries', lFee), {
        id: lFee,
        transactionId: tx.id,
        merchantId: merchant.id,
        merchantOwnerUid: merchant.ownerUid,
        entryType: 'provider_deduction',
        amount: calc.providerFee,
        currency: tx.currency,
        direction: 'debit',
        note: `${provider.name} financing rail fee (${(provider.providerFeeRate * 100).toFixed(2)}%)`,
        createdAt: serverTimestamp(),
      });

      const stlId = sanitizeId('stl');
      batch.set(doc(db, 'settlements', stlId), {
        id: stlId,
        batchRef: generateCode('VSP-STL'),
        merchantId: merchant.id,
        merchantOwnerUid: merchant.ownerUid,
        merchantName: merchant.businessName,
        grossTotal: calc.grossAmount,
        commissionTotal: calc.commissionAmount,
        providerFeeTotal: calc.providerFee,
        netPayout: calc.netSettlementAmount,
        currency: tx.currency,
        mode: merchant.settlementMode,
        instantPercent: merchant.instantPayoutPercent,
        status: 'scheduled',
        transactionCount: 1,
        bankSummary: `${merchant.settlementBank || 'Pending Bank'} · ${merchant.settlementAccount ? `••••${merchant.settlementAccount.slice(-4)}` : 'Not set'}`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else if (isRefundOrReverse && tx.fundingConfirmed) {
      const lRef = sanitizeId('ldg');
      await setDoc(doc(db, 'ledgerEntries', lRef), {
        id: lRef,
        transactionId: tx.id,
        merchantId: merchant.id,
        merchantOwnerUid: merchant.ownerUid,
        entryType: nextStatus === 'refunded' ? 'refund_debit' : 'reversal_debit',
        amount: tx.grossAmount,
        currency: tx.currency,
        direction: 'debit',
        note: `${nextStatus === 'refunded' ? 'Merchant refund' : 'Transaction reversal'} posted for ${tx.reference}`,
        createdAt: serverTimestamp(),
      });
    }

    await emitWebhookEvent(user, merchant, `transaction.${nextStatus}`, {
      ...tx,
      ...updatedFields,
    });
    await createAuditLog({
      user,
      actorRole,
      merchantId: merchant.id,
      action: `transaction.${nextStatus}`,
      resourceType: 'transaction',
      resourceId: tx.id,
      summary: `${tx.reference} moved to ${nextStatus}${isFunded ? ` (2.5% commission ${tx.currency} ${calc.commissionAmount.toLocaleString()} booked)` : ''}.`,
      severity: nextStatus === 'declined' || isRefundOrReverse ? 'warning' : 'info',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateSettlementStatus(
  user: User,
  settlement: SettlementRecord,
  status: 'scheduled' | 'processing' | 'paid' | 'held'
): Promise<void> {
  const path = `settlements/${settlement.id}`;
  try {
    await updateDoc(doc(db, 'settlements', settlement.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (status === 'paid') {
      const lPay = sanitizeId('ldg');
      await setDoc(doc(db, 'ledgerEntries', lPay), {
        id: lPay,
        transactionId: settlement.id,
        merchantId: settlement.merchantId,
        merchantOwnerUid: settlement.merchantOwnerUid,
        entryType: 'settlement_payout',
        amount: settlement.netPayout,
        currency: settlement.currency,
        direction: 'debit',
        note: `Hybrid payout settled (${settlement.batchRef}) to ${settlement.bankSummary}`,
        createdAt: serverTimestamp(),
      });
    }
    await createAuditLog({
      user,
      actorRole: 'admin',
      merchantId: settlement.merchantId,
      action: `settlement.${status}`,
      resourceType: 'settlement',
      resourceId: settlement.id,
      summary: `Settlement batch ${settlement.batchRef} marked ${status}.`,
      severity: status === 'held' ? 'warning' : 'info',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addTeamMember(
  user: User,
  merchant: Merchant,
  input: { name: string; email: string; role: 'developer' | 'finance' | 'operations' }
): Promise<void> {
  const id = sanitizeId('tm');
  const path = `teamMembers/${id}`;
  try {
    await setDoc(doc(db, 'teamMembers', id), {
      id,
      merchantId: merchant.id,
      merchantOwnerUid: user.uid,
      name: input.name.trim().slice(0, 120),
      email: input.email.trim().slice(0, 160),
      role: input.role,
      status: 'invited',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await createAuditLog({
      user,
      actorRole: 'merchant',
      merchantId: merchant.id,
      action: 'team.invited',
      resourceType: 'teamMember',
      resourceId: id,
      summary: `Invited ${input.email} as ${input.role}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeTeamMember(user: User, member: TeamMemberRecord): Promise<void> {
  const path = `teamMembers/${member.id}`;
  try {
    await deleteDoc(doc(db, 'teamMembers', member.id));
    await createAuditLog({
      user,
      actorRole: 'merchant',
      merchantId: member.merchantId,
      action: 'team.removed',
      resourceType: 'teamMember',
      resourceId: member.id,
      summary: `Removed ${member.email} from team access.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadMerchantWorkspace(uid: string) {
  try {
    const merchantSnap = await getDocs(
      query(collection(db, 'merchants'), where('ownerUid', '==', uid), limit(5))
    );
    const merchant = merchantSnap.empty ? null : (merchantSnap.docs[0].data() as Merchant);

    if (!merchant) {
      return {
        merchant: null,
        apiKeys: [] as ApiKeyRecord[],
        transactions: [] as TransactionRecord[],
        ledgerEntries: [] as LedgerEntry[],
        settlements: [] as SettlementRecord[],
        webhookEvents: [] as WebhookEventRecord[],
        teamMembers: [] as TeamMemberRecord[],
        hostedCheckouts: [] as HostedCheckoutSession[],
        auditLogs: [] as AuditLogRecord[],
      };
    }

    const [keysS, txS, ldgS, stlS, whkS, tmS, chkS, audS] = await Promise.all([
      getDocs(query(collection(db, 'apiKeys'), where('ownerUid', '==', uid), limit(50))),
      getDocs(query(collection(db, 'transactions'), where('merchantOwnerUid', '==', uid), limit(100))),
      getDocs(query(collection(db, 'ledgerEntries'), where('merchantOwnerUid', '==', uid), limit(150))),
      getDocs(query(collection(db, 'settlements'), where('merchantOwnerUid', '==', uid), limit(80))),
      getDocs(query(collection(db, 'webhookEvents'), where('merchantOwnerUid', '==', uid), limit(100))),
      getDocs(query(collection(db, 'teamMembers'), where('merchantOwnerUid', '==', uid), limit(50))),
      getDocs(query(collection(db, 'hostedCheckouts'), where('merchantOwnerUid', '==', uid), limit(50))),
      getDocs(query(collection(db, 'auditLogs'), where('actorUid', '==', uid), limit(80))),
    ]);

    return {
      merchant,
      apiKeys: sortByCreatedDesc(keysS.docs.map((d) => d.data() as ApiKeyRecord)),
      transactions: sortByCreatedDesc(txS.docs.map((d) => d.data() as TransactionRecord)),
      ledgerEntries: sortByCreatedDesc(ldgS.docs.map((d) => d.data() as LedgerEntry)),
      settlements: sortByCreatedDesc(stlS.docs.map((d) => d.data() as SettlementRecord)),
      webhookEvents: sortByCreatedDesc(whkS.docs.map((d) => d.data() as WebhookEventRecord)),
      teamMembers: sortByCreatedDesc(tmS.docs.map((d) => d.data() as TeamMemberRecord)),
      hostedCheckouts: sortByCreatedDesc(chkS.docs.map((d) => d.data() as HostedCheckoutSession)),
      auditLogs: sortByCreatedDesc(audS.docs.map((d) => d.data() as AuditLogRecord)),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'merchants');
  }
}

export async function loadAdminWorkspace() {
  try {
    const [mchS, txS, ldgS, stlS, whkS, audS, prvS] = await Promise.all([
      getDocs(query(collection(db, 'merchants'), limit(100))),
      getDocs(query(collection(db, 'transactions'), orderBy('createdAt', 'desc'), limit(200))),
      getDocs(query(collection(db, 'ledgerEntries'), limit(200))),
      getDocs(query(collection(db, 'settlements'), limit(120))),
      getDocs(query(collection(db, 'webhookEvents'), limit(150))),
      getDocs(query(collection(db, 'auditLogs'), limit(150))),
      getDocs(query(collection(db, 'providers'), limit(20))),
    ]);

    return {
      merchants: sortByCreatedDesc(mchS.docs.map((d) => d.data() as Merchant)),
      transactions: sortByCreatedDesc(txS.docs.map((d) => d.data() as TransactionRecord)),
      ledgerEntries: sortByCreatedDesc(ldgS.docs.map((d) => d.data() as LedgerEntry)),
      settlements: sortByCreatedDesc(stlS.docs.map((d) => d.data() as SettlementRecord)),
      webhookEvents: sortByCreatedDesc(whkS.docs.map((d) => d.data() as WebhookEventRecord)),
      auditLogs: sortByCreatedDesc(audS.docs.map((d) => d.data() as AuditLogRecord)),
      providers: prvS.empty ? DEFAULT_PROVIDERS : prvS.docs.map((d) => d.data() as ProviderConfig),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin');
  }
}
