import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Code2,
  CreditCard,
  Layers,
  Lock,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { VisPayLogo } from './VisPayLogo.tsx';
import {
  calculateBnplBreakdown,
  formatMoney,
  SUBSCRIPTION_PLANS,
  VISPAY_COMMISSION_RATE,
} from '../lib/finance.ts';
import type { ProviderConfig, ProviderId } from '../lib/types.ts';

interface LandingPageProps {
  providers: ProviderConfig[];
  isSignedIn: boolean;
  isAdmin: boolean;
  onSignIn: () => void;
  onOpenMerchant: () => void;
  onOpenAdmin: () => void;
  onOpenCheckout: (amount: number, providerId: ProviderId, tenor: number) => void;
  onOpenDocs: () => void;
  onOpenApkModal: () => void;
}

export function LandingPage({
  providers,
  isSignedIn,
  isAdmin,
  onSignIn,
  onOpenMerchant,
  onOpenAdmin,
  onOpenCheckout,
  onOpenDocs,
  onOpenApkModal,
}: LandingPageProps) {
  const [calcAmount, setCalcAmount] = useState(250000);
  const [calcProviderId, setCalcProviderId] = useState<ProviderId>('credpal');
  const [calcTenor, setCalcTenor] = useState(6);

  const selectedProvider = useMemo(
    () => providers.find((p) => p.id === calcProviderId) || providers[0],
    [providers, calcProviderId]
  );

  const calc = useMemo(
    () => calculateBnplBreakdown(calcAmount, selectedProvider, calcTenor, 70),
    [calcAmount, selectedProvider, calcTenor]
  );

  const handlePrimaryAction = () => {
    if (isSignedIn) onOpenMerchant();
    else onSignIn();
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Bar Contract: exactly 3 zones (wordmark · 4 links · 1 primary CTA) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="cursor-pointer whitespace-nowrap shrink-0"
          >
            <VisPayLogo variant="wordmark" />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#platform" className="hover:text-[#0A369D] transition-colors whitespace-nowrap shrink-0">
              Platform
            </a>
            <a href="#providers" className="hover:text-[#0A369D] transition-colors whitespace-nowrap shrink-0">
              Providers
            </a>
            <button
              type="button"
              onClick={onOpenDocs}
              className="hover:text-[#0A369D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              API Docs
            </button>
            <a href="#pricing" className="hover:text-[#0A369D] transition-colors whitespace-nowrap shrink-0">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0A369D] text-white hover:bg-[#082B7D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSignedIn ? 'Open Dashboard' : 'Merchant Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Split Section */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold tracking-wide text-[#0A369D] mb-4">
                Visibyl Technologies · Nigeria &amp; Africa
              </p>
              <h1 className="text-[clamp(2.25rem,4.2vw,3.75rem)] font-extrabold tracking-[-0.03em] leading-[1.08] text-slate-900">
                Flexible BNPL checkout through one integration.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Connect your online store to CredPal, Credit Direct, and future African financing providers. Track approvals separately from confirmed funding, earn hybrid settlements, and pay a flat 2.5% commission only when money lands.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handlePrimaryAction}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-[#0A369D] text-white hover:bg-[#082B7D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSignedIn ? 'Go to Merchant Portal' : 'Start Merchant Onboarding'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCheckout(calcAmount, calcProviderId, calcTenor)}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-slate-100 text-slate-900 hover:bg-slate-200/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Preview Hosted Checkout
                </button>
                <button
                  type="button"
                  onClick={onOpenApkModal}
                  className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium text-[#0A369D] hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Smartphone className="w-4 h-4" />
                  Download Android App
                </button>
              </div>

              {isAdmin && (
                <div className="mt-5">
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="text-xs font-semibold text-[#0A369D] underline underline-offset-4 hover:text-[#082B7D] cursor-pointer"
                  >
                    Open Super Admin Console
                  </button>
                </div>
              )}
            </div>

            {/* Interactive BNPL Checkout & Commission Simulator Anchor */}
            <div className="lg:col-span-6 flex">
              <div className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 p-6 sm:p-7 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
                  <div>
                    <p className="text-sm font-bold text-slate-900">Installment &amp; Settlement Preview</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Live calculation · 2.5% VisPay commission on funded orders
                    </p>
                  </div>
                  <span className="text-xs font-mono font-medium text-[#0A369D] tabular-nums">
                    NGN
                  </span>
                </div>

                <div className="space-y-5 py-5">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-2">
                      <label htmlFor="calc-amount" className="font-medium text-slate-700">
                        Purchase amount
                      </label>
                      <span className="font-mono font-bold text-slate-900 tabular-nums text-sm">
                        {formatMoney(calcAmount, 'NGN')}
                      </span>
                    </div>
                    <input
                      id="calc-amount"
                      type="range"
                      min={10000}
                      max={2000000}
                      step={10000}
                      value={calcAmount}
                      onChange={(e) => setCalcAmount(Number(e.target.value))}
                      className="w-full accent-[#0A369D] cursor-pointer"
                    />
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums mt-1">
                      <span>₦10,000</span>
                      <span>₦2,000,000</span>
                    </div>
                  </div>

                  <div>
                    <span className="text-xs font-medium text-slate-700 block mb-2">Financing provider</span>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/70 rounded-lg">
                      {providers.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setCalcProviderId(p.id);
                            if (calcTenor > p.maxTenorMonths) setCalcTenor(p.maxTenorMonths);
                          }}
                          className={`py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate cursor-pointer ${
                            calcProviderId === p.id
                              ? 'bg-white text-[#0A369D] shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {p.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-xs font-medium text-slate-700 block mb-2">Repayment tenor</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[3, 6, 9, 12]
                        .filter((m) => m <= selectedProvider.maxTenorMonths)
                        .map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setCalcTenor(m)}
                            className={`py-2 text-xs font-semibold rounded-lg border transition-colors tabular-nums cursor-pointer ${
                              calcTenor === m
                                ? 'bg-[#0A369D] text-white border-[#0A369D]'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            {m} mos
                          </button>
                        ))}
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-200/80 pt-4 space-y-2.5 text-sm">
                  <div className="flex justify-between items-baseline">
                    <span className="text-slate-600">Customer pays monthly</span>
                    <span className="font-mono font-bold text-lg text-[#0A369D] tabular-nums">
                      {formatMoney(calc.monthlyInstallment, 'NGN')}/mo
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>VisPay commission ({(VISPAY_COMMISSION_RATE * 100).toFixed(1)}% when funded)</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      -{formatMoney(calc.commissionAmount, 'NGN')}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>{selectedProvider.name} rail fee ({(selectedProvider.providerFeeRate * 100).toFixed(1)}%)</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      -{formatMoney(calc.providerFee, 'NGN')}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200/60 font-semibold text-slate-900">
                    <span>Net merchant settlement</span>
                    <span className="font-mono tabular-nums">
                      {formatMoney(calc.netSettlementAmount, 'NGN')}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Hybrid 70/30 split: {formatMoney(calc.instantTranche, 'NGN')} T+0 · {formatMoney(calc.deferredTranche, 'NGN')} T+1
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column summary strip directly below hero */}
          <div className="mt-12 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0A369D]">2.5%</p>
              <p className="text-sm font-medium text-slate-900 mt-1">Commission on funded orders</p>
              <p className="text-xs text-slate-500 mt-0.5">Unfunded approvals carry zero fee</p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">Hybrid</p>
              <p className="text-sm font-medium text-slate-900 mt-1">Split settlement engine</p>
              <p className="text-xs text-slate-500 mt-0.5">Configurable instant T+0 and T+1 tranches</p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">{providers.length}</p>
              <p className="text-sm font-medium text-slate-900 mt-1">Modular BNPL adapters</p>
              <p className="text-xs text-slate-500 mt-0.5">CredPal, Credit Direct, VisPay Flex</p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">APK</p>
              <p className="text-sm font-medium text-slate-900 mt-1">Direct Android distribution</p>
              <p className="text-xs text-slate-500 mt-0.5">Capacitor shell without Play Store lock-in</p>
            </div>
          </div>
        </section>

        {/* Capabilities Bento Grid */}
        <section id="platform" className="bg-slate-50 border-y border-slate-200/80 py-20">
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-semibold text-[#0A369D] mb-2">Platform Architecture</p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
                Built for merchants, lenders, and finance teams.
              </h2>
              <p className="text-slate-600 mt-3 leading-relaxed">
                Every workflow runs on synchronized records — from sandbox checkout testing and API key rotation to ledger reconciliation and hybrid payouts.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-5">
              <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-7">
                <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#0A369D] flex items-center justify-center mb-4">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">01. Approval vs. Funding Separation</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-2xl">
                  VisPay never treats a credit approval as settled revenue. Commission (2.5%), provider deductions, immutable ledger entries, and hybrid settlement batches trigger strictly when the financing provider confirms funding.
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-2 text-xs font-mono text-slate-600">
                  <span className="px-2.5 py-1 bg-slate-100 rounded-md">Initiated</span>
                  <span aria-hidden="true">→</span>
                  <span className="px-2.5 py-1 bg-slate-100 rounded-md">In Review</span>
                  <span aria-hidden="true">→</span>
                  <span className="px-2.5 py-1 bg-amber-50 text-amber-800 rounded-md">Approved (Unfunded)</span>
                  <span aria-hidden="true">→</span>
                  <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-md font-semibold">Funded · 2.5% Booked</span>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-7">
                <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#0A369D] flex items-center justify-center mb-4">
                  <Code2 className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">02. Self-Service API Keys</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Generate and rotate sandbox and live keys directly from your portal. Only SHA-256 hashes are stored; secret keys are revealed once at creation.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-7">
                <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#0A369D] flex items-center justify-center mb-4">
                  <Wallet className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">03. Hybrid Settlement Engine</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Track gross volume, VisPay 2.5% fees, lender rail charges, refunds, reversals, and net payout tranches inside an append-only ledger.
                </p>
              </div>

              <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="max-w-xl">
                  <div className="w-10 h-10 rounded-lg bg-blue-50 text-[#0A369D] flex items-center justify-center mb-4">
                    <Lock className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">04. Signed Webhooks &amp; OpenAPI 3.1</h3>
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                    Verify every transaction event using HMAC-SHA256 headers, idempotency keys, delivery attempt logs, and one-click manual webhook replay.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenDocs}
                  className="px-4 py-2.5 text-sm font-semibold rounded-lg border border-slate-200 text-slate-900 hover:border-[#0A369D] hover:text-[#0A369D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explore API Docs
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Financing Providers */}
        <section id="providers" className="max-w-7xl mx-auto px-5 sm:px-8 py-20">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold text-[#0A369D] mb-2">Financing Network</p>
            <h2 className="text-3xl font-bold tracking-tight text-slate-900">
              Modular lender orchestration built for Nigeria.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {providers.map((p) => (
              <div
                key={p.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#0A369D] flex items-center justify-center">
                      <Layers className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-medium text-slate-500">
                      {p.enabled ? 'Active' : 'Paused'} · {p.avgFundingTime}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">{p.name}</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{p.description}</p>
                </div>

                <dl className="mt-6 pt-4 border-t border-slate-100 grid grid-cols-2 gap-y-2.5 text-xs">
                  <div>
                    <dt className="text-slate-500">Ticket range</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      {formatMoney(p.minAmount, 'NGN')} – {formatMoney(p.maxAmount, 'NGN')}
                    </dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-slate-500">Max tenor</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      {p.maxTenorMonths} months
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Rail fee</dt>
                    <dd className="font-mono text-slate-900 tabular-nums mt-0.5">
                      {(p.providerFeeRate * 100).toFixed(1)}%
                    </dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-slate-500">Monthly rate</dt>
                    <dd className="font-mono text-slate-900 tabular-nums mt-0.5">
                      {(p.interestRateMonthly * 100).toFixed(1)}%/mo
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </section>

        {/* Pricing Plans */}
        <section id="pricing" className="bg-slate-50 border-y border-slate-200/80 py-20">
          <div className="max-w-7xl mx-auto px-5 sm:px-8">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-semibold text-[#0A369D] mb-2">Merchant Subscriptions</p>
              <h2 className="text-3xl font-bold tracking-tight text-slate-900">
                Simple subscription tiers with transparent 2.5% transaction fees.
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {SUBSCRIPTION_PLANS.map((plan) => (
                <div
                  key={plan.id}
                  className={`rounded-xl p-7 flex flex-col justify-between border ${
                    plan.id === 'growth'
                      ? 'bg-white border-[#0A369D] ring-1 ring-[#0A369D]/15'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold text-[#0A369D]">{plan.audience}</p>
                    <h3 className="text-xl font-bold text-slate-900 mt-1">{plan.name}</h3>
                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold font-mono tabular-nums text-slate-900">
                        {plan.monthlyPrice === 0 ? 'Free' : formatMoney(plan.monthlyPrice, 'NGN')}
                      </span>
                      {plan.monthlyPrice > 0 && <span className="text-xs text-slate-500">/month</span>}
                    </div>
                    <p className="text-xs text-slate-600 mt-2">{plan.commissionLabel}</p>
                    <p className="text-xs font-medium text-slate-800 mt-1">{plan.settlementSummary}</p>

                    <ul className="mt-6 pt-5 border-t border-slate-100 space-y-2.5 text-sm text-slate-600">
                      {plan.limits.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#0A369D] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={handlePrimaryAction}
                    className={`mt-7 w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                      plan.id === 'growth'
                        ? 'bg-[#0A369D] text-white hover:bg-[#082B7D]'
                        : 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    }`}
                  >
                    Select {plan.name}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom Android App Banner */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 py-16">
          <div className="rounded-2xl bg-[#0A369D] text-white p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start gap-4 max-w-xl">
              <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                <CreditCard className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Run VisPay from your Android device.</h2>
                <p className="text-sm text-blue-100 mt-1.5 leading-relaxed">
                  Install the direct Android APK packaged with Capacitor. Monitor funded transactions, replay webhooks, and manage payouts anywhere.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenApkModal}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-xl bg-white text-[#0A369D] hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
              Download Android App
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <VisPayLogo variant="wordmark" />
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs text-slate-500">flexible payment</span>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600">
            <button type="button" onClick={onOpenDocs} className="hover:text-[#0A369D] cursor-pointer">
              API Documentation
            </button>
            <button
              type="button"
              onClick={() => onOpenCheckout(250000, 'credpal', 6)}
              className="hover:text-[#0A369D] cursor-pointer"
            >
              Hosted Checkout Preview
            </button>
            <button type="button" onClick={onOpenApkModal} className="hover:text-[#0A369D] cursor-pointer">
              Android APK
            </button>
            <span className="text-slate-400">© {new Date().getFullYear()} Visibyl Technologies</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
