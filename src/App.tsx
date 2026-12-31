import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signOutUser, testFirestoreConnection } from './lib/firebase.ts';
import { EmailAuthView } from './components/EmailAuthView.tsx';
import {
  ensureUserProfile,
  fetchProviders,
  getHostedCheckoutById,
  isAuthorizedAdmin,
  loadAdminWorkspace,
  loadMerchantWorkspace,
} from './lib/vispayStore.ts';
import { DEFAULT_PROVIDERS } from './lib/finance.ts';
import { registerAndroidBackHandler } from './lib/androidBridge.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { VisPayLogo } from './components/VisPayLogo.tsx';
import { ToastStack, type ToastMessage } from './components/Toast.tsx';
import { ApkDownloadModal } from './components/ApkDownloadModal.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { HostedCheckoutView } from './components/HostedCheckoutView.tsx';
import { ApiDocsView } from './components/ApiDocsView.tsx';
import { MerchantOnboardingView } from './components/MerchantOnboardingView.tsx';
import { MerchantPortal } from './components/MerchantPortal.tsx';
import { AdminConsole } from './components/AdminConsole.tsx';
import type {
  AdminSection,
  ApiKeyRecord,
  AppRoute,
  AuditLogRecord,
  HostedCheckoutSession,
  LedgerEntry,
  Merchant,
  MerchantSection,
  ProviderConfig,
  ProviderId,
  SettlementRecord,
  TeamMemberRecord,
  TransactionRecord,
  WebhookEventRecord,
} from './lib/types.ts';

function VisPayApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [route, setRoute] = useState<AppRoute>('landing');
  const [merchantSection, setMerchantSection] = useState<MerchantSection>('overview');
  const [adminSection, setAdminSection] = useState<AdminSection>('overview');
  const [apkModalOpen, setApkModalOpen] = useState(false);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Shared provider catalog
  const [providers, setProviders] = useState<ProviderConfig[]>(DEFAULT_PROVIDERS);

  // Checkout navigation payload
  const [checkoutSession, setCheckoutSession] = useState<HostedCheckoutSession | null>(null);
  const [checkoutDefaults, setCheckoutDefaults] = useState<{
    amount: number;
    providerId: ProviderId;
    tenor: number;
  }>({ amount: 250000, providerId: 'credpal', tenor: 6 });

  // Synchronized merchant data
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [settlements, setSettlements] = useState<SettlementRecord[]>([]);
  const [webhookEvents, setWebhookEvents] = useState<WebhookEventRecord[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMemberRecord[]>([]);
  const [hostedCheckouts, setHostedCheckouts] = useState<HostedCheckoutSession[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  // Synchronized admin data
  const [adminMerchants, setAdminMerchants] = useState<Merchant[]>([]);
  const [adminTransactions, setAdminTransactions] = useState<TransactionRecord[]>([]);
  const [adminLedger, setAdminLedger] = useState<LedgerEntry[]>([]);
  const [adminSettlements, setAdminSettlements] = useState<SettlementRecord[]>([]);
  const [adminWebhooks, setAdminWebhooks] = useState<WebhookEventRecord[]>([]);
  const [adminAudit, setAdminAudit] = useState<AuditLogRecord[]>([]);

  const historyStack = useRef<AppRoute[]>(['landing']);

  const pushToast = useCallback(
    (tone: 'success' | 'error' | 'info', title: string, detail?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, detail }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const navigate = useCallback((next: AppRoute) => {
    setRoute((current) => {
      if (current === next) return current;
      historyStack.current = [...historyStack.current.slice(-15), next];
      try {
        window.history.pushState({ route: next }, '', next === 'landing' ? '/' : `/#${next}`);
      } catch {
        // Ignore restricted history state in sandboxed frames
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
      return next;
    });
  }, []);

  const goBack = useCallback((): boolean => {
    if (apkModalOpen) {
      setApkModalOpen(false);
      return true;
    }
    if (historyStack.current.length > 1) {
      historyStack.current.pop();
      const prev = historyStack.current[historyStack.current.length - 1] || 'landing';
      setRoute(prev);
      window.scrollTo({ top: 0, behavior: 'auto' });
      return true;
    }
    if (route !== 'landing') {
      setRoute('landing');
      return true;
    }
    return false;
  }, [apkModalOpen, route]);

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const stateRoute = (e.state as { route?: AppRoute } | null)?.route;
      if (stateRoute) setRoute(stateRoute);
      else goBack();
    };
    window.addEventListener('popstate', onPop);
    const removeAndroid = registerAndroidBackHandler(goBack);
    return () => {
      window.removeEventListener('popstate', onPop);
      removeAndroid();
    };
  }, [goBack]);

  // Boot connection check, provider catalog & deep-link checkout detection
  useEffect(() => {
    testFirestoreConnection();
    fetchProviders().then(setProviders).catch(() => {});

    const params = new URLSearchParams(window.location.search);
    const checkoutId = params.get('checkout');
    if (checkoutId) {
      getHostedCheckoutById(checkoutId).then((session) => {
        if (session) {
          setCheckoutSession(session);
          setRoute('checkout');
          historyStack.current = ['landing', 'checkout'];
        }
      });
    }
  }, []);

  const refreshAllData = useCallback(async (activeUser?: User | null, adminFlag?: boolean) => {
    const targetUser = activeUser ?? user;
    const targetAdmin = adminFlag ?? isAdmin;
    const prv = await fetchProviders();
    setProviders(prv);

    if (!targetUser) return;
    setLoadingWorkspace(true);
    try {
      const mw = await loadMerchantWorkspace(targetUser.uid);
      setMerchant(mw.merchant);
      setApiKeys(mw.apiKeys);
      setTransactions(mw.transactions);
      setLedgerEntries(mw.ledgerEntries);
      setSettlements(mw.settlements);
      setWebhookEvents(mw.webhookEvents);
      setTeamMembers(mw.teamMembers);
      setHostedCheckouts(mw.hostedCheckouts);
      setAuditLogs(mw.auditLogs);

      if (targetAdmin) {
        const aw = await loadAdminWorkspace();
        setAdminMerchants(aw.merchants);
        setAdminTransactions(aw.transactions);
        setAdminLedger(aw.ledgerEntries);
        setAdminSettlements(aw.settlements);
        setAdminWebhooks(aw.webhookEvents);
        setAdminAudit(aw.auditLogs);
        setProviders(aw.providers);
      }
    } catch (err) {
      console.error('Workspace sync failed:', err);
      pushToast('error', 'Could not sync workspace data', 'Please check your connection and retry.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, [user, isAdmin, pushToast]);

  const provisionSandboxMerchant = useCallback(async (activeUser: User, adminFlag: boolean) => {
    const existing = await loadMerchantWorkspace(activeUser.uid);
    if (existing.merchant) return;
    const businessName = localStorage.getItem('vispay_signup_business') || activeUser.displayName || 'My Business';
    const businessEmail = activeUser.email || '';
    await import('./lib/vispayStore.ts').then(({ registerMerchant }) => registerMerchant(activeUser, {
      businessName,
      businessEmail,
      category: localStorage.getItem('vispay_signup_business_type') || 'General commerce',
      country: localStorage.getItem('vispay_signup_country') || 'Nigeria',
      rcNumber: '',
      websiteUrl: localStorage.getItem('vispay_signup_website') || '',
      settlementBank: 'Access Bank',
      settlementAccount: '',
      settlementMode: 'hybrid_instant',
      instantPayoutPercent: 70,
      subscriptionTier: 'starter',
      webhookUrl: '',
    }, adminFlag));
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const adminStatus = await isAuthorizedAdmin(nextUser);
        setIsAdmin(adminStatus);
        setRoute(adminStatus ? 'admin' : 'merchant');
        try {
          await ensureUserProfile(nextUser, adminStatus);
          if (!adminStatus) await provisionSandboxMerchant(nextUser, adminStatus);
          await refreshAllData(nextUser, adminStatus);
        } catch (err) {
          console.error('Profile setup failed:', err);
        }
      } else {
        setIsAdmin(false);
        setMerchant(null);
        setApiKeys([]);
        setTransactions([]);
        setLedgerEntries([]);
        setSettlements([]);
        setWebhookEvents([]);
        setTeamMembers([]);
        setHostedCheckouts([]);
        setAuditLogs([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignIn = () => navigate('merchant');



  const handleSignOut = async () => {
    await signOutUser();
    setRoute('landing');
    historyStack.current = ['landing'];
    pushToast('info', 'Signed out');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center gap-4">
        <VisPayLogo variant="full" className="w-40 h-auto animate-pulse" />
        <p className="text-xs font-medium text-slate-500">Loading VisPay…</p>
      </div>
    );
  }

  let view: React.ReactNode;

  if (route === 'checkout') {
    view = (
      <HostedCheckoutView
        providers={providers}
        user={user}
        merchant={merchant}
        session={checkoutSession}
        initialAmount={checkoutDefaults.amount}
        initialProviderId={checkoutDefaults.providerId}
        initialTenor={checkoutDefaults.tenor}
        onBack={() => goBack()}
        onRefreshData={() => refreshAllData()}
        onToast={pushToast}
      />
    );
  } else if (route === 'docs') {
    view = (
      <ApiDocsView
        onBack={() => goBack()}
        merchantCode={merchant?.merchantCode}
      />
    );
  } else if (route === 'admin') {
    if (!user || !isAdmin) {
      view = (
        <LandingPage
          providers={providers}
          isSignedIn={Boolean(user)}
          isAdmin={isAdmin}
          onSignIn={handleSignIn}
          onAdminSignIn={() => navigate('merchant')}
          onOpenMerchant={() => navigate('merchant')}
          onOpenAdmin={() => navigate('admin')}
          onOpenCheckout={(amount, providerId, tenor) => {
            setCheckoutSession(null);
            setCheckoutDefaults({ amount, providerId, tenor });
            navigate('checkout');
          }}
          onOpenDocs={() => navigate('docs')}
          onOpenApkModal={() => setApkModalOpen(true)}
        />
      );
    } else {
      view = (
        <AdminConsole
          user={user}
          merchants={adminMerchants}
          transactions={adminTransactions}
          ledgerEntries={adminLedger}
          settlements={adminSettlements}
          webhookEvents={adminWebhooks}
          auditLogs={adminAudit}
          providers={providers}
          section={adminSection}
          onChangeSection={setAdminSection}
          onRefresh={() => refreshAllData()}
          onOpenMerchantPortal={() => navigate('merchant')}
          onOpenApkModal={() => setApkModalOpen(true)}
          onBackToLanding={() => navigate('landing')}
          onSignOut={handleSignOut}
          onToast={pushToast}
        />
      );
    }
  } else if (route === 'merchant') {
    if (!user) {
      view = (
        <EmailAuthView
          onBack={() => navigate('landing')}
          onSuccess={async () => {
            const active = auth.currentUser;
            if (!active) return;
            const adminStatus = await isAuthorizedAdmin(active);
            setIsAdmin(adminStatus);
            await ensureUserProfile(active, adminStatus);
            if (!adminStatus) await provisionSandboxMerchant(active, adminStatus);
            await refreshAllData(active, adminStatus);
            navigate(adminStatus ? 'admin' : 'merchant');
          }}
          onToast={pushToast}
        />
      );
    } else if (loadingWorkspace && !merchant) {
      view = (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <p className="text-sm text-slate-600">Loading your merchant workspace…</p>
        </div>
      );
    } else if (!merchant && !showOnboarding) {
      view = (
        <MerchantDashboardEmpty
          user={user}
          onStartVerification={() => setShowOnboarding(true)}
          onOpenAdmin={() => navigate('admin')}
          onSignOut={handleSignOut}
        />
      );
    } else if (!merchant) {
      view = (
        <MerchantOnboardingView
          user={user}
          isAdmin={isAdmin}
          onComplete={async () => {
            await refreshAllData();
            setMerchantSection('overview');
            setShowOnboarding(false);
            navigate('merchant');
          }}
          onBack={() => setShowOnboarding(false)}
          onToast={pushToast}
        />
      );
    } else {
      view = (
        <MerchantPortal
          user={user}
          isAdmin={isAdmin}
          merchant={merchant}
          providers={providers}
          apiKeys={apiKeys}
          transactions={transactions}
          ledgerEntries={ledgerEntries}
          settlements={settlements}
          webhookEvents={webhookEvents}
          teamMembers={teamMembers}
          hostedCheckouts={hostedCheckouts}
          auditLogs={auditLogs}
          section={merchantSection}
          onChangeSection={setMerchantSection}
          onRefresh={() => refreshAllData()}
          onOpenCheckout={(session) => {
            setCheckoutSession(session ?? null);
            navigate('checkout');
          }}
          onOpenAdmin={() => navigate('admin')}
          onOpenApkModal={() => setApkModalOpen(true)}
          onBackToLanding={() => navigate('landing')}
          onSignOut={handleSignOut}
          onToast={pushToast}
        />
      );
    }
  } else {
    view = (
      <LandingPage
        providers={providers}
        isSignedIn={Boolean(user)}
        isAdmin={isAdmin}
        onSignIn={handleSignIn}
        onAdminSignIn={() => navigate('merchant')}
        onOpenMerchant={() => navigate('merchant')}
        onOpenAdmin={() => navigate('admin')}
        onOpenCheckout={(amount, providerId, tenor) => {
          setCheckoutSession(null);
          setCheckoutDefaults({ amount, providerId, tenor });
          navigate('checkout');
        }}
        onOpenDocs={() => navigate('docs')}
        onOpenApkModal={() => setApkModalOpen(true)}
      />
    );
  }

  return (
    <>
      {view}
      <ApkDownloadModal open={apkModalOpen} onClose={() => setApkModalOpen(false)} />
      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}



function MerchantDashboardEmpty({ user, onStartVerification, onOpenAdmin, onSignOut }: {
  user: User;
  onStartVerification: () => void;
  onOpenAdmin: () => void;
  onSignOut: () => void;
}) {
  const [mode, setMode] = useState<'test' | 'live'>('test');
  const [section, setSection] = useState('Overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menu = [
    { label: 'Overview', icon: '▦' },
    { label: 'Transactions', icon: '↗' },
    { label: 'Payment links', icon: '⌁' },
    { label: 'Hosted checkout', icon: '▣' },
    { label: 'API keys', icon: '⌘' },
    { label: 'Webhooks', icon: '⇄' },
    { label: 'Settlements', icon: '₦' },
    { label: 'Business verification', icon: '✓' },
    { label: 'Developers & API docs', icon: '〈〉' },
    { label: 'Settings', icon: '⚙' },
  ];
  const selectSection = (label: string) => {
    setSection(label);
    if (label === 'Business verification') onStartVerification();
    setMobileMenuOpen(false);
  };
  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900">
      <header className="sticky top-0 z-20 h-[72px] bg-white border-b border-slate-200 flex items-center justify-between px-4 sm:px-7">
        <div className="flex items-center gap-3"><button className="lg:hidden rounded-lg border border-slate-200 px-3 py-2 text-slate-600" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Toggle navigation">☰</button><VisPayLogo variant="wordmark" /><span className="hidden md:block text-sm text-slate-500">Merchant workspace</span></div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:block text-xs font-semibold text-slate-500">{mode === 'test' ? 'TEST MODE' : 'LIVE MODE'}</span>
          <button role="switch" aria-checked={mode === 'live'} aria-label="Switch between test and live mode" onClick={() => { if (mode === 'test') onStartVerification(); else setMode('test'); }} className={`relative h-7 w-12 rounded-full transition-colors ${mode === 'live' ? 'bg-emerald-600' : 'bg-slate-300'}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${mode === 'live' ? 'left-6' : 'left-1'}`}/></button>
          <button onClick={onStartVerification} className="rounded-lg border border-[#0A369D] px-3 py-2 text-xs font-semibold text-[#0A369D]">Verify</button>
          <span className="hidden sm:block text-xs text-slate-500 max-w-[180px] truncate">{user.email}</span>
          <button onClick={onSignOut} className="text-sm font-medium text-slate-600 hover:text-slate-900">Sign out</button>
        </div>
      </header>
      <div className="flex min-h-[calc(100vh-72px)]">
        <aside className={`${mobileMenuOpen ? 'flex' : 'hidden'} lg:flex absolute lg:static z-10 w-[250px] min-h-[calc(100vh-72px)] shrink-0 bg-white border-r border-slate-200 p-4 flex-col shadow-lg lg:shadow-none`}>
          <div className="px-3 py-3 mb-2"><p className="text-[11px] uppercase tracking-wider font-bold text-slate-400">Workspace</p><p className="font-semibold mt-1">VisPay Merchant</p></div>
          <nav className="space-y-1">{menu.map(item => <button key={item.label} onClick={() => selectSection(item.label)} className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left text-sm font-medium ${section === item.label ? 'bg-blue-50 text-[#0A369D]' : 'text-slate-600 hover:bg-slate-50'}`}><span className="w-6 text-center text-lg">{item.icon}</span>{item.label}</button>)}</nav>
          <div className="mt-auto rounded-2xl bg-blue-50 p-4"><p className="text-sm font-bold text-[#0A369D]">Unlock live payments</p><p className="text-xs text-slate-600 mt-2">Complete business verification to request live access.</p><button onClick={onStartVerification} className="mt-3 w-full rounded-lg bg-[#0A369D] text-white py-2 text-xs font-semibold">Verify business</button></div>
        </aside>
        <main className="flex-1 min-w-0 px-4 sm:px-7 lg:px-9 py-7 max-w-[1500px]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-7">
            <div><p className="text-sm font-semibold text-[#0A369D]">Merchant dashboard / {section}</p><h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2">{section === 'Overview' ? 'Good morning. Welcome to VisPay.' : section}</h1><p className="text-slate-500 mt-2 text-sm">Manage payments, checkout links and your merchant integration from one workspace.</p></div>
            <button onClick={onStartVerification} className="hidden">Start business verification</button>
          </div>
          {section === 'Overview' ? <>
            <div className="flex items-center justify-between rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 mb-6"><div className="flex items-center gap-3"><span className="h-2.5 w-2.5 rounded-full bg-amber-500"/><div><p className="text-sm font-semibold">{mode === 'test' ? 'Test environment' : 'Live environment'}</p><p className="text-xs text-slate-600">{mode === 'test' ? 'Sandbox mode selected. Use test credentials and simulated payment flows.' : 'Live access requires approved business verification.'}</p></div></div><span className="rounded-full px-3 py-1 text-xs font-bold bg-amber-100 text-amber-800">{mode.toUpperCase()}</span></div>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mb-6">{[['Successful payments','₦0.00','No transactions yet'],['Transactions','0','Activity will appear here'],['Payment links','0','Create and manage links'],['Account status',mode === 'test' ? 'Test' : 'Verification','Current environment']].map(([label,value,sub])=><div key={label} className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-sm"><p className="text-sm text-slate-500">{label}</p><p className="text-xl sm:text-2xl font-bold mt-3">{value}</p><p className="text-xs text-slate-500 mt-2">{sub}</p></div>)}</div>
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5"><section className="xl:col-span-2 rounded-2xl bg-white border border-slate-200 p-5"><h2 className="font-bold text-lg">Workspace shortcuts</h2><div className="grid sm:grid-cols-2 gap-3 mt-4">{menu.slice(1).map(item=><button key={item.label} onClick={()=>selectSection(item.label)} className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 text-left hover:border-blue-300 hover:bg-blue-50"><span className="text-[#0A369D] text-xl">{item.icon}</span><span className="font-semibold text-sm">{item.label}<span className="block font-normal text-xs text-slate-500 mt-1">Open {item.label.toLowerCase()} workspace</span></span></button>)}</div></section><section className="rounded-2xl bg-white border border-slate-200 p-5"><h2 className="font-bold text-lg">Live account</h2><p className="text-sm text-slate-500 mt-2">Complete business verification to request live payment processing.</p><button onClick={onStartVerification} className="mt-4 rounded-lg border border-[#0A369D] px-3 py-2 text-xs font-semibold text-[#0A369D]">Verify business</button></section></div>
          </> : <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-7">
            <div className="flex items-center justify-between flex-wrap gap-3"><div><p className="text-xs uppercase tracking-wider text-slate-400 font-bold">{mode.toUpperCase()} WORKSPACE</p><h2 className="text-xl font-bold mt-1">{section}</h2></div><button onClick={()=>setSection('Overview')} className="text-sm text-[#0A369D] font-semibold">← Overview</button></div>
            {section === 'API keys' ? <><p className="text-sm text-slate-500 mt-3">Manage credentials for the selected environment. Test and live credentials must remain separate.</p><div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="font-semibold text-sm">API credential provisioning</p><p className="text-xs text-slate-600 mt-1">Keys are issued and stored securely by the VisPay API. This page must be connected to the authenticated key service before displaying or generating real credentials; no fake keys are shown.</p></div><button onClick={()=>setSection('Developers & API docs')} className="mt-4 rounded-lg bg-[#0A369D] px-4 py-2 text-sm font-semibold text-white">View API documentation</button></> :
            section === 'Business verification' ? <><p className="text-sm text-slate-500 mt-3">Submit your business details and documents to request live processing.</p><button onClick={onStartVerification} className="mt-4 rounded-lg bg-[#0A369D] px-4 py-2 text-sm font-semibold text-white">Open verification form</button></> :
            section === 'Settings' ? <><p className="text-sm text-slate-500 mt-3">Merchant account and workspace preferences.</p><div className="mt-5 grid sm:grid-cols-2 gap-3"><div className="rounded-xl border p-4"><p className="text-xs text-slate-500">Signed in as</p><p className="font-semibold mt-1">{user.email}</p></div><div className="rounded-xl border p-4"><p className="text-xs text-slate-500">Environment</p><p className="font-semibold mt-1">{mode === 'test' ? 'Test / Sandbox' : 'Live'}</p></div></div><button onClick={onSignOut} className="mt-4 rounded-lg border px-4 py-2 text-sm">Sign out</button></> :
            section === 'Developers & API docs' ? <><p className="text-sm text-slate-500 mt-3">Integration guides and API reference.</p><button onClick={()=>window.open('https://vispay-bnpl.vercel.app/api-docs','_blank')} className="mt-4 rounded-lg border border-[#0A369D] text-[#0A369D] px-4 py-2 text-sm font-semibold">Open API reference</button></> :
            <><p className="text-sm text-slate-500 mt-3">{section} workspace for {mode} mode.</p><p className="text-xs text-slate-500 mt-2">This page is separated from Overview. Transaction, link, webhook, and settlement records will appear here when the corresponding merchant service is connected.</p>{section === 'Payment links' || section === 'Hosted checkout' ? <button onClick={()=>setSection('API keys')} className="mt-4 rounded-lg bg-[#0A369D] px-4 py-2 text-sm font-semibold text-white">Set up API integration</button> : null}</>}
          </section>}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VisPayApp />
    </ErrorBoundary>
  );
}
