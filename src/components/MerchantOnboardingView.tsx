import React, { useState } from 'react';
import { ArrowLeft, Check, Copy, KeyRound, ShieldCheck } from 'lucide-react';
import type { User } from 'firebase/auth';
import { VisPayLogo } from './VisPayLogo.tsx';
import { NIGERIAN_BANKS, SUBSCRIPTION_PLANS } from '../lib/finance.ts';
import { registerMerchant } from '../lib/vispayStore.ts';
import type { SettlementMode, SubscriptionTier } from '../lib/types.ts';

interface MerchantOnboardingViewProps {
  user: User;
  isAdmin: boolean;
  onComplete: () => Promise<void>;
  onBack: () => void;
  onToast: (tone: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export function MerchantOnboardingView({
  user,
  isAdmin,
  onComplete,
  onBack,
  onToast,
}: MerchantOnboardingViewProps) {
  const [businessName, setBusinessName] = useState(() => localStorage.getItem('vispay_signup_business') || '');
  const [businessEmail, setBusinessEmail] = useState(user.email || '');
  const [ownerFirstName] = useState(() => localStorage.getItem('vispay_signup_first_name') || '');
  const [ownerLastName] = useState(() => localStorage.getItem('vispay_signup_last_name') || '');
  const [ownerPhone] = useState(() => localStorage.getItem('vispay_signup_phone') || '');
  const [businessType] = useState(() => localStorage.getItem('vispay_signup_business_type') || '');
  const [category, setCategory] = useState('Electronics & Gadgets');
  const [country, setCountry] = useState('Nigeria');
  const [rcNumber, setRcNumber] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [settlementBank, setSettlementBank] = useState(NIGERIAN_BANKS[0]);
  const [settlementAccount, setSettlementAccount] = useState('');
  const [settlementMode, setSettlementMode] = useState<SettlementMode>('hybrid_instant');
  const [instantPayoutPercent, setInstantPayoutPercent] = useState(70);
  const [subscriptionTier, setSubscriptionTier] = useState<SubscriptionTier>('growth');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [busy, setBusy] = useState(false);

  const [reveal, setReveal] = useState<{
    merchantCode: string;
    publicKey: string;
    secretKey: string;
    webhookSecret: string;
  } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const copy = (id: string, val: string) => {
    navigator.clipboard.writeText(val).catch(() => {});
    setCopied(id);
    setTimeout(() => setCopied(null), 1600);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim() || !businessEmail.includes('@') || !ownerFirstName.trim() || !ownerLastName.trim()) {
      onToast('error', 'Complete required fields', 'Enter your business name, owner first and last name, and a valid business email.');
      return;
    }
    setBusy(true);
    try {
      const res = await registerMerchant(
        user,
        {
          businessName,
          ownerFirstName,
          ownerLastName,
          ownerPhone,
          businessType,
          businessEmail,
          category,
          country,
          rcNumber,
          websiteUrl,
          settlementBank,
          settlementAccount,
          settlementMode,
          instantPayoutPercent,
          subscriptionTier,
          webhookUrl,
        },
        isAdmin
      );
      setReveal({
        merchantCode: res.merchant.merchantCode,
        publicKey: res.initialPublicKey,
        secretKey: res.initialSecretKey,
        webhookSecret: res.initialWebhookSecret,
      });
      onToast('success', 'Merchant account created', `Merchant ID ${res.merchant.merchantCode} is ready in sandbox.`);
    } catch (err) {
      onToast('error', 'Onboarding failed', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (reveal) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-7 space-y-6 animate-vispay-in">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0A369D] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Save your initial API credentials</h1>
              <p className="text-sm text-slate-600 mt-1">
                Merchant ID <span className="font-mono font-semibold text-slate-900">{reveal.merchantCode}</span> is active. For security, secret keys are hashed and will not be shown again.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {[
              { id: 'pub', label: 'Sandbox Publishable Key', value: reveal.publicKey },
              { id: 'sec', label: 'Sandbox Secret Key (show once)', value: reveal.secretKey },
              { id: 'wh', label: 'Webhook Signing Secret (show once)', value: reveal.webhookSecret },
            ].map((item) => (
              <div key={item.id} className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                <span className="text-[11px] font-medium text-slate-500 block">{item.label}</span>
                <div className="flex items-center justify-between gap-2 mt-1">
                  <code className="text-xs font-mono text-slate-900 break-all">{item.value}</code>
                  <button
                    type="button"
                    onClick={() => copy(item.id, item.value)}
                    className="p-1.5 rounded-md hover:bg-slate-200 text-slate-600 shrink-0 cursor-pointer"
                    aria-label={`Copy ${item.label}`}
                  >
                    {copied === item.id ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={onComplete}
            className="w-full py-3 px-4 text-sm font-semibold rounded-xl bg-[#0A369D] text-white hover:bg-[#082B7D] transition-colors cursor-pointer"
          >
            Enter Merchant Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-5 sm:px-8 h-16 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <VisPayLogo variant="wordmark" />
        <span className="text-xs text-slate-500 truncate max-w-[180px]">{user.email}</span>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <div className="mb-8">
          <p className="text-xs font-semibold text-[#0A369D]">Merchant Onboarding</p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 mt-1">
            Register your business on VisPay
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            Instant sandbox access with self-service API keys, hybrid settlement settings, and verification review.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="m-name" className="text-xs font-medium text-slate-700 block mb-1.5">
                Business name
              </label>
              <input
                id="m-name"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Eko Electronics Ltd"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-[#0A369D] focus:ring-2 focus:ring-[#0A369D]/15 outline-none"
              />
            </div>
            <div>
              <label htmlFor="m-email" className="text-xs font-medium text-slate-700 block mb-1.5">
                Business email
              </label>
              <input
                id="m-email"
                type="email"
                required
                value={businessEmail}
                onChange={(e) => setBusinessEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-[#0A369D] focus:ring-2 focus:ring-[#0A369D]/15 outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="m-cat" className="text-xs font-medium text-slate-700 block mb-1.5">
                Category
              </label>
              <select
                id="m-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0A369D] outline-none"
              >
                <option>Electronics &amp; Gadgets</option>
                <option>Fashion &amp; Apparel</option>
                <option>Furniture &amp; Home</option>
                <option>Health &amp; Wellness</option>
                <option>Education &amp; Training</option>
                <option>Solar &amp; Energy</option>
                <option>Travel &amp; Hospitality</option>
              </select>
            </div>
            <div>
              <label htmlFor="m-country" className="text-xs font-medium text-slate-700 block mb-1.5">
                Market
              </label>
              <select
                id="m-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0A369D] outline-none"
              >
                <option>Nigeria</option>
                <option>Ghana</option>
                <option>Kenya</option>
                <option>South Africa</option>
              </select>
            </div>
            <div>
              <label htmlFor="m-rc" className="text-xs font-medium text-slate-700 block mb-1.5">
                CAC / RC Number
              </label>
              <input
                id="m-rc"
                value={rcNumber}
                onChange={(e) => setRcNumber(e.target.value)}
                placeholder="RC-1234567"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-300 focus:border-[#0A369D] outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="m-web" className="text-xs font-medium text-slate-700 block mb-1.5">
                Website URL
              </label>
              <input
                id="m-web"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://yourstore.com.ng"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-[#0A369D] outline-none"
              />
            </div>
            <div>
              <label htmlFor="m-wh" className="text-xs font-medium text-slate-700 block mb-1.5">
                Webhook endpoint (optional)
              </label>
              <input
                id="m-wh"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://api.yourstore.com/vispay/webhook"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-[#0A369D] outline-none"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Hybrid settlement bank details</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="m-bank" className="text-xs font-medium text-slate-700 block mb-1.5">
                  Settlement bank
                </label>
                <select
                  id="m-bank"
                  value={settlementBank}
                  onChange={(e) => setSettlementBank(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0A369D] outline-none"
                >
                  {NIGERIAN_BANKS.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="m-acct" className="text-xs font-medium text-slate-700 block mb-1.5">
                  Account number
                </label>
                <input
                  id="m-acct"
                  value={settlementAccount}
                  onChange={(e) => setSettlementAccount(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="0123456789"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-slate-300 focus:border-[#0A369D] outline-none"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="m-mode" className="text-xs font-medium text-slate-700 block mb-1.5">
                  Settlement mode
                </label>
                <select
                  id="m-mode"
                  value={settlementMode}
                  onChange={(e) => setSettlementMode(e.target.value as SettlementMode)}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-[#0A369D] outline-none"
                >
                  <option value="hybrid_instant">Hybrid Instant (T+0 / T+1)</option>
                  <option value="hybrid_t1">Hybrid Split (T+1 / T+2)</option>
                  <option value="standard_t2">Standard Settlement (T+2)</option>
                </select>
              </div>
              <div>
                <label htmlFor="m-pct" className="text-xs font-medium text-slate-700 block mb-1.5">
                  Instant tranche ({instantPayoutPercent}%)
                </label>
                <input
                  id="m-pct"
                  type="range"
                  min={20}
                  max={90}
                  step={10}
                  value={instantPayoutPercent}
                  onChange={(e) => setInstantPayoutPercent(Number(e.target.value))}
                  className="w-full accent-[#0A369D] mt-2 cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Subscription plan</h2>
            <div className="grid sm:grid-cols-3 gap-3">
              {SUBSCRIPTION_PLANS.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSubscriptionTier(plan.id)}
                  className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    subscriptionTier === plan.id
                      ? 'border-[#0A369D] bg-blue-50/50'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <p className="text-sm font-bold text-slate-900">{plan.name}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{plan.audience}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg p-3.5">
            <ShieldCheck className="w-4 h-4 text-[#0A369D] shrink-0 mt-0.5" />
            <p>
              New merchants receive immediate sandbox API keys and begin with <strong>pending</strong> verification status. Commission is fixed at <strong>2.5%</strong> strictly on successfully funded transactions.
            </p>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 px-4 text-sm font-semibold rounded-xl bg-[#0A369D] text-white hover:bg-[#082B7D] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {busy ? 'Creating Merchant Account…' : 'Complete Onboarding & Generate API Keys'}
          </button>
        </form>
      </main>
    </div>
  );
}
