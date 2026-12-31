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
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 px-5 sm:px-8 h-16 flex items-center justify-between">
        <VisPayLogo variant="wordmark" />
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500 truncate max-w-[180px]">{user.email}</span>
          <button onClick={onSignOut} className="text-sm text-slate-600 hover:text-slate-900">Sign out</button>
        </div>
      </header>
      <section className="max-w-6xl mx-auto px-4 sm:px-8 py-10">
        <p className="text-sm font-semibold text-[#0A369D]">Merchant dashboard</p>
        <h1 className="text-3xl font-bold tracking-tight mt-2">Welcome to VisPay</h1>
        <p className="text-slate-600 mt-2">Your account is active. You can explore your dashboard now and start business verification whenever you’re ready.</p>
        <div className="grid sm:grid-cols-3 gap-4 mt-8">
          {[
            ['Transactions', 'Your payment activity will appear here.'],
            ['API & Checkout', 'Manage integration keys and checkout links after merchant setup.'],
            ['Verification', 'Complete business details to unlock live processing.'],
          ].map(([title, description]) => (
            <div key={title} className="bg-white border border-slate-200 rounded-2xl p-5">
              <h2 className="font-semibold">{title}</h2><p className="text-sm text-slate-600 mt-2">{description}</p>
            </div>
          ))}
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-6 mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div><h2 className="text-lg font-bold">Business verification</h2><p className="text-sm text-slate-600 mt-1">Submit your business information to activate your merchant workspace.</p></div>
          <button onClick={onStartVerification} className="rounded-xl bg-[#0A369D] px-5 py-3 text-sm font-semibold text-white hover:bg-[#082B7D]">Start Business Verification</button>
        </div>
      </section>
    </main>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VisPayApp />
    </ErrorBoundary>
  );
}
