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
  AlertTriangle,
  Building2,
  CreditCard,
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Scale,
  Smartphone,
  Wallet,
  Webhook,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { VisPayLogo } from './VisPayLogo.tsx';
import {
  formatCompactMoney,
  formatMoney,
  formatTimestamp,
  txStatusLabel,
} from '../lib/finance.ts';
import {
  adminUpdateMerchantVerification,
  adminUpdateSettlementStatus,
  seedDefaultProvidersIfAdmin,
  updateProviderConfig,
} from '../lib/vispayStore.ts';
import type {
  AdminSection,
  AuditLogRecord,
  LedgerEntry,
  Merchant,
  ProviderConfig,
  SettlementRecord,
  TransactionRecord,
  VerificationStatus,
  WebhookEventRecord,
} from '../lib/types.ts';

interface AdminConsoleProps {
  user: User;
  merchants: Merchant[];
  transactions: TransactionRecord[];
  ledgerEntries: LedgerEntry[];
  settlements: SettlementRecord[];
  webhookEvents: WebhookEventRecord[];
  auditLogs: AuditLogRecord[];
  providers: ProviderConfig[];
  section: AdminSection;
  onChangeSection: (s: AdminSection) => void;
  onRefresh: () => Promise<void>;
  onOpenMerchantPortal: () => void;
  onOpenApkModal: () => void;
  onBackToLanding: () => void;
  onSignOut: () => void;
  onToast: (tone: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

const ADMIN_NAV: { id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'merchants', label: 'Merchants', icon: Building2 },
  { id: 'transactions', label: 'Transactions', icon: CreditCard },
  { id: 'providers', label: 'Providers', icon: Layers },
  { id: 'settlements', label: 'Settlements', icon: Wallet },
  { id: 'reconciliation', label: 'Reconciliation', icon: Scale },
  { id: 'webhooks', label: 'Webhooks', icon: Webhook },
  { id: 'audit', label: 'Audit Logs', icon: FileText },
];

export function AdminConsole({
  user,
  merchants,
  transactions,
  ledgerEntries,
  settlements,
  webhookEvents,
  auditLogs,
  providers,
  section,
  onChangeSection,
  onRefresh,
  onOpenMerchantPortal,
  onOpenApkModal,
  onBackToLanding,
  onSignOut,
  onToast,
}: AdminConsoleProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const metrics = useMemo(() => {
    const funded = transactions.filter((t) => t.fundingConfirmed && t.status === 'funded');
    const grossVolume = transactions.reduce((s, t) => s + t.grossAmount, 0);
    const fundedVolume = funded.reduce((s, t) => s + t.grossAmount, 0);
    const commissionEarned = funded.reduce((s, t) => s + t.commissionAmount, 0);
    const providerFees = funded.reduce((s, t) => s + t.providerFee, 0);
    const pendingMerchants = merchants.filter((m) => m.verificationStatus === 'pending').length;
    const failedWebhooks = webhookEvents.filter((w) => w.status === 'failed').length;
    const unfundedApprovals = transactions.filter((t) => t.status === 'approved' && !t.fundingConfirmed).length;
    return {
      grossVolume,
      fundedVolume,
      fundedCount: funded.length,
      commissionEarned,
      providerFees,
      pendingMerchants,
      failedWebhooks,
      unfundedApprovals,
    };
  }, [merchants, transactions, webhookEvents]);

  const providerChart = useMemo(
    () =>
      providers.map((p) => ({
        name: p.name,
        funded: Math.round(
          transactions
            .filter((t) => t.providerId === p.id && t.fundingConfirmed)
            .reduce((s, t) => s + t.grossAmount, 0)
        ),
        commission: Math.round(
          transactions
            .filter((t) => t.providerId === p.id && t.fundingConfirmed)
            .reduce((s, t) => s + t.commissionAmount, 0)
        ),
      })),
    [providers, transactions]
  );

  const ledgerTotals = useMemo(() => {
    const credits = ledgerEntries.filter((l) => l.direction === 'credit').reduce((s, l) => s + l.amount, 0);
    const debits = ledgerEntries.filter((l) => l.direction === 'debit').reduce((s, l) => s + l.amount, 0);
    return { credits, debits, net: credits - debits };
  }, [ledgerEntries]);

  const handleMerchantStatus = async (m: Merchant, status: VerificationStatus) => {
    setBusy(true);
    try {
      await adminUpdateMerchantVerification(user, m, status);
      await onRefresh();
      onToast('success', `${m.businessName} marked ${status}`);
    } catch (err) {
      onToast('error', 'Update failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSettlementStatus = async (s: SettlementRecord, status: 'processing' | 'paid' | 'held') => {
    setBusy(true);
    try {
      await adminUpdateSettlementStatus(user, s, status);
      await onRefresh();
      onToast('success', `Settlement ${s.batchRef} marked ${status}`);
    } catch (err) {
      onToast('error', 'Update failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleProvider = async (p: ProviderConfig) => {
    setBusy(true);
    try {
      await updateProviderConfig(user, { ...p, enabled: !p.enabled });
      await onRefresh();
      onToast('info', `${p.name} ${!p.enabled ? 'enabled' : 'disabled'}`);
    } catch (err) {
      onToast('error', 'Provider update failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleInitProviders = async () => {
    setBusy(true);
    try {
      await seedDefaultProvidersIfAdmin(user);
      await onRefresh();
      onToast('success', 'Default BNPL provider catalog initialized');
    } catch (err) {
      onToast('error', 'Initialization failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const sidebar = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center justify-between border-b border-slate-200/80">
        <button type="button" onClick={onBackToLanding} className="cursor-pointer">
          <VisPayLogo variant="wordmark" />
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="px-4 py-3 border-b border-slate-100">
        <p className="text-xs font-bold text-[#0A369D]">Super Admin Console</p>
        <p className="text-[11px] text-slate-500 truncate mt-0.5">{user.email}</p>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onChangeSection(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active ? 'bg-[#0A369D] text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="p-3 border-t border-slate-200/80 space-y-1.5">
        <button
          type="button"
          onClick={onOpenMerchantPortal}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-800 hover:bg-slate-200 cursor-pointer"
        >
          <Building2 className="w-4 h-4" />
          Merchant Portal
        </button>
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
      <aside className="hidden lg:block w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        {sidebar}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 bg-white h-full shadow-2xl z-10">{sidebar}</aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <p className="text-xs text-slate-500">Visibyl Technologies · Administration</p>
              <h1 className="text-sm sm:text-base font-bold text-slate-900">
                {ADMIN_NAV.find((n) => n.id === section)?.label}
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onRefresh()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync Data
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Total funded volume</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
                    {formatCompactMoney(metrics.fundedVolume, 'NGN')}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">{metrics.fundedCount} funded tx</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Commission earned (2.5%)</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-[#0A369D] mt-1.5">
                    {formatCompactMoney(metrics.commissionEarned, 'NGN')}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Confirmed funded orders</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Registered merchants</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
                    {merchants.length}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">{metrics.pendingMerchants} pending review</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <p className="text-xs text-slate-500">Risk &amp; ops alerts</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1.5">
                    {metrics.pendingMerchants + metrics.failedWebhooks}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {metrics.unfundedApprovals} unfunded approvals
                  </p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h2 className="text-sm font-bold text-slate-900">Provider performance (Funded Volume)</h2>
                <div className="h-64 w-full mt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={providerChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `₦${Math.round(v / 1000)}k`} />
                      <Tooltip formatter={(v: unknown) => [formatMoney(Number(v) || 0, 'NGN'), 'Funded']} />
                      <Bar dataKey="funded" fill="#0A369D" radius={[6, 6, 0, 0]} maxBarSize={64} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {section === 'merchants' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">Merchant verification &amp; management</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-5 font-medium">Business</th>
                      <th className="py-3 px-4 font-medium">Code</th>
                      <th className="py-3 px-4 font-medium">Plan</th>
                      <th className="py-3 px-4 font-medium">Bank</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {merchants.length === 0 ? (
                      <tr><td colSpan={6} className="py-10 text-center text-slate-500">No merchants registered yet.</td></tr>
                    ) : (
                      merchants.map((m) => (
                        <tr key={m.id}>
                          <td className="py-3 px-5">
                            <p className="font-semibold text-slate-900">{m.businessName}</p>
                            <p className="text-[11px] text-slate-500">{m.businessEmail}</p>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-700">{m.merchantCode}</td>
                          <td className="py-3 px-4 capitalize text-slate-700">{m.subscriptionTier}</td>
                          <td className="py-3 px-4 text-slate-600">{m.settlementBank || '—'}</td>
                          <td className="py-3 px-4 font-semibold capitalize text-slate-900">{m.verificationStatus}</td>
                          <td className="py-3 px-5 text-right whitespace-nowrap space-x-2">
                            {m.verificationStatus !== 'verified' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleMerchantStatus(m, 'verified')}
                                className="text-emerald-700 font-semibold hover:underline cursor-pointer"
                              >
                                Verify
                              </button>
                            )}
                            {m.verificationStatus !== 'suspended' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleMerchantStatus(m, 'suspended')}
                                className="text-red-700 font-semibold hover:underline cursor-pointer"
                              >
                                Suspend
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

          {section === 'transactions' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">All platform transactions</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-5 font-medium">Reference</th>
                      <th className="py-3 px-4 font-medium">Merchant</th>
                      <th className="py-3 px-4 font-medium">Provider</th>
                      <th className="py-3 px-4 font-medium text-right">Gross</th>
                      <th className="py-3 px-4 font-medium text-right">2.5% Comm</th>
                      <th className="py-3 px-5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.length === 0 ? (
                      <tr><td colSpan={6} className="py-10 text-center text-slate-500">No transactions recorded yet.</td></tr>
                    ) : (
                      transactions.map((t) => (
                        <tr key={t.id}>
                          <td className="py-3 px-5 font-mono font-semibold text-slate-900">{t.reference}</td>
                          <td className="py-3 px-4 text-slate-700">{t.merchantName}</td>
                          <td className="py-3 px-4 text-slate-600">{t.providerName}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">{formatMoney(t.grossAmount, t.currency)}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0A369D]">{formatMoney(t.commissionAmount, t.currency)}</td>
                          <td className="py-3 px-5 font-semibold text-slate-800">{txStatusLabel(t.status)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'providers' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Financing provider adapters</h2>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleInitProviders}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0A369D] text-white cursor-pointer"
                >
                  Sync Default Providers
                </button>
              </div>
              <div className="grid md:grid-cols-3 gap-4">
                {providers.map((p) => (
                  <div key={p.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-bold text-slate-900">{p.name}</h3>
                        <span className={`text-xs font-semibold ${p.enabled ? 'text-emerald-700' : 'text-red-700'}`}>
                          {p.enabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5">{p.description}</p>
                      <dl className="mt-4 space-y-1.5 text-xs font-mono tabular-nums text-slate-700">
                        <div className="flex justify-between"><dt className="text-slate-500">Rail fee</dt><dd>{(p.providerFeeRate * 100).toFixed(2)}%</dd></div>
                        <div className="flex justify-between"><dt className="text-slate-500">Max tenor</dt><dd>{p.maxTenorMonths} mos</dd></div>
                        <div className="flex justify-between"><dt className="text-slate-500">Range</dt><dd>{formatCompactMoney(p.minAmount, 'NGN')}–{formatCompactMoney(p.maxAmount, 'NGN')}</dd></div>
                      </dl>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleProvider(p)}
                      className="w-full py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      {p.enabled ? 'Pause Provider' : 'Enable Provider'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'settlements' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">Settlement &amp; payout queue</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-5 font-medium">Batch</th>
                      <th className="py-3 px-4 font-medium">Merchant</th>
                      <th className="py-3 px-4 font-medium text-right">Net Payout</th>
                      <th className="py-3 px-4 font-medium">Bank</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {settlements.length === 0 ? (
                      <tr><td colSpan={6} className="py-10 text-center text-slate-500">No settlement batches queued yet.</td></tr>
                    ) : (
                      settlements.map((s) => (
                        <tr key={s.id}>
                          <td className="py-3 px-5 font-mono font-semibold text-slate-900">{s.batchRef}</td>
                          <td className="py-3 px-4 text-slate-700">{s.merchantName}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0A369D]">{formatMoney(s.netPayout, s.currency)}</td>
                          <td className="py-3 px-4 text-slate-600">{s.bankSummary}</td>
                          <td className="py-3 px-4 capitalize font-semibold text-slate-800">{s.status}</td>
                          <td className="py-3 px-5 text-right whitespace-nowrap space-x-2">
                            {s.status === 'scheduled' && (
                              <button type="button" disabled={busy} onClick={() => handleSettlementStatus(s, 'processing')} className="text-[#0A369D] font-semibold hover:underline cursor-pointer">Process</button>
                            )}
                            {s.status !== 'paid' && (
                              <button type="button" disabled={busy} onClick={() => handleSettlementStatus(s, 'paid')} className="text-emerald-700 font-semibold hover:underline cursor-pointer">Mark Paid</button>
                            )}
                            {s.status !== 'held' && s.status !== 'paid' && (
                              <button type="button" disabled={busy} onClick={() => handleSettlementStatus(s, 'held')} className="text-amber-700 font-semibold hover:underline cursor-pointer">Hold</button>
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

          {section === 'reconciliation' && (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-sm">
                <h2 className="font-bold text-slate-900">Ledger reconciliation summary</h2>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-600">Total ledger credits</span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-700">{formatMoney(ledgerTotals.credits, 'NGN')}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-600">Total ledger debits</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">{formatMoney(ledgerTotals.debits, 'NGN')}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-900 font-semibold">Unsettled ledger balance</span>
                  <span className="font-mono tabular-nums font-bold text-[#0A369D]">{formatMoney(ledgerTotals.net, 'NGN')}</span>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-sm">
                <h2 className="font-bold text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Risk &amp; operational checks
                </h2>
                <p className="text-xs text-slate-600">
                  Pending merchant KYC reviews: <strong className="text-slate-900 font-mono">{metrics.pendingMerchants}</strong>
                </p>
                <p className="text-xs text-slate-600">
                  Unfunded approvals awaiting disbursement: <strong className="text-slate-900 font-mono">{metrics.unfundedApprovals}</strong>
                </p>
                <p className="text-xs text-slate-600">
                  Failed webhook deliveries: <strong className="text-slate-900 font-mono">{metrics.failedWebhooks}</strong>
                </p>
              </div>
            </div>
          )}

          {section === 'webhooks' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">Webhook monitoring</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-5 font-medium">Event</th>
                      <th className="py-3 px-4 font-medium">Endpoint</th>
                      <th className="py-3 px-4 font-medium">HTTP</th>
                      <th className="py-3 px-4 font-medium">Attempts</th>
                      <th className="py-3 px-5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {webhookEvents.length === 0 ? (
                      <tr><td colSpan={5} className="py-10 text-center text-slate-500">No webhook events logged yet.</td></tr>
                    ) : (
                      webhookEvents.map((ev) => (
                        <tr key={ev.id}>
                          <td className="py-3 px-5 font-mono font-semibold text-slate-900">{ev.eventType}</td>
                          <td className="py-3 px-4 text-slate-600 truncate max-w-[220px]">{ev.endpointUrl}</td>
                          <td className="py-3 px-4 font-mono tabular-nums">{ev.httpStatus || '—'}</td>
                          <td className="py-3 px-4 font-mono tabular-nums">{ev.attemptCount}</td>
                          <td className="py-3 px-5 capitalize font-semibold">{ev.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'audit' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">Immutable security &amp; financial audit trail</h2>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {auditLogs.length === 0 ? (
                  <p className="py-10 text-center text-slate-500">No audit events yet.</p>
                ) : (
                  auditLogs.map((a) => (
                    <div key={a.id} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="font-mono font-semibold text-slate-900">{a.action} · <span className="font-sans font-normal text-slate-600">{a.summary}</span></p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{a.actorEmail} ({a.actorRole})</p>
                      </div>
                      <span className="text-[11px] text-slate-500 whitespace-nowrap">{formatTimestamp(a.createdAt)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
