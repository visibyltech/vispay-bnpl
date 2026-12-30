import React from 'react';
import { ArrowUpRight, ShieldCheck, Store, Wallet, Activity, Layers3, CircleCheck, ChevronRight } from 'lucide-react';
import { VisPayLogo } from './VisPayLogo.tsx';

interface LandingPageProps {
  providers: any[];
  isSignedIn: boolean;
  isAdmin: boolean;
  onSignIn: () => void;
  onOpenMerchant: () => void;
  onOpenAdmin: () => void;
  onOpenCheckout: (amount: number, providerId: any, tenor: number) => void;
  onOpenDocs: () => void;
  onOpenApkModal: () => void;
}

export function LandingPage({ providers, isSignedIn, isAdmin, onSignIn, onOpenMerchant, onOpenAdmin, onOpenCheckout, onOpenDocs }: LandingPageProps) {
  const enter = () => isSignedIn ? onOpenMerchant() : onSignIn();
  return <div className="min-h-screen bg-[#f7f9fc] text-[#101b32]">
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[76px] max-w-[1240px] items-center justify-between px-5 sm:px-8">
        <button onClick={() => window.scrollTo({top:0,behavior:'smooth'})} aria-label="VisPay home"><VisPayLogo variant="wordmark" /></button>
        <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
          <a href="#platform" className="hover:text-blue-800">Platform</a><a href="#network" className="hover:text-blue-800">Financing network</a><a href="#business" className="hover:text-blue-800">For business</a><button onClick={onOpenDocs} className="hover:text-blue-800">Developers</button>
        </nav>
        <button onClick={enter} className="rounded-xl bg-[#123c9a] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-900/15 transition hover:bg-[#0d2f7b]">{isSignedIn?'Open dashboard':'Merchant portal'} <ArrowUpRight className="ml-1 inline h-4 w-4"/></button>
      </div>
    </header>
    <main>
      <section className="relative overflow-hidden bg-[#0b1731] text-white">
        <div className="absolute inset-0 opacity-30" style={{backgroundImage:'radial-gradient(ellipse at 75% 20%, #426be4 0%, transparent 36%), radial-gradient(ellipse at 10% 100%, #1c4c9d 0%, transparent 42%)'}}/>
        <div className="relative mx-auto grid max-w-[1240px] items-center gap-14 px-5 py-20 sm:px-8 lg:grid-cols-[1.04fr_.96fr] lg:py-28">
          <div>
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[.06] px-4 py-2 text-xs font-semibold tracking-wide text-blue-100"><span className="h-2 w-2 rounded-full bg-emerald-400"/> BNPL infrastructure for African commerce</div>
            <h1 className="max-w-[700px] text-5xl font-semibold leading-[1.06] tracking-[-.045em] sm:text-6xl xl:text-[68px]">One checkout.<br/><span className="text-blue-300">More ways to pay.</span></h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-slate-300">VisPay helps merchants offer flexible financing through a single integration—while giving teams a clear view of applications, funding, fees and settlement.</p>
            <div className="mt-9 grid grid-cols-2 gap-3"><button onClick={enter} className="flex min-h-[64px] items-center justify-center rounded-xl bg-white px-3 py-4 text-center text-sm font-semibold text-[#102b69] shadow-xl transition hover:bg-blue-50 sm:px-5 sm:text-base">{isSignedIn?'Go to dashboard':'Create merchant account'} <ArrowUpRight className="ml-2 inline h-4 w-4 shrink-0"/></button><button onClick={onOpenDocs} className="flex min-h-[64px] items-center justify-center rounded-xl border border-white/20 px-3 py-4 text-center text-sm font-semibold text-white transition hover:bg-white/10 sm:px-5 sm:text-base">Developer docs</button></div>
            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-sm text-slate-300"><span><ShieldCheck className="mr-2 inline h-4 w-4 text-blue-300"/> Approval ≠ funding</span><span><Activity className="mr-2 inline h-4 w-4 text-blue-300"/> Transaction visibility</span><span><Layers3 className="mr-2 inline h-4 w-4 text-blue-300"/> Modular lender rails</span></div>
          </div>
          <div className="mx-auto w-full max-w-[520px]">
            <div className="rounded-[28px] border border-white/15 bg-white/[.08] p-3 shadow-2xl shadow-black/30 backdrop-blur">
              <div className="rounded-[20px] bg-white p-6 text-slate-900 sm:p-8">
                <div className="flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-[.15em] text-slate-400">Merchant overview</p><p className="mt-1 text-xl font-semibold">Your finance operations</p></div><div className="rounded-xl bg-blue-50 p-3 text-blue-800"><Wallet className="h-5 w-5"/></div></div>
                <div className="mt-7 rounded-2xl bg-gradient-to-br from-[#123c9a] to-[#1c5bc4] p-6 text-white"><p className="text-sm text-blue-100">Transaction monitoring</p><p className="mt-2 text-3xl font-semibold tracking-tight">One connected platform</p><div className="mt-5 flex items-center gap-2 text-xs text-blue-100"><span className="rounded-full bg-white/15 px-3 py-1.5">Applications</span><ChevronRight className="h-3 w-3"/><span className="rounded-full bg-white/15 px-3 py-1.5">Funding</span><ChevronRight className="h-3 w-3"/><span className="rounded-full bg-white/15 px-3 py-1.5">Settlement</span></div></div>
                <div className="mt-5 grid grid-cols-2 gap-4"><div className="rounded-2xl border border-slate-100 bg-slate-50 p-4"><Store className="h-5 w-5 text-blue-700"/><p className="mt-3 text-xs text-slate-500">Merchant tools</p><p className="mt-1 font-semibold">Checkout &amp; API</p></div><div className="rounded-2xl border border-slate-100 bg-slate-50 p-4"><Activity className="h-5 w-5 text-blue-700"/><p className="mt-3 text-xs text-slate-500">Finance operations</p><p className="mt-1 font-semibold">Ledger &amp; payouts</p></div></div>
                <p className="mt-4 text-[11px] leading-5 text-slate-400">Platform preview illustration. Live transaction figures appear after merchant and provider connections are configured.</p>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-[1240px] px-5 py-16 sm:px-8 lg:py-20">
        <div className="grid gap-8 lg:grid-cols-[.8fr_1.2fr] lg:items-end"><div><p className="text-sm font-bold uppercase tracking-[.15em] text-blue-800">Built around real workflows</p><h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">A clearer way to manage flexible payments.</h2></div><p className="max-w-2xl text-base leading-7 text-slate-600">Bring merchant checkout, lender applications, funding confirmation and settlement records into one operational view. VisPay is designed to keep every step traceable—not treat a credit approval as cash received.</p></div>
        <div id="platform" className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            {n:'01',icon:<Store/>,title:'Merchant workspace',desc:'Manage your store profile, checkout integration, API access, transactions and account activity from one portal.'},
            {n:'02',icon:<ShieldCheck/>,title:'Application-to-funding tracking',desc:'Keep application, lender decision, funding confirmation and settlement as distinct transaction milestones.'},
            {n:'03',icon:<Wallet/>,title:'Settlement visibility',desc:'Review transaction amounts, platform fees, provider deductions, refunds and payout records with a clear audit trail.'}
          ].map(x=><article key={x.n} className="rounded-3xl border border-slate-200 bg-white p-7 shadow-[0_8px_30px_rgba(15,35,75,.04)] transition hover:-translate-y-1 hover:shadow-[0_16px_40px_rgba(15,35,75,.08)]"><div className="flex items-center justify-between"><span className="rounded-xl bg-blue-50 p-3 text-blue-800">{x.icon}</span><span className="text-sm font-semibold text-slate-300">{x.n}</span></div><h3 className="mt-6 text-xl font-semibold">{x.title}</h3><p className="mt-3 leading-7 text-slate-600">{x.desc}</p></article>)}
        </div>
      </section>
      <section id="network" className="border-y border-slate-200 bg-white py-16 lg:py-20"><div className="mx-auto max-w-[1240px] px-5 sm:px-8"><div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="text-sm font-bold uppercase tracking-[.15em] text-blue-800">Financing network</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Financing providers</h2></div><p className="max-w-lg text-sm leading-6 text-slate-500">Provider availability depends on approved commercial access and completed technical integration. We won't present unconnected rails as live.</p></div><div className="mt-8 grid gap-4 md:grid-cols-3">{providers.map(p=><div key={p.id} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5"><div className="rounded-xl bg-white p-3 text-blue-800 shadow-sm"><Layers3 className="h-5 w-5"/></div><div><p className="font-semibold">{p.name}</p></div></div>)}</div></div></section>
      <section id="business" className="mx-auto max-w-[1240px] px-5 py-16 sm:px-8 lg:py-20"><div className="rounded-[28px] bg-[#10264e] p-8 text-white sm:p-12 lg:flex lg:items-center lg:justify-between"><div className="max-w-2xl"><p className="text-sm font-semibold uppercase tracking-[.15em] text-blue-300">Start building with VisPay</p><h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Give your customers flexible payment options.</h2><p className="mt-4 leading-7 text-blue-100/80">Create a merchant account to explore the platform and prepare your integration.</p></div><button onClick={enter} className="mt-7 inline-flex shrink-0 items-center rounded-xl bg-white px-6 py-4 font-semibold text-[#102b69] transition hover:bg-blue-50 lg:mt-0">{isSignedIn?'Open dashboard':'Get started'} <ArrowUpRight className="ml-2 h-4 w-4"/></button></div></section>
      {isAdmin&&<div className="mx-auto max-w-[1240px] px-5 pb-8 sm:px-8"><button onClick={onOpenAdmin} className="text-sm font-semibold text-blue-800">Open super admin console <ArrowUpRight className="ml-1 inline h-4 w-4"/></button></div>}
    </main>
    <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex max-w-[1240px] flex-col gap-5 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between"><VisPayLogo variant="wordmark"/><div className="flex flex-wrap gap-6 text-sm text-slate-500"><button onClick={onOpenDocs} className="hover:text-blue-800">Developer documentation</button><a href="#platform" className="hover:text-blue-800">Platform</a><span>© {new Date().getFullYear()} Visibyl Technologies</span><span className="inline-flex items-center gap-1"><CircleCheck className="h-3.5 w-3.5"/> Flexible payment</span></div></div></footer>
  </div>;
}
