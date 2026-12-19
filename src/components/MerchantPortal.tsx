import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BookOpen,
  Building2,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  KeyRound,
  LayoutDashboard,
  Link2,
  ListChecks,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Smartphone,
  Trash2,
  Users,
  Wallet,
  Webhook,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { VisPayLogo } from './VisPayLogo.tsx';
import { ApiDocsView } from './ApiDocsView.tsx';
import {
  formatCompactMoney,
  formatMoney,
  formatTimestamp,
  NIGERIAN_BANKS,
  settlementModeLabel,
  SUBSCRIPTION_PLANS,
  txStatusLabel,
} from '../lib/finance.ts';
import {
  addTeamMember,
  advanceTransactionStatus,
  createHostedCheckoutSession,
  createMerchantApiKey,
  removeTeamMember,
  retryWebhookEvent,
  revokeMerchantApiKey,
  updateMerchantProfile,
} from '../lib/vispayStore.ts';
import { generateWebhookSecret } from '../lib/crypto.ts';
import type {
  ApiKeyRecord,
  AuditLogRecord,
  Currency,
  HostedCheckoutSession,
  LedgerEntry,
  Merchant,
  MerchantSection,
  ProviderConfig,
  SettlementMode,
  SettlementRecord,
  SubscriptionTier,
  TeamMemberRecord,
  TransactionRecord,
  WebhookEventRecord,
} from '../lib/types.ts';

