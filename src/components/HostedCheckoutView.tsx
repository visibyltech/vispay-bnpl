import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Lock,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { VisPayLogo } from './VisPayLogo.tsx';
import {
  calculateBnplBreakdown,
  formatMoney,
  getProviderById,
  isSafeHttpUrl,
} from '../lib/finance.ts';
import {
  advanceTransactionStatus,
  createBnplTransaction,
} from '../lib/vispayStore.ts';
import type {
  Currency,
  HostedCheckoutSession,
  Merchant,
  ProviderConfig,
  ProviderId,
  TransactionRecord,
} from '../lib/types.ts';

interface HostedCheckoutViewProps {
  providers: ProviderConfig[];
  user: User | null;
  merchant: Merchant | null;
  session: HostedCheckoutSession | null;
  initialAmount?: number;
  initialProviderId?: ProviderId;
  initialTenor?: number;
  onBack: () => void;
  onRefreshData: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

type CheckoutStep = 'select' | 'applicant' | 'review' | 'approved' | 'funded' | 'declined';

export function HostedCheckoutView({
  providers,
  user,
  merchant,
  session,
  initialAmount = 250000,
  initialProviderId = 'credpal',
  initialTenor = 6,
  onBack,
  onRefreshData,
  onToast,
}: HostedCheckoutViewProps) {
  const [step, setStep] = useState<CheckoutStep>('select');
  const [amount, setAmount] = useState<number>(session?.amount ?? initialAmount);
  const [currency] = useState<Currency>(session?.currency ?? 'NGN');
  const [orderId, setOrderId] = useState<string>(session?.orderId ?? `ORD-${Math.floor(10000 + Math.random() * 89999)}`);
  const [returnUrl, setReturnUrl] = useState<string>(session?.returnUrl ?? '');
  const [providerId, setProviderId] = useState<ProviderId>(initialProviderId);
  const [tenorMonths, setTenorMonths] = useState<number>(initialTenor);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('+234 ');
  const [idempotencyKey] = useState(() => `idem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);
  const [activeTx, setActiveTx] = useState<TransactionRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const canPersist = Boolean(user && merchant);
  const enabledProviders = providers.filter((p) => p.enabled);
  const selectedProvider = useMemo(
    () => getProviderById(providers, providerId),
    [providers, providerId]
  );

  const calc = useMemo(
    () =>
      calculateBnplBreakdown(
        amount,
        selectedProvider,
        tenorMonths,
        merchant?.instantPayoutPercent ?? 70
      ),
    [amount, selectedProvider, tenorMonths, merchant]
  );

  const displayMerchantName = session?.merchantName || merchant?.businessName || 'Demo Merchant Store (Lagos)';
  const displayEnvironment = session?.environment || merchant?.environment || 'sandbox';

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerEmail.includes('@')) {
      onToast('error', 'Missing customer details', 'Enter a valid customer name and email address.');
      return;
    }

    setBusy(true);
    try {
      if (canPersist && user && merchant) {
        const tx = await createBnplTransaction(user, merchant, providers, {
          customerName,
          customerEmail,
          customerPhone,
          orderId,
          grossAmount: amount,
          currency,
          providerId,
          tenorMonths,
          returnUrl,
          idempotencyKey,
          hostedCheckoutId: session?.id,
        });
        await advanceTransactionStatus(user, merchant, providers, tx, 'application_submitted', 'merchant', session?.id);
        setActiveTx({ ...tx, status: 'application_submitted' });
        await onRefreshData();
        onToast('info', 'Application submitted to provider', `${tx.reference} is awaiting ${selectedProvider.name} decision.`);
      }
      setStep('review');
    } catch (err) {
      onToast('error', 'Could not submit application', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveOnly = async () => {
    setBusy(true);
    try {
      if (canPersist && user && merchant && activeTx) {
        await advanceTransactionStatus(user, merchant, providers, activeTx, 'approved', 'merchant', session?.id);
        setActiveTx({ ...activeTx, status: 'approved', fundingConfirmed: false });
        await onRefreshData();
      }
      setStep('approved');
      onToast(
        'info',
        'Provider approved (not yet funded)',
        'No 2.5% commission or settlement has been booked until funding is confirmed.'
      );
    } catch (err) {
      onToast('error', 'Status update failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmFunding = async () => {
    setBusy(true);
    try {
      if (canPersist && user && merchant && activeTx) {
        await advanceTransactionStatus(user, merchant, providers, activeTx, 'funded', 'merchant', session?.id);
        setActiveTx({
          ...activeTx,
          status: 'funded',
          fundingConfirmed: true,
          commissionAmount: calc.commissionAmount,
          providerFee: calc.providerFee,
          netSettlementAmount: calc.netSettlementAmount,
        });
        await onRefreshData();
      }
      setStep('funded');
      onToast(
        'success',
        'Funding confirmed',
        `Booked 2.5% VisPay commission (${formatMoney(calc.commissionAmount, currency)}) and scheduled hybrid payout.`
      );
    } catch (err) {
      onToast('error', 'Funding confirmation failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleDecline = async () => {
    setBusy(true);
    try {
      if (canPersist && user && merchant && activeTx) {
        await advanceTransactionStatus(user, merchant, providers, activeTx, 'declined', 'merchant', session?.id);
        setActiveTx({ ...activeTx, status: 'declined', fundingConfirmed: false });
        await onRefreshData();
      }
      setStep('declined');
      onToast('info', 'Application declined', 'Zero commission charged.');
    } catch (err) {
      onToast('error', 'Could not update transaction', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const safeReturnUrl = returnUrl && isSafeHttpUrl(returnUrl) ? returnUrl : '';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <VisPayLogo variant="wordmark" />
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap">
          <Lock className="w-3.5 h-3.5 text-[#0A369D]" />
          <span>{displayEnvironment === 'live' ? 'Live Checkout' : 'Sandbox Simulator'}</span>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {!canPersist && (
          <div className="mb-6 rounded-xl bg-blue-50 border border-blue-200/80 px-4 py-3 flex items-start gap-3 text-xs text-slate-700">
            <AlertTriangle className="w-4 h-4 text-[#0A369D] shrink-0 mt-0.5" />
            <p>
              You are previewing the hosted checkout without a signed-in merchant account. Complete this flow to inspect every BNPL state transition, or sign in to persist real transactions, ledger entries, and webhook logs.
            </p>
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Order summary column */}
          <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div>
              <p className="text-xs font-semibold text-[#0A369D]">Hosted Checkout</p>
              <h1 className="text-lg font-bold text-slate-900 mt-1">{displayMerchantName}</h1>
              <p className="text-xs font-mono text-slate-500 mt-0.5">Order {orderId}</p>
            </div>

            <div className="border-y border-slate-100 py-4 space-y-2">
              <div className="flex justify-between items-baseline">
                <span className="text-xs text-slate-500">Order total</span>
                <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                  {formatMoney(amount, currency)}
                </span>
              </div>
              {step !== 'select' && (
                <div className="text-xs text-slate-600 flex justify-between pt-1">
                  <span>{selectedProvider.name} · {calc.tenorMonths} months</span>
                  <span className="font-mono font-semibold text-[#0A369D] tabular-nums">
                    {formatMoney(calc.monthlyInstallment, currency)}/mo
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>Idempotency key</span>
                <span className="font-mono text-slate-800 truncate max-w-[160px]">{idempotencyKey}</span>
              </div>
              <div className="flex justify-between">
                <span>Financing rail fee</span>
                <span className="font-mono tabular-nums text-slate-800">
                  {formatMoney(calc.providerFee, currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>VisPay 2.5% commission</span>
                <span className="font-mono tabular-nums text-slate-800">
                  {step === 'funded'
                    ? formatMoney(calc.commissionAmount, currency)
                    : `${formatMoney(calc.commissionAmount, currency)} (on funding)`}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-slate-900 pt-2 border-t border-slate-100">
                <span>Net merchant payout</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(calc.netSettlementAmount, currency)}
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center gap-2 text-[11px] text-slate-500">
              <ShieldCheck className="w-4 h-4 text-[#0A369D] shrink-0" />
              <span>Approval does not settle funds until lender funding is confirmed.</span>
            </div>
          </aside>

          {/* Interactive checkout flow */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-7">
            {step === 'select' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Choose your financing provider</h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Select a BNPL partner and repayment plan to continue your application.
                  </p>
                </div>

                {!session && (
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="chk-amount" className="text-xs font-medium text-slate-700 block mb-1.5">
                        Amount ({currency})
                      </label>
                      <input
                        id="chk-amount"
                        type="number"
                        min={5000}
                        max={10000000}
                        value={amount}
                        onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 focus:border-[#0A369D] focus:ring-2 focus:ring-[#0A369D]/15 outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="chk-order" className="text-xs font-medium text-slate-700 block mb-1.5">
                        Order reference
                      </label>
                      <input
                        id="chk-order"
                        type="text"
                        value={orderId}
                        onChange={(e) => setOrderId(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 focus:border-[#0A369D] focus:ring-2 focus:ring-[#0A369D]/15 outline-none"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  {enabledProviders.map((p) => {
                    const outOfRange = amount < p.minAmount || amount > p.maxAmount;
                    const active = providerId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setProviderId(p.id);
                          if (tenorMonths > p.maxTenorMonths) setTenorMonths(p.maxTenorMonths);
                        }}
                        className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#0A369D] bg-blue-50/40 ring-1 ring-[#0A369D]/15'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${active ? 'bg-[#0A369D] text-white' : 'bg-slate-100 text-slate-700'}`}>
                              <CreditCard className="w-4 h-4" />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-slate-900">{p.name}</p>
                              <p className="text-xs text-slate-500">
                                Up to {p.maxTenorMonths} months · {p.avgFundingTime}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-mono font-semibold text-slate-800 tabular-nums">
                            {(p.interestRateMonthly * 100).toFixed(1)}%/mo
                          </span>
                        </div>
                        {outOfRange && (
                          <p className="text-[11px] text-amber-700 mt-2">
                            Typical range {formatMoney(p.minAmount, currency)} – {formatMoney(p.maxAmount, currency)} (sandbox still allowed)
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div>
                  <span className="text-xs font-medium text-slate-700 block mb-2">Repayment duration</span>
                  <div className="grid grid-cols-4 gap-2">
                    {[3, 6, 9, 12]
                      .filter((m) => m <= selectedProvider.maxTenorMonths)
                      .map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setTenorMonths(m)}
                          className={`py-2.5 text-xs font-semibold rounded-lg border transition-colors tabular-nums cursor-pointer ${
                            tenorMonths === m
                              ? 'bg-[#0A369D] text-white border-[#0A369D]'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          {m} months
                        </button>
                      ))}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 flex items-center justify-between">
                  <span className="text-xs text-slate-600">Estimated monthly repayment</span>
                  <span className="text-lg font-extrabold font-mono text-[#0A369D] tabular-nums">
                    {formatMoney(calc.monthlyInstallment, currency)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setStep('applicant')}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold rounded-xl bg-[#0A369D] text-white hover:bg-[#082B7D] transition-colors cursor-pointer"
                >
                  Continue with {selectedProvider.name}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {step === 'applicant' && (
              <form onSubmit={handleSubmitApplication} className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Customer application</h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Submitting sends this order to {selectedProvider.name} ({displayEnvironment}).
                  </p>
                </div>

                <div>
                  <label htmlFor="cust-name" className="text-xs font-medium text-slate-700 block mb-1.5">
                    Full name
                  </label>
                  <input
                    id="cust-name"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Chinedu Okafor"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-[#0A369D] focus:ring-2 focus:ring-[#0A369D]/15 outline-none"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="cust-email" className="text-xs font-medium text-slate-700 block mb-1.5">
                      Email address
                    </label>
                    <input
                      id="cust-email"
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="customer@example.com"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-[#0A369D] focus:ring-2 focus:ring-[#0A369D]/15 outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="cust-phone" className="text-xs font-medium text-slate-700 block mb-1.5">
                      Phone number
                    </label>
                    <input
                      id="cust-phone"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+234 801 234 5678"
                      className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-300 focus:border-[#0A369D] focus:ring-2 focus:ring-[#0A369D]/15 outline-none"
                    />
                  </div>
                </div>

                {!session && (
                  <div>
                    <label htmlFor="chk-return" className="text-xs font-medium text-slate-700 block mb-1.5">
                      Return URL (optional)
                    </label>
                    <input
                      id="chk-return"
                      value={returnUrl}
                      onChange={(e) => setReturnUrl(e.target.value)}
                      placeholder="https://store.example.com/order-complete"
                      className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-300 focus:border-[#0A369D] focus:ring-2 focus:ring-[#0A369D]/15 outline-none"
                    />
                  </div>
                )}

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setStep('select')}
                    className="px-4 py-2.5 text-sm font-medium rounded-lg bg-slate-100 text-slate-800 hover:bg-slate-200 cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 py-3 px-4 text-sm font-semibold rounded-xl bg-[#0A369D] text-white hover:bg-[#082B7D] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {busy ? 'Submitting to provider…' : 'Submit BNPL Application'}
                  </button>
                </div>
              </form>
            )}

            {step === 'review' && (
              <div className="space-y-6">
                <div>
                  <p className="text-xs font-semibold text-[#0A369D]">{selectedProvider.name} Sandbox Decision</p>
                  <h2 className="text-xl font-bold text-slate-900 mt-1">Application under review</h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Reference <span className="font-mono font-semibold text-slate-900">{activeTx?.reference || 'PREVIEW-TX'}</span> has been submitted. Simulate the lender underwriting decision below.
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 space-y-1.5">
                  <p><strong className="text-slate-900">Status:</strong> application_submitted</p>
                  <p><strong className="text-slate-900">Funding confirmed:</strong> false</p>
                  <p><strong className="text-slate-900">VisPay 2.5% commission booked:</strong> {formatMoney(0, currency)}</p>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleApproveOnly}
                    className="py-3 px-4 text-sm font-semibold rounded-xl bg-[#0A369D] text-white hover:bg-[#082B7D] disabled:opacity-60 cursor-pointer"
                  >
                    Simulate Approval (Unfunded)
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDecline}
                    className="py-3 px-4 text-sm font-semibold rounded-xl bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 disabled:opacity-60 cursor-pointer"
                  >
                    Simulate Decline
                  </button>
                </div>
              </div>
            )}

            {step === 'approved' && (
              <div className="space-y-6">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Credit Approved — Awaiting Funding</h2>
                    <p className="text-sm text-slate-600 mt-1">
                      {selectedProvider.name} approved {customerName || 'the customer'}, but <strong className="text-slate-900">funding is NOT confirmed yet</strong>. VisPay does not charge the 2.5% commission or schedule merchant settlement until disbursement completes.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-amber-50 border border-amber-200/80 p-4 text-xs text-amber-900 space-y-1.5 font-mono">
                  <p>status: approved</p>
                  <p>fundingConfirmed: false</p>
                  <p>commissionAmount: {formatMoney(0, currency)}</p>
                  <p>netSettlementAmount: {formatMoney(0, currency)}</p>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleConfirmFunding}
                    className="py-3 px-4 text-sm font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Confirming…' : 'Confirm Provider Funding'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDecline}
                    className="py-3 px-4 text-sm font-semibold rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 disabled:opacity-60 cursor-pointer"
                  >
                    Cancel / Decline
                  </button>
                </div>
              </div>
            )}

            {step === 'funded' && (
              <div className="space-y-6">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Transaction Funded &amp; Reconciled</h2>
                    <p className="text-sm text-slate-600 mt-1">
                      {selectedProvider.name} confirmed disbursement. VisPay booked the 2.5% commission, appended ledger entries, scheduled a hybrid settlement batch, and queued a signed webhook.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 p-4 text-xs text-slate-800 space-y-2 font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span>Gross funded</span>
                    <span className="font-semibold">{formatMoney(calc.grossAmount, currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>VisPay commission (2.5%)</span>
                    <span>-{formatMoney(calc.commissionAmount, currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Provider rail fee</span>
                    <span>-{formatMoney(calc.providerFee, currency)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-emerald-900 pt-2 border-t border-emerald-200">
                    <span>Merchant net settlement</span>
                    <span>{formatMoney(calc.netSettlementAmount, currency)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={onBack}
                    className="flex-1 py-3 px-4 text-sm font-semibold rounded-xl bg-[#0A369D] text-white hover:bg-[#082B7D] cursor-pointer"
                  >
                    Return to {merchant ? 'Dashboard' : 'VisPay'}
                  </button>
                  {safeReturnUrl && (
                    <a
                      href={safeReturnUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold rounded-xl border border-slate-300 text-slate-800 hover:bg-slate-50"
                    >
                      Merchant Site
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>
            )}

            {step === 'declined' && (
              <div className="space-y-6">
                <div className="flex items-start gap-3">
                  <XCircle className="w-7 h-7 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Application Declined</h2>
                    <p className="text-sm text-slate-600 mt-1">
                      The financing provider did not approve this transaction. Zero commission or settlement obligation was created.
                    </p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTx(null);
                      setStep('select');
                    }}
                    className="py-2.5 px-4 text-sm font-semibold rounded-xl bg-slate-100 text-slate-900 hover:bg-slate-200 cursor-pointer"
                  >
                    Try Another Provider
                  </button>
                  <button
                    type="button"
                    onClick={onBack}
                    className="py-2.5 px-4 text-sm font-semibold rounded-xl bg-[#0A369D] text-white hover:bg-[#082B7D] cursor-pointer"
                  >
                    Return
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
