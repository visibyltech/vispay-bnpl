export type Currency = 'NGN' | 'USD' | 'GHS' | 'KES';

export type ProviderId = 'credpal' | 'credit_direct' | 'vispay_flex';

export type TransactionStatus =
  | 'initiated'
  | 'application_submitted'
  | 'approved'
  | 'funded'
  | 'declined'
  | 'refunded'
  | 'reversed';

export type SettlementStatus = 'pending' | 'hybrid_partial' | 'settled' | 'reversed';

export type SettlementMode = 'hybrid_instant' | 'hybrid_t1' | 'standard_t2';

export type SubscriptionTier = 'starter' | 'growth' | 'enterprise';

export type SubscriptionStatus = 'trialing' | 'active' | 'past_due';

export type VerificationStatus = 'pending' | 'verified' | 'rejected' | 'suspended';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: 'merchant' | 'admin';
  merchantId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Merchant {
  id: string;
  merchantCode: string;
  ownerUid: string;
  businessName: string;
  businessEmail: string;
  category: string;
  country: string;
  rcNumber: string;
  websiteUrl: string;
  settlementBank: string;
  settlementAccount: string;
  verificationStatus: VerificationStatus;
  subscriptionTier: SubscriptionTier;
  subscriptionStatus: SubscriptionStatus;
  commissionRate: number;
  settlementMode: SettlementMode;
  instantPayoutPercent: number;
  webhookUrl: string;
  webhookSecretHint: string;
  environment: 'sandbox' | 'live';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ApiKeyRecord {
  id: string;
  merchantId: string;
  ownerUid: string;
  label: string;
  environment: 'sandbox' | 'live';
  keyType: 'public' | 'secret';
  prefix: string;
  keyHash: string;
  maskedValue: string;
  status: 'active' | 'revoked';
  createdAt?: unknown;
  lastUsedAt: string;
}

export interface TransactionRecord {
  id: string;
  reference: string;
  idempotencyKey: string;
  merchantId: string;
  merchantOwnerUid: string;
  merchantName: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  orderId: string;
  currency: Currency;
  grossAmount: number;
  commissionRate: number;
  commissionAmount: number;
  providerFee: number;
  netSettlementAmount: number;
  providerId: ProviderId;
  providerName: string;
  tenorMonths: number;
  monthlyInstallment: number;
  environment: 'sandbox' | 'live';
  status: TransactionStatus;
  fundingConfirmed: boolean;
  settlementStatus: SettlementStatus;
  returnUrl: string;
  providerReference: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LedgerEntry {
  id: string;
  transactionId: string;
  merchantId: string;
  merchantOwnerUid: string;
  entryType:
    | 'funding_credit'
    | 'commission_fee'
    | 'provider_deduction'
    | 'settlement_payout'
    | 'refund_debit'
    | 'reversal_debit';
  amount: number;
  currency: Currency;
  direction: 'credit' | 'debit';
  note: string;
  createdAt?: unknown;
}

export interface SettlementRecord {
  id: string;
  batchRef: string;
  merchantId: string;
  merchantOwnerUid: string;
  merchantName: string;
  grossTotal: number;
  commissionTotal: number;
  providerFeeTotal: number;
  netPayout: number;
  currency: Currency;
  mode: SettlementMode;
  instantPercent: number;
  status: 'scheduled' | 'processing' | 'paid' | 'held';
  transactionCount: number;
  bankSummary: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WebhookEventRecord {
  id: string;
  merchantId: string;
  merchantOwnerUid: string;
  eventType: string;
  transactionId: string;
  endpointUrl: string;
  signatureHint: string;
  httpStatus: number;
  attemptCount: number;
  status: 'delivered' | 'pending' | 'failed';
  payloadSummary: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamMemberRecord {
  id: string;
  merchantId: string;
  merchantOwnerUid: string;
  name: string;
  email: string;
  role: 'owner' | 'developer' | 'finance' | 'operations';
  status: 'active' | 'invited' | 'revoked';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: 'merchant' | 'admin';
  merchantId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt?: unknown;
}

export interface ProviderConfig {
  id: ProviderId;
  name: string;
  code: string;
  enabled: boolean;
  sandboxAvailable: boolean;
  minAmount: number;
  maxAmount: number;
  maxTenorMonths: number;
  interestRateMonthly: number;
  providerFeeRate: number;
  approvalRate: number;
  avgFundingTime: string;
  description: string;
  updatedAt?: unknown;
}

export interface HostedCheckoutSession {
  id: string;
  merchantId: string;
  merchantOwnerUid: string;
  merchantName: string;
  orderId: string;
  description: string;
  amount: number;
  currency: Currency;
  returnUrl: string;
  environment: 'sandbox' | 'live';
  status: 'open' | 'in_progress' | 'approved' | 'funded' | 'declined' | 'expired';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ApkMetadata {
  available: boolean;
  downloadUrl: string | null;
  version: string;
  fileSize: string | null;
  sha256: string | null;
  packageId: string;
  minAndroidVersion: string;
  updatedAt: string;
}

export type AppRoute =
  | 'landing'
  | 'checkout'
  | 'docs'
  | 'merchant'
  | 'admin';

export type MerchantSection =
  | 'overview'
  | 'transactions'
  | 'checkouts'
  | 'settlements'
  | 'ledger'
  | 'api_keys'
  | 'webhooks'
  | 'docs'
  | 'team'
  | 'subscription'
  | 'profile';

export type AdminSection =
  | 'overview'
  | 'merchants'
  | 'transactions'
  | 'providers'
  | 'settlements'
  | 'reconciliation'
  | 'webhooks'
  | 'audit';