interface MerchantPortalProps {
  user: User;
  isAdmin: boolean;
  merchant: Merchant;
  providers: ProviderConfig[];
  apiKeys: ApiKeyRecord[];
  transactions: TransactionRecord[];
  ledgerEntries: LedgerEntry[];
  settlements: SettlementRecord[];
  webhookEvents: WebhookEventRecord[];
  teamMembers: TeamMemberRecord[];
  hostedCheckouts: HostedCheckoutSession[];
  auditLogs: AuditLogRecord[];
  section: MerchantSection;
  onChangeSection: (s: MerchantSection) => void;
  onRefresh: () => Promise<void>;
  onOpenCheckout: (session?: HostedCheckoutSession) => void;
  onOpenAdmin: () => void;
  onOpenApkModal: () => void;
  onBackToLanding: () => void;
  onSignOut: () => void;
  onToast: (tone: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

const NAV_ITEMS: { id: MerchantSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: CreditCard },
  { id: 'checkouts', label: 'Hosted Checkouts', icon: Link2 },
  { id: 'settlements', label: 'Settlements', icon: Wallet },
  { id: 'ledger', label: 'Financial Ledger', icon: ListChecks },
  { id: 'api_keys', label: 'API Keys', icon: KeyRound },
  { id: 'webhooks', label: 'Webhooks', icon: Webhook },
  { id: 'docs', label: 'API Docs', icon: BookOpen },
  { id: 'team', label: 'Team Access', icon: Users },
  { id: 'subscription', label: 'Subscription', icon: Shield },
  { id: 'profile', label: 'Business Profile', icon: Building2 },
];

export function MerchantPortal({
  user,
  isAdmin,
  merchant,
  providers,
  apiKeys,
  transactions,
  ledgerEntries,
  settlements,
  webhookEvents,
  teamMembers,
  hostedCheckouts,
  section,
  onChangeSection,
  onRefresh,
  onOpenCheckout,
  onOpenAdmin,
  onOpenApkModal,
  onBackToLanding,
  onSignOut,
  onToast,
}: MerchantPortalProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [txSearch, setTxSearch] = useState('');
  const [txFilter, setTxFilter] = useState<string>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // API key creation state
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [newKeyEnv, setNewKeyEnv] = useState<'sandbox' | 'live'>('sandbox');
  const [newKeyType, setNewKeyType] = useState<'public' | 'secret'>('secret');
  const [revealedSecret, setRevealedSecret] = useState<{ label: string; value: string } | null>(null);

  // Hosted checkout creation state
  const [chkOrderId, setChkOrderId] = useState(`ORD-${Math.floor(10000 + Math.random() * 89999)}`);
  const [chkDesc, setChkDesc] = useState('Customer installment order');
  const [chkAmount, setChkAmount] = useState(180000);
  const [chkCurrency, setChkCurrency] = useState<Currency>('NGN');
  const [chkReturnUrl, setChkReturnUrl] = useState(merchant.websiteUrl || '');

  // Webhook URL state
  const [webhookUrlInput, setWebhookUrlInput] = useState(merchant.webhookUrl || '');

  // Team invite state
  const [teamName, setTeamName] = useState('');
  const [teamEmail, setTeamEmail] = useState('');
  const [teamRole, setTeamRole] = useState<'developer' | 'finance' | 'operations'>('developer');

  // Profile edit state
  const [profileForm, setProfileForm] = useState({
    businessName: merchant.businessName,
    businessEmail: merchant.businessEmail,
    category: merchant.category,
    rcNumber: merchant.rcNumber,
    websiteUrl: merchant.websiteUrl,
    settlementBank: merchant.settlementBank,
    settlementAccount: merchant.settlementAccount,
    settlementMode: merchant.settlementMode,
    instantPayoutPercent: merchant.instantPayoutPercent,
  });

  const copy = (id: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  // Synchronized metrics derived from live Firestore records
  const stats = useMemo(() => {
    const funded = transactions.filter((t) => t.fundingConfirmed && t.status === 'funded');
    const unfundedApprovals = transactions.filter((t) => t.status === 'approved' && !t.fundingConfirmed);
    const fundedVolume = funded.reduce((sum, t) => sum + t.grossAmount, 0);
    const commissionTotal = funded.reduce((sum, t) => sum + t.commissionAmount, 0);
    const netSettlement = funded.reduce((sum, t) => sum + t.netSettlementAmount, 0);
    const pendingSettlement = settlements
      .filter((s) => s.status !== 'paid')
      .reduce((sum, s) => sum + s.netPayout, 0);
    return {
      fundedCount: funded.length,
      fundedVolume,
      commissionTotal,
      netSettlement,
      pendingSettlement,
      unfundedCount: unfundedApprovals.length,
    };
  }, [transactions, settlements]);

  const providerChartData = useMemo(() => {
    return providers.map((p) => {
      const pTx = transactions.filter((t) => t.providerId === p.id && t.fundingConfirmed);
      return {
        name: p.name,
        volume: Math.round(pTx.reduce((s, t) => s + t.grossAmount, 0)),
        orders: pTx.length,
      };
    });
  }, [providers, transactions]);

  const filteredTx = useMemo(() => {
    return transactions.filter((t) => {
      const matchesFilter = txFilter === 'all' || t.status === txFilter;
      const q = txSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        t.reference.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.orderId.toLowerCase().includes(q) ||
        t.providerName.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [transactions, txFilter, txSearch]);

  const exportCsv = () => {
    const headers = [
      'Reference',
      'OrderID',
      'Customer',
      'Provider',
      'Currency',
      'GrossAmount',
      'Commission2.5%',
      'ProviderFee',
      'NetSettlement',
      'Status',
      'FundingConfirmed',
    ];
    const rows = filteredTx.map((t) =>
      [
        t.reference,
        t.orderId,
        `"${t.customerName.replace(/"/g, '""')}"`,
        t.providerName,
        t.currency,
        t.grossAmount,
        t.commissionAmount,
        t.providerFee,
        t.netSettlementAmount,
        t.status,
        t.fundingConfirmed,
      ].join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vispay-transactions-${merchant.merchantCode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTxAction = async (
    tx: TransactionRecord,
    next: 'approved' | 'funded' | 'declined' | 'refunded'
  ) => {
    setBusy(true);
    try {
      await advanceTransactionStatus(user, merchant, providers, tx, next, 'merchant');
      await onRefresh();
      onToast(
        next === 'funded' ? 'success' : 'info',
        `${tx.reference} updated to ${txStatusLabel(next)}`,
        next === 'funded'
          ? `2.5% commission booked (${formatMoney(tx.grossAmount * 0.025, tx.currency)}).`
          : undefined
      );
    } catch (err) {
      onToast('error', 'Action failed', err instanceof Error ? err.message : 'Unable to update transaction.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyLabel.trim()) {
      onToast('error', 'Enter a label', 'Give this API key a descriptive name.');
      return;
    }
    setBusy(true);
    try {
      const { rawKey, record } = await createMerchantApiKey(user, merchant, {
        label: newKeyLabel,
        environment: newKeyEnv,
        keyType: newKeyType,
      });
      setRevealedSecret({ label: record.label, value: rawKey });
      setNewKeyLabel('');
      await onRefresh();
      onToast('success', 'API key generated', 'Copy it now — secret keys cannot be viewed again.');
    } catch (err) {
      onToast('error', 'Could not create API key', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeKey = async (k: ApiKeyRecord) => {
    setBusy(true);
    try {
      await revokeMerchantApiKey(user, k);
      await onRefresh();
      onToast('info', 'API key revoked', k.label);
    } catch (err) {
      onToast('error', 'Revoke failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const s = await createHostedCheckoutSession(user, merchant, {
        orderId: chkOrderId,
        description: chkDesc,
        amount: chkAmount,
        currency: chkCurrency,
        returnUrl: chkReturnUrl,
      });
      setChkOrderId(`ORD-${Math.floor(10000 + Math.random() * 89999)}`);
      await onRefresh();
      onToast('success', 'Hosted checkout created', `Session ${s.id} is ready to share.`);
    } catch (err) {
      onToast('error', 'Could not create checkout', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateMerchantProfile(
        user,
        merchant,
        { webhookUrl: webhookUrlInput.trim() },
        'webhook.endpoint_updated'
      );
      await onRefresh();
      onToast('success', 'Webhook endpoint saved');
    } catch (err) {
      onToast('error', 'Save failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleRotateWebhookSecret = async () => {
    setBusy(true);
    try {
      const secret = generateWebhookSecret();
      await updateMerchantProfile(
        user,
        merchant,
        { webhookSecretHint: secret.hint },
        'webhook.secret_rotated'
      );
      setRevealedSecret({ label: 'Webhook Signing Secret', value: secret.rawSecret });
      await onRefresh();
      onToast('success', 'Webhook signing secret rotated', 'Save the new secret immediately.');
    } catch (err) {
      onToast('error', 'Rotation failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleEnv = async (env: 'sandbox' | 'live') => {
    setBusy(true);
    try {
      await updateMerchantProfile(user, merchant, { environment: env }, 'merchant.environment_changed');
      await onRefresh();
      onToast('info', `Switched to ${env === 'live' ? 'Live' : 'Sandbox'} mode`);
    } finally {
      setBusy(false);
    }
  };

  const handleInviteTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim() || !teamEmail.includes('@')) {
      onToast('error', 'Enter member name and email');
      return;
    }
    setBusy(true);
    try {
      await addTeamMember(user, merchant, { name: teamName, email: teamEmail, role: teamRole });
      setTeamName('');
      setTeamEmail('');
      await onRefresh();
      onToast('success', 'Team member invited');
    } catch (err) {
      onToast('error', 'Invite failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectPlan = async (tier: SubscriptionTier) => {
    setBusy(true);
    try {
      await updateMerchantProfile(
        user,
        merchant,
        { subscriptionTier: tier, subscriptionStatus: tier === 'starter' ? 'active' : 'trialing' },
        'subscription.updated'
      );
      await onRefresh();
      onToast('success', `Subscription set to ${tier.toUpperCase()}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateMerchantProfile(user, merchant, {
        businessName: profileForm.businessName,
        businessEmail: profileForm.businessEmail,
        category: profileForm.category,
        rcNumber: profileForm.rcNumber,
        websiteUrl: profileForm.websiteUrl,
        settlementBank: profileForm.settlementBank,
        settlementAccount: profileForm.settlementAccount,
        settlementMode: profileForm.settlementMode as SettlementMode,
        instantPayoutPercent: Number(profileForm.instantPayoutPercent),
      });
      await onRefresh();
      onToast('success', 'Business profile updated');
    } catch (err) {
      onToast('error', 'Update failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center justify-between border-b border-slate-200/80">
        <button type="button" onClick={onBackToLanding} className="cursor-pointer">
          <VisPayLogo variant="wordmark" />
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 py-3 border-b border-slate-100">
        <p className="text-xs font-bold text-slate-900 truncate">{merchant.businessName}</p>
        <p className="text-[11px] font-mono text-slate-500 mt-0.5">{merchant.merchantCode}</p>
        <div className="mt-2.5 grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-md">
          {(['sandbox', 'live'] as const).map((env) => (
            <button
              key={env}
              type="button"
              onClick={() => handleToggleEnv(env)}
              className={`py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                merchant.environment === env
                  ? 'bg-white text-[#0A369D] shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {env === 'sandbox' ? 'Sandbox' : 'Live'}
            </button>
          ))}
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onChangeSection(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#0A369D] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200/80 space-y-1.5">
        {isAdmin && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-50 text-[#0A369D] hover:bg-blue-100 cursor-pointer"
          >
            <Shield className="w-4 h-4" />
            Switch to Admin Console
          </button>
        )}
        <button
          type="button"
          onClick={onOpenApkModal}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
        >
          <Smartphone className="w-4 h-4 text-[#0A369D]" />
          Download Android App
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100 hover:text-red-700 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-white h-full shadow-2xl z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 truncate">
                Merchant Portal · {merchant.verificationStatus}
              </p>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {NAV_ITEMS.find((n) => n.id === section)?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onRefresh()}
              className="p-2 text-slate-500 hover:text-[#0A369D] rounded-lg hover:bg-slate-100 cursor-pointer"
              aria-label="Refresh dashboard data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenCheckout()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0A369D] text-white hover:bg-[#082B7D] whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Test Checkout
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* One-time secret reveal dialog */}
          {revealedSecret && (
            <div className="bg-blue-50 border border-[#0A369D]/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0A369D]">
                  Copy {revealedSecret.label} now (shown once)
                </p>
                <code className="text-xs font-mono text-slate-900 break-all block mt-1">
                  {revealedSecret.value}
                </code>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copy('reveal', revealedSecret.value)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0A369D] text-white cursor-pointer"
                >
                  {copiedKey === 'reveal' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'reveal' ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => setRevealedSecret(null)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}

          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Funded volume</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
                    {formatCompactMoney(stats.fundedVolume, 'NGN')}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">{stats.fundedCount} funded orders</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Net merchant payout</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-[#0A369D] mt-1.5">
                    {formatCompactMoney(stats.netSettlement, 'NGN')}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">After fees &amp; 2.5% commission</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">VisPay 2.5% commission</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
                    {formatCompactMoney(stats.commissionTotal, 'NGN')}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Only charged on funded</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Unfunded approvals</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1.5">
                    {stats.unfundedCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Awaiting lender funding</p>
                </div>
              </div>

              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
                  <h2 className="text-sm font-bold text-slate-900">Funded volume by provider</h2>
                  <p className="text-xs text-slate-500 mt-0.5 mb-5">Live totals across CredPal, Credit Direct, and VisPay Flex</p>
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={providerChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `₦${Math.round(v / 1000)}k`} />
                        <Tooltip
                          formatter={(value: unknown) => [formatMoney(Number(value) || 0, 'NGN'), 'Funded']}
                          contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                        />
                        <Bar dataKey="volume" fill="#0A369D" radius={[6, 6, 0, 0]} maxBarSize={54} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Settlement &amp; account status</h2>
                    <dl className="mt-4 space-y-3 text-xs">
                      <div className="flex justify-between py-2 border-b border-slate-100">
                        <dt className="text-slate-500">Verification</dt>
                        <dd className="font-semibold text-slate-900 capitalize">{merchant.verificationStatus}</dd>
                      </div>
                      <div className="flex justify-between py-2 border-b border-slate-100">
                        <dt className="text-slate-500">Settlement mode</dt>
                        <dd className="font-medium text-slate-900">{settlementModeLabel(merchant.settlementMode)}</dd>
                      </div>
                      <div className="flex justify-between py-2 border-b border-slate-100">
                        <dt className="text-slate-500">Pending payout</dt>
                        <dd className="font-mono font-semibold text-[#0A369D] tabular-nums">
                          {formatMoney(stats.pendingSettlement, 'NGN')}
                        </dd>
                      </div>
                      <div className="flex justify-between py-2">
                        <dt className="text-slate-500">Active API keys</dt>
                        <dd className="font-mono text-slate-900 tabular-nums">
                          {apiKeys.filter((k) => k.status === 'active').length}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenCheckout()}
                    className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg bg-[#0A369D] text-white hover:bg-[#082B7D] cursor-pointer"
                  >
                    Run End-to-End Sandbox Checkout
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">Recent transactions</h2>
                  <button
                    type="button"
                    onClick={() => onChangeSection('transactions')}
                    className="text-xs font-semibold text-[#0A369D] hover:underline cursor-pointer"
                  >
                    View all
                  </button>
                </div>
                {transactions.length === 0 ? (
                  <div className="p-10 text-center">
                    <p className="text-sm font-medium text-slate-900">No transactions yet</p>
                    <p className="text-xs text-slate-500 mt-1">Run your first hosted checkout simulation to see live records here.</p>
                    <button
                      type="button"
                      onClick={() => onOpenCheckout()}
                      className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0A369D] text-white cursor-pointer"
                    >
                      Launch Sandbox Checkout
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-5 font-medium">Reference</th>
                          <th className="py-3 px-4 font-medium">Customer</th>
                          <th className="py-3 px-4 font-medium">Provider</th>
                          <th className="py-3 px-4 font-medium text-right">Amount</th>
                          <th className="py-3 px-4 font-medium text-right">2.5% Fee</th>
                          <th className="py-3 px-5 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {transactions.slice(0, 6).map((t) => (
                          <tr key={t.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-5 font-mono font-medium text-slate-900">{t.reference}</td>
                            <td className="py-3 px-4 text-slate-700">{t.customerName}</td>
                            <td className="py-3 px-4 text-slate-600">{t.providerName}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                              {formatMoney(t.grossAmount, t.currency)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                              {formatMoney(t.commissionAmount, t.currency)}
                            </td>
                            <td className="py-3 px-5 font-medium text-slate-800">{txStatusLabel(t.status)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'transactions' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Search ref, customer, provider…"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-300 w-56 focus:border-[#0A369D] outline-none"
                  />
                  <select
                    value={txFilter}
                    onChange={(e) => setTxFilter(e.target.value)}
                    className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white outline-none"
                  >
                    <option value="all">All statuses</option>
                    <option value="initiated">Initiated</option>
                    <option value="application_submitted">In Review</option>
                    <option value="approved">Approved (Unfunded)</option>
                    <option value="funded">Funded</option>
                    <option value="declined">Declined</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={exportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-medium">Reference / Order</th>
                      <th className="py-3 px-4 font-medium">Customer</th>
                      <th className="py-3 px-4 font-medium">Provider</th>
                      <th className="py-3 px-4 font-medium text-right">Gross</th>
                      <th className="py-3 px-4 font-medium text-right">Commission</th>
                      <th className="py-3 px-4 font-medium text-right">Net Payout</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTx.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-500">
                          No matching transactions found.
                        </td>
                      </tr>
                    ) : (
                      filteredTx.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <p className="font-mono font-semibold text-slate-900">{t.reference}</p>
                            <p className="text-[11px] font-mono text-slate-500">{t.orderId}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="text-slate-900">{t.customerName}</p>
                            <p className="text-[11px] text-slate-500">{t.customerEmail}</p>
                          </td>
                          <td className="py-3 px-4 text-slate-700">{t.providerName}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                            {formatMoney(t.grossAmount, t.currency)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                            {formatMoney(t.commissionAmount, t.currency)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {formatMoney(t.netSettlementAmount, t.currency)}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`font-semibold ${
                                t.status === 'funded'
                                  ? 'text-emerald-700'
                                  : t.status === 'approved'
                                    ? 'text-amber-700'
                                    : t.status === 'declined' || t.status === 'refunded'
                                      ? 'text-red-700'
                                      : 'text-slate-700'
                              }`}
                            >
                              {txStatusLabel(t.status)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {t.status === 'application_submitted' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleTxAction(t, 'approved')}
                                className="text-[#0A369D] font-semibold hover:underline mr-2 cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            {(t.status === 'approved' || t.status === 'initiated' || t.status === 'application_submitted') && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleTxAction(t, 'funded')}
                                className="text-emerald-700 font-semibold hover:underline mr-2 cursor-pointer"
                              >
                                Confirm Funding
                              </button>
                            )}
                            {t.status === 'funded' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleTxAction(t, 'refunded')}
                                className="text-red-700 font-semibold hover:underline cursor-pointer"
                              >
                                Refund
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'checkouts' && (
            <div className="grid lg:grid-cols-12 gap-6">
              <form onSubmit={handleCreateCheckout} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">Create hosted checkout link</h2>
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Order ID</label>
                  <input
                    required
                    value={chkOrderId}
                    onChange={(e) => setChkOrderId(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 outline-none focus:border-[#0A369D]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Description</label>
                  <input
                    value={chkDesc}
                    onChange={(e) => setChkDesc(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 outline-none focus:border-[#0A369D]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">Amount</label>
                    <input
                      type="number"
                      min={1000}
                      required
                      value={chkAmount}
                      onChange={(e) => setChkAmount(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 outline-none focus:border-[#0A369D]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700 block mb-1">Currency</label>
                    <select
                      value={chkCurrency}
                      onChange={(e) => setChkCurrency(e.target.value as Currency)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white outline-none"
                    >
                      <option value="NGN">NGN</option>
                      <option value="USD">USD</option>
                      <option value="GHS">GHS</option>
                      <option value="KES">KES</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Return URL (optional)</label>
                  <input
                    value={chkReturnUrl}
                    onChange={(e) => setChkReturnUrl(e.target.value)}
                    placeholder="https://store.example.com/thanks"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 outline-none focus:border-[#0A369D]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-[#0A369D] text-white hover:bg-[#082B7D] disabled:opacity-60 cursor-pointer"
                >
                  Create Hosted Checkout Session
                </button>
              </form>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">Active checkout links</h2>
                </div>
                {hostedCheckouts.length === 0 ? (
                  <p className="p-8 text-xs text-slate-500 text-center">No checkout sessions created yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {hostedCheckouts.map((s) => {
                      const shareUrl = `${window.location.origin}/?checkout=${s.id}`;
                      return (
                        <div key={s.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-bold text-slate-900 font-mono">{s.orderId} · {formatMoney(s.amount, s.currency)}</p>
                            <p className="text-xs text-slate-500">{s.description} · {s.status}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => copy(s.id, shareUrl)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                            >
                              {copiedKey === s.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              Copy Link
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenCheckout(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-[#0A369D] text-white cursor-pointer"
                            >
                              Open
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'settlements' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">Hybrid settlement batches</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Active schedule: {settlementModeLabel(merchant.settlementMode)} ({merchant.instantPayoutPercent}% instant tranche)
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-5 font-medium">Batch Ref</th>
                      <th className="py-3 px-4 font-medium">Mode</th>
                      <th className="py-3 px-4 font-medium text-right">Gross</th>
                      <th className="py-3 px-4 font-medium text-right">2.5% Comm</th>
                      <th className="py-3 px-4 font-medium text-right">Net Payout</th>
                      <th className="py-3 px-4 font-medium">Bank</th>
                      <th className="py-3 px-5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {settlements.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500">
                          Funded transactions automatically create hybrid settlement batches here.
                        </td>
                      </tr>
                    ) : (
                      settlements.map((s) => (
                        <tr key={s.id}>
                          <td className="py-3 px-5 font-mono font-semibold text-slate-900">{s.batchRef}</td>
                          <td className="py-3 px-4 text-slate-600">{s.instantPercent}% instant</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">{formatMoney(s.grossTotal, s.currency)}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">{formatMoney(s.commissionTotal, s.currency)}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0A369D]">{formatMoney(s.netPayout, s.currency)}</td>
                          <td className="py-3 px-4 text-slate-600">{s.bankSummary}</td>
                          <td className="py-3 px-5 font-semibold capitalize text-slate-800">{s.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'ledger' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">Immutable financial ledger</h2>
                <p className="text-xs text-slate-500 mt-0.5">Append-only credit &amp; debit entries for every funded order, fee, payout, and refund.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-5 font-medium">Entry Type</th>
                      <th className="py-3 px-4 font-medium">Description</th>
                      <th className="py-3 px-4 font-medium">Direction</th>
                      <th className="py-3 px-4 font-medium text-right">Amount</th>
                      <th className="py-3 px-5 font-medium">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ledgerEntries.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-500">No ledger entries recorded yet.</td>
                      </tr>
                    ) : (
                      ledgerEntries.map((l) => (
                        <tr key={l.id}>
                          <td className="py-3 px-5 font-mono text-slate-900">{l.entryType}</td>
                          <td className="py-3 px-4 text-slate-600">{l.note}</td>
                          <td className={`py-3 px-4 font-semibold ${l.direction === 'credit' ? 'text-emerald-700' : 'text-slate-700'}`}>
                            {l.direction}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {l.direction === 'debit' ? '-' : '+'}
                            {formatMoney(l.amount, l.currency)}
                          </td>
                          <td className="py-3 px-5 text-slate-500 whitespace-nowrap">{formatTimestamp(l.createdAt)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'api_keys' && (
            <div className="space-y-6">
              <form onSubmit={handleCreateApiKey} className="bg-white border border-slate-200 rounded-xl p-6 grid sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <label className="text-xs font-medium text-slate-700 block mb-1">Key label</label>
                  <input
                    required
                    value={newKeyLabel}
                    onChange={(e) => setNewKeyLabel(e.target.value)}
                    placeholder="e.g. Storefront Production Backend"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 outline-none focus:border-[#0A369D]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-slate-700 block mb-1">Environment</label>
                  <select
                    value={newKeyEnv}
                    onChange={(e) => setNewKeyEnv(e.target.value as 'sandbox' | 'live')}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="sandbox">Sandbox</option>
                    <option value="live">Live</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-slate-700 block mb-1">Type</label>
                  <select
                    value={newKeyType}
                    onChange={(e) => setNewKeyType(e.target.value as 'public' | 'secret')}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="secret">Secret</option>
                    <option value="public">Public</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2 px-4 text-sm font-semibold rounded-lg bg-[#0A369D] text-white hover:bg-[#082B7D] disabled:opacity-60 cursor-pointer"
                  >
                    Generate Key
                  </button>
                </div>
              </form>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">Your API credentials</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Plaintext keys are never persisted — only SHA-256 hashes and masked hints are stored.</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-5 font-medium">Label</th>
                        <th className="py-3 px-4 font-medium">Environment</th>
                        <th className="py-3 px-4 font-medium">Masked Key</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-5 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {apiKeys.map((k) => (
                        <tr key={k.id}>
                          <td className="py-3 px-5 font-medium text-slate-900">{k.label}</td>
                          <td className="py-3 px-4 capitalize text-slate-600">{k.environment} · {k.keyType}</td>
                          <td className="py-3 px-4 font-mono text-slate-800">{k.maskedValue}</td>
                          <td className={`py-3 px-4 font-semibold ${k.status === 'active' ? 'text-emerald-700' : 'text-red-700'}`}>
                            {k.status}
                          </td>
                          <td className="py-3 px-5 text-right">
                            {k.status === 'active' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRevokeKey(k)}
                                className="text-red-700 font-semibold hover:underline cursor-pointer"
                              >
                                Revoke
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === 'webhooks' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">Webhook endpoint &amp; signing secret</h2>
                <form onSubmit={handleSaveWebhook} className="flex flex-col sm:flex-row gap-3">
                  <input
                    value={webhookUrlInput}
                    onChange={(e) => setWebhookUrlInput(e.target.value)}
                    placeholder="https://api.yourstore.com/webhooks/vispay"
                    className="flex-1 px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-300 outline-none focus:border-[#0A369D]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0A369D] text-white cursor-pointer whitespace-nowrap"
                  >
                    Save URL
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRotateWebhookSecret}
                    className="px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    Rotate Secret
                  </button>
                </form>
                <p className="text-xs font-mono text-slate-500">
                  Active signing hint: {merchant.webhookSecretHint || 'None'}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h2 className="text-sm font-bold text-slate-900">Webhook delivery log</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-5 font-medium">Event</th>
                        <th className="py-3 px-4 font-medium">Summary</th>
                        <th className="py-3 px-4 font-medium">HTTP</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-5 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {webhookEvents.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-slate-500">No webhook events emitted yet.</td>
                        </tr>
                      ) : (
                        webhookEvents.map((ev) => (
                          <tr key={ev.id}>
                            <td className="py-3 px-5 font-mono font-semibold text-slate-900">{ev.eventType}</td>
                            <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{ev.payloadSummary}</td>
                            <td className="py-3 px-4 font-mono tabular-nums text-slate-700">{ev.httpStatus || '—'}</td>
                            <td className="py-3 px-4 capitalize font-medium text-slate-800">{ev.status}</td>
                            <td className="py-3 px-5 text-right">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  await retryWebhookEvent(user, ev);
                                  await onRefresh();
                                  onToast('info', `Replayed ${ev.eventType}`);
                                }}
                                className="inline-flex items-center gap-1 text-[#0A369D] font-semibold hover:underline cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Replay
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === 'docs' && (
            <ApiDocsView embedded merchantCode={merchant.merchantCode} />
          )}

          {section === 'team' && (
            <div className="space-y-6">
              <form onSubmit={handleInviteTeam} className="bg-white border border-slate-200 rounded-xl p-6 grid sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <label className="text-xs font-medium text-slate-700 block mb-1">Full name</label>
                  <input
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="Adaeze Nwosu"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 outline-none focus:border-[#0A369D]"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="text-xs font-medium text-slate-700 block mb-1">Email</label>
                  <input
                    required
                    type="email"
                    value={teamEmail}
                    onChange={(e) => setTeamEmail(e.target.value)}
                    placeholder="adaeze@yourstore.com"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 outline-none focus:border-[#0A369D]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-slate-700 block mb-1">Role</label>
                  <select
                    value={teamRole}
                    onChange={(e) => setTeamRole(e.target.value as 'developer' | 'finance' | 'operations')}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="developer">Developer</option>
                    <option value="finance">Finance</option>
                    <option value="operations">Operations</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <button type="submit" disabled={busy} className="w-full py-2 px-3 text-sm font-semibold rounded-lg bg-[#0A369D] text-white cursor-pointer">
                    Invite
                  </button>
                </div>
              </form>

              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {teamMembers.map((m) => (
                  <div key={m.id} className="px-6 py-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{m.name}</p>
                      <p className="text-xs text-slate-500">{m.email} · {m.role} · {m.status}</p>
                    </div>
                    {m.role !== 'owner' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await removeTeamMember(user, m);
                          await onRefresh();
                          onToast('info', `Removed ${m.email}`);
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label={`Remove ${m.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'subscription' && (
            <div className="grid md:grid-cols-3 gap-5">
              {SUBSCRIPTION_PLANS.map((plan) => {
                const active = merchant.subscriptionTier === plan.id;
                return (
                  <div
                    key={plan.id}
                    className={`bg-white rounded-xl p-6 border flex flex-col justify-between ${
                      active ? 'border-[#0A369D] ring-1 ring-[#0A369D]/15' : 'border-slate-200'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#0A369D]">{plan.audience}</p>
                      <h3 className="text-lg font-bold text-slate-900 mt-1">{plan.name}</h3>
                      <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-3">
                        {plan.monthlyPrice === 0 ? 'Free' : formatMoney(plan.monthlyPrice, 'NGN')}
                        {plan.monthlyPrice > 0 && <span className="text-xs font-normal text-slate-500">/mo</span>}
                      </p>
                      <p className="text-xs text-slate-600 mt-2">{plan.settlementSummary}</p>
                      <ul className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                        {plan.limits.map((l) => (
                          <li key={l}>{l}</li>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      disabled={active || busy}
                      onClick={() => handleSelectPlan(plan.id)}
                      className={`mt-6 w-full py-2.5 text-xs font-semibold rounded-lg cursor-pointer ${
                        active
                          ? 'bg-blue-50 text-[#0A369D] cursor-default'
                          : 'bg-[#0A369D] text-white hover:bg-[#082B7D]'
                      }`}
                    >
                      {active ? `Current Plan (${merchant.subscriptionStatus})` : `Switch to ${plan.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {section === 'profile' && (
            <form onSubmit={handleSaveProfile} className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-5 max-w-3xl">
              <div>
                <h2 className="text-base font-bold text-slate-900">Business &amp; settlement profile</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Merchant ID: <span className="font-mono text-slate-800">{merchant.merchantCode}</span> · Verification: <span className="capitalize font-medium text-slate-800">{merchant.verificationStatus}</span>
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Business name</label>
                  <input
                    required
                    value={profileForm.businessName}
                    onChange={(e) => setProfileForm((f) => ({ ...f, businessName: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 outline-none focus:border-[#0A369D]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Business email</label>
                  <input
                    required
                    type="email"
                    value={profileForm.businessEmail}
                    onChange={(e) => setProfileForm((f) => ({ ...f, businessEmail: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 outline-none focus:border-[#0A369D]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">RC Number</label>
                  <input
                    value={profileForm.rcNumber}
                    onChange={(e) => setProfileForm((f) => ({ ...f, rcNumber: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 outline-none focus:border-[#0A369D]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Website URL</label>
                  <input
                    value={profileForm.websiteUrl}
                    onChange={(e) => setProfileForm((f) => ({ ...f, websiteUrl: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 outline-none focus:border-[#0A369D]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Settlement bank</label>
                  <select
                    value={profileForm.settlementBank}
                    onChange={(e) => setProfileForm((f) => ({ ...f, settlementBank: e.target.value }))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                  >
                    {NIGERIAN_BANKS.map((b) => (
                      <option key={b}>{b}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Account number</label>
                  <input
                    value={profileForm.settlementAccount}
                    onChange={(e) =>
                      setProfileForm((f) => ({ ...f, settlementAccount: e.target.value.replace(/\D/g, '').slice(0, 10) }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 outline-none focus:border-[#0A369D]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Hybrid settlement mode</label>
                  <select
                    value={profileForm.settlementMode}
                    onChange={(e) => setProfileForm((f) => ({ ...f, settlementMode: e.target.value as SettlementMode }))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="hybrid_instant">Hybrid Instant (T+0 / T+1)</option>
                    <option value="hybrid_t1">Hybrid Split (T+1 / T+2)</option>
                    <option value="standard_t2">Standard Settlement (T+2)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">
                    Instant tranche ({profileForm.instantPayoutPercent}%)
                  </label>
                  <input
                    type="range"
                    min={20}
                    max={90}
                    step={10}
                    value={profileForm.instantPayoutPercent}
                    onChange={(e) => setProfileForm((f) => ({ ...f, instantPayoutPercent: Number(e.target.value) }))}
                    className="w-full accent-[#0A369D] mt-2 cursor-pointer"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#0A369D] text-white hover:bg-[#082B7D] disabled:opacity-60 cursor-pointer"
              >
                Save Changes
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
