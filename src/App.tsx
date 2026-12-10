import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Ban, Check, Copy, Lock, LogIn, MailCheck, RefreshCw, Shield, Wrench, X } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StoreThemeProvider } from './context/StoreThemeContext';
import {
  AppFrame,
  CustomSection,
  DepositMethodItem,
  StoreApp,
  StoreBanner,
  StoreSettings,
} from './types/store';
import { BrandLogo } from './components/BrandLogo';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { BottomDock } from './components/BottomDock';
import { HomeView } from './components/HomeView';
import { AppsView } from './components/AppsView';
import { TopUpView } from './components/TopUpView';
import { TrackOrderView } from './components/TrackOrderView';
import { AccountView } from './components/AccountView';
import { AuthModal } from './components/AuthFormPanel';
import { AdminDashboardView, AdminTab } from './components/AdminDashboardView';
import { FaqView } from './components/FaqView';
import { ContactView } from './components/ContactView';
import { WalletView } from './components/WalletView';
import { CustomSectionView } from './components/CustomSectionView';
import { FallingGemsBackground } from './components/FallingGemsBackground';
import { AppSplashScreen } from './components/AppSplashScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ambientMusic } from './utils/backgroundMusic';
import { formatDateTimeAr } from './utils/format';

const VALID_ADMIN_TABS: AdminTab[] = [
  'orders',
  'deposits',
  'catalog',
  'supplier',
  'appearance',
  'music',
  'customers',
  'support',
  'team',
];

function parseAdminTabParam(value: string | null): AdminTab {
  if (value && (VALID_ADMIN_TABS as string[]).includes(value)) {
    return value as AdminTab;
  }
  return 'orders';
}

function AuthErrorBanner({
  authError,
  unauthorizedDomain,
  isInAppBrowser,
  onClose,
}: {
  authError: string;
  unauthorizedDomain: string | null;
  isInAppBrowser: boolean;
  onClose: () => void;
}) {
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const handleCopyDomain = () => {
    if (!unauthorizedDomain) return;
    void navigator.clipboard.writeText(unauthorizedDomain);
    setCopiedDomain(true);
    setTimeout(() => setCopiedDomain(false), 2000);
  };

  const handleCopyStoreUrl = () => {
    if (typeof window === 'undefined') return;
    void navigator.clipboard.writeText(window.location.origin);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  return (
    <div role="alert" className="max-w-5xl mx-auto w-full px-4 sm:px-6 pt-3">
      <div className="rounded-2xl bg-rose-950/90 border border-rose-500/45 px-4 py-3.5 shadow-lg space-y-2 text-xs sm:text-sm text-rose-100">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed font-medium">{authError}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق التنبيه"
            className="p-1 rounded-lg hover:bg-white/10 text-rose-200 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isInAppBrowser && (
          <div className="rounded-xl bg-black/35 border border-amber-400/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="text-amber-200">
              افتح الرابط في متصفح <span className="font-bold text-white">Google Chrome</span> لإتمام تسجيل الدخول بأمان.
            </p>
            <button
              type="button"
              onClick={handleCopyStoreUrl}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer shrink-0"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedUrl ? 'تم نسخ الرابط' : 'نسخ رابط المتجر'}</span>
            </button>
          </div>
        )}

        {unauthorizedDomain && (
          <div className="rounded-xl bg-black/35 border border-rose-400/25 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <p className="text-rose-200/90">
                في <span className="font-bold text-white">Firebase Console</span> افتح:{' '}
                <span dir="ltr" className="font-mono text-amber-300">
                  Authentication → Settings → Authorized domains
                </span>
                {' '}وأضف:
              </p>
              <p dir="ltr" className="font-mono font-bold text-[#FACC15]">
                {unauthorizedDomain}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyDomain}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer shrink-0"
            >
              {copiedDomain ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedDomain ? 'تم النسخ' : 'نسخ النطاق'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function StorefrontShell() {
  const {
    firebaseUser,
    profile,
    authError,
    unauthorizedDomain,
    isInAppBrowser,
    clearAuthError,
    openAuthModal,
    getToken,
    refreshProfile,
  } = useAuth();
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');
  const [trackOrderSeed, setTrackOrderSeed] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('order') || '';
  });
  const [adminTabSeed, setAdminTabSeed] = useState<AdminTab>(() => {
    const params = new URLSearchParams(window.location.search);
    return parseAdminTabParam(params.get('tab'));
  });

  const [apps, setApps] = useState<StoreApp[]>([]);
  const [banners, setBanners] = useState<StoreBanner[]>([]);
  const [depositMethods, setDepositMethods] = useState<DepositMethodItem[]>([]);
  const [customSections, setCustomSections] = useState<CustomSection[]>([]);
  const [activeAppFrame, setActiveAppFrame] = useState<AppFrame | null>(null);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [appsLoading, setAppsLoading] = useState(true);
  const [appsError, setAppsError] = useState<string | null>(null);
  const [inviteBusyId, setInviteBusyId] = useState<number | null>(null);
  const [previewLockAsVisitor, setPreviewLockAsVisitor] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const loadStorefront = useCallback(async (silent = false) => {
    if (!silent) {
      setAppsLoading(true);
      setAppsError(null);
    }
    try {
      const res = await fetch(`/api/storefront?_=${Date.now()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        if (!silent) {
          setAppsError(data.error || 'تعذر تحميل بيانات المتجر.');
        }
        return;
      }
      setApps(data.apps ?? []);
      setBanners(data.banners ?? []);
      setDepositMethods(data.depositMethods ?? []);
      setCustomSections(data.customSections ?? []);
      setActiveAppFrame(data.activeAppFrame ?? null);
      setSettings(data.settings ?? null);
      if (!data.settings?.maintenanceMode) {
        setPreviewLockAsVisitor(false);
      }
    } catch {
      if (!silent) {
        setAppsError('تعذر الاتصال بالخادم لتحميل المتجر.');
      }
    } finally {
      if (!silent) {
        setAppsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadStorefront(false);
    const interval = setInterval(() => {
      void loadStorefront(true);
    }, 60_000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadStorefront(true);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [loadStorefront]);

  useEffect(() => {
    if (!settings) return;
    ambientMusic.applySettings({
      musicMode: settings.musicMode ?? 'preset',
      musicPreset: settings.musicPreset ?? 'warm_piano',
      musicUrl: settings.musicUrl ?? null,
      hasCustomMusicFile: Boolean(settings.hasCustomMusicFile),
      musicVolume: typeof settings.musicVolume === 'number' ? settings.musicVolume : 35,
      updatedAt: settings.updatedAt,
    });
  }, [settings]);

  useEffect(() => {
    const handlePopState = () => {
      const nextPathname = window.location.pathname || '/';
      setPathname(nextPathname);
      const params = new URLSearchParams(window.location.search);
      setTrackOrderSeed(params.get('order') || '');
      if (nextPathname === '/admin') {
        setAdminTabSeed(parseAdminTabParam(params.get('tab')));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((nextPath: string, queryOrder?: string) => {
    const [rawPath, rawSearch] = nextPath.split('?');
    const cleanPath = rawPath || '/';
    const searchParams = rawSearch ? new URLSearchParams(rawSearch) : null;
    const searchOrder = searchParams ? searchParams.get('order') || '' : '';
    const searchTab = searchParams ? searchParams.get('tab') : null;
    const resolvedOrder = queryOrder !== undefined ? queryOrder : searchOrder;

    const outParams = new URLSearchParams();
    if (resolvedOrder) {
      outParams.set('order', resolvedOrder);
    }
    if (cleanPath === '/admin' && searchTab) {
      outParams.set('tab', searchTab);
    }
    const outSearch = outParams.toString();
    const fullUrl = outSearch ? `${cleanPath}?${outSearch}` : cleanPath;

    window.history.pushState({}, '', fullUrl);
    setPathname(cleanPath);
    if (resolvedOrder) {
      setTrackOrderSeed(resolvedOrder);
    } else if (cleanPath !== '/track') {
      setTrackOrderSeed('');
    }
    if (cleanPath === '/admin') {
      setAdminTabSeed(parseAdminTabParam(searchTab));
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleQuickSearch = useCallback(() => {
    if (pathname !== '/apps') {
      navigate('/apps');
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 150);
    } else {
      searchInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      searchInputRef.current?.focus();
    }
  }, [navigate, pathname]);

  const selectedApp = useMemo(() => {
    if (!pathname.startsWith('/app/')) return null;
    const slug = decodeURIComponent(pathname.replace('/app/', '').split('/')[0] || '');
    return apps.find((a) => a.slug === slug) ?? null;
  }, [apps, pathname]);

  const renderPage = () => {
    if (pathname === '/admin') {
      return (
        <AdminDashboardView
          initialTab={adminTabSeed}
          onCatalogUpdated={() => {
            void loadStorefront();
          }}
        />
      );
    }

    if (pathname === '/track') {
      return <TrackOrderView initialOrderNumber={trackOrderSeed} />;
    }

    if (pathname === '/faq') {
      return <FaqView />;
    }

    if (pathname === '/contact') {
      return <ContactView settings={settings} onNavigate={(p) => navigate(p)} />;
    }

    if (pathname === '/wallet' || pathname.startsWith('/wallet/deposit/')) {
      const selectedMethodSlug = pathname.startsWith('/wallet/deposit/')
        ? decodeURIComponent(pathname.replace('/wallet/deposit/', '').split('/')[0] || '') || null
        : null;
      return (
        <WalletView
          settings={settings}
          depositMethods={depositMethods}
          selectedMethodSlug={selectedMethodSlug}
          onSelectMethod={(slug) =>
            navigate(slug ? `/wallet/deposit/${encodeURIComponent(slug)}` : '/wallet')
          }
          onNavigateApps={() => navigate('/apps')}
        />
      );
    }

    if (pathname.startsWith('/section/')) {
      const sectionId = Number(pathname.replace('/section/', '').split('/')[0] || '');
      const matchedSection = customSections.find((s) => s.id === sectionId) ?? null;
      return (
        <CustomSectionView
          section={matchedSection}
          onBack={() => navigate('/')}
          onSelectApp={(slug) => navigate(`/app/${slug}`)}
          onNavigate={(p) => navigate(p)}
        />
      );
    }

    if (pathname === '/account') {
      return (
        <AccountView
          onNavigateAdmin={() => navigate('/admin')}
          onNavigateWallet={() => navigate('/wallet')}
          onTrackOrder={(num) => navigate('/track', num)}
        />
      );
    }

    if (pathname === '/apps') {
      return (
        <AppsView
          apps={apps}
          loading={appsLoading}
          error={appsError}
          searchInputRef={searchInputRef}
          onRetry={() => {
            void loadStorefront();
          }}
          onSelectApp={(slug) => navigate(`/app/${slug}`)}
          onBackHome={() => navigate('/')}
        />
      );
    }

    if (pathname.startsWith('/app/')) {
      if (appsLoading) {
        return (
          <main className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
            <div className="h-64 rounded-2xl bg-[#12121F] border border-purple-400/15 animate-pulse" />
          </main>
        );
      }
      if (!selectedApp) {
        return (
          <main className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
            <h1 className="font-display text-2xl font-bold text-white">التطبيق غير متوفر</h1>
            <p className="text-sm text-slate-400">
              قد يكون التطبيق متوقفاً مؤقتاً أو الرابط غير صحيح.
            </p>
            <button
              type="button"
              onClick={() => navigate('/apps')}
              className="shimmer-btn px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-sm font-semibold cursor-pointer"
            >
              العودة إلى التطبيقات
            </button>
          </main>
        );
      }

      return (
        <>
          <AppsView
            apps={apps}
            loading={appsLoading}
            error={appsError}
            searchInputRef={searchInputRef}
            onRetry={() => {
              void loadStorefront();
            }}
            onSelectApp={(slug) => navigate(`/app/${slug}`)}
            onBackHome={() => navigate('/')}
          />
          <TopUpView
            app={selectedApp}
            settings={settings}
            onBack={() => navigate('/apps')}
            onNavigateWallet={() => navigate('/wallet')}
            onTrackOrder={(num) => navigate('/track', num)}
          />
        </>
      );
    }

    return (
      <HomeView
        appsCount={apps.length}
        depositMethodsCount={depositMethods.length}
        banners={banners}
        customSections={customSections}
        settings={settings}
        onEnterApps={() => navigate('/apps')}
        onEnterWallet={() => navigate('/wallet')}
        onSelectApp={(slug) => navigate(`/app/${slug}`)}
        onOpenSection={(sectionId) => navigate(`/section/${sectionId}`)}
        onNavigate={(p) => navigate(p)}
      />
    );
  };

  const handleQuickInviteRespond = async (
    invitationId: number,
    action: 'accept' | 'decline'
  ) => {
    setInviteBusyId(invitationId);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`/api/account/invitations/${invitationId}/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        await refreshProfile();
        if (action === 'accept') {
          navigate('/admin');
        }
      }
    } finally {
      setInviteBusyId(null);
    }
  };

  const firstPendingInvite = profile?.pendingInvitations?.[0] ?? null;
  const isActiveAdmin = profile?.role === 'admin' && !profile?.isBanned;
  const isMaintenanceLockedForVisitor =
    Boolean(settings?.maintenanceMode) &&
    pathname !== '/admin' &&
    (!isActiveAdmin || previewLockAsVisitor);

  return (
    <StoreThemeProvider activeAppFrame={activeAppFrame}>
      <AppSplashScreen />
      <OfflineIndicator />
      <div className="relative min-h-[100dvh] w-full flex flex-col bg-[#07070D] text-[#F5F3FF] overflow-x-clip">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_75%_45%_at_50%_-10%,rgba(139,92,246,0.22),transparent_70%),radial-gradient(ellipse_45%_35%_at_10%_15%,rgba(250,204,21,0.09),transparent_70%)]"
        />
        <FallingGemsBackground enabled={settings ? settings.fallingGemsEnabled : true} />
        <div className="relative z-10 flex-1 flex flex-col min-h-[100dvh] w-full min-w-0">
          {appsLoading && !settings && pathname !== '/admin' ? (
            <main className="flex-1 flex flex-col items-center justify-center px-4 py-12 gap-4">
              <BrandLogo sizeClass="w-16 h-16 animate-pulse" />
              <p className="text-xs sm:text-sm text-slate-400">جاري تحميل المتجر...</p>
            </main>
          ) : isMaintenanceLockedForVisitor ? (
            <main className="flex-1 flex flex-col items-center justify-center px-4 py-12">
              <div className="shimmer-surface max-w-lg w-full rounded-3xl bg-gradient-to-b from-[#17122B]/95 to-[#0B0A14]/95 border border-[#FACC15]/40 p-7 sm:p-10 text-center space-y-6 shadow-[0_24px_60px_-15px_rgba(139,92,246,0.55)]">
                <div className="flex flex-col items-center gap-3">
                  <BrandLogo sizeClass="w-20 h-20 sm:w-24 sm:h-24" />
                  <div className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                    FOR <span className="text-[#C4B5FD]">YOU</span>{' '}
                    <span className="text-[#FACC15]">STORE</span>
                  </div>
                </div>

                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300 text-xs font-bold">
                  <Wrench className="w-4 h-4" />
                  <span>تحديث وصيانة جارية</span>
                </div>

                <div className="space-y-2">
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                    عذراً، جاري تحديث المنصة
                  </h1>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                    {settings?.maintenanceMessage ||
                      'عذراً، جاري تحديث المنصة حالياً لإضافة مزايا وتحسينات جديدة. سنعود للعمل خلال دقائق.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      void loadStorefront();
                    }}
                    className="shimmer-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-sm font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>تحديث الصفحة</span>
                  </button>
                </div>

                <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400">
                  {isActiveAdmin && previewLockAsVisitor ? (
                    <button
                      type="button"
                      onClick={() => setPreviewLockAsVisitor(false)}
                      className="px-4 py-1.5 rounded-xl bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer"
                    >
                      الخروج من معاينة الزائر والعودة للإدارة
                    </button>
                  ) : firebaseUser ? (
                    <button
                      type="button"
                      onClick={() => navigate('/admin')}
                      className="inline-flex items-center gap-1.5 text-slate-300 hover:text-[#FACC15] transition-colors cursor-pointer"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>دخول لوحة الإدارة</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        openAuthModal();
                      }}
                      className="inline-flex items-center gap-1.5 text-slate-300 hover:text-[#FACC15] transition-colors cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>دخول الإدارة</span>
                    </button>
                  )}
                </div>

                {authError && (
                  <AuthErrorBanner
                    authError={authError}
                    unauthorizedDomain={unauthorizedDomain}
                    isInAppBrowser={isInAppBrowser}
                    onClose={clearAuthError}
                  />
                )}
              </div>
            </main>
          ) : (
            <>
              <Header
                currentPath={pathname}
                onNavigate={(p) => navigate(p)}
                onQuickSearchClick={handleQuickSearch}
              />

              {authError && (
                <AuthErrorBanner
                  authError={authError}
                  unauthorizedDomain={unauthorizedDomain}
                  isInAppBrowser={isInAppBrowser}
                  onClose={clearAuthError}
                />
              )}

              {settings?.maintenanceMode && isActiveAdmin && (
                <div className="max-w-6xl mx-auto w-full px-3.5 sm:px-6 pt-3">
                  <div className="rounded-2xl bg-amber-500/15 border border-amber-400/50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-amber-200">
                    <div className="flex items-center gap-2 font-semibold">
                      <Lock className="w-4 h-4 text-[#FACC15] shrink-0" />
                      <span>
                        وضع الصيانة مفعل: الزوار يشاهدون الآن شاشة «عذراً، جاري تحديث المنصة» (تظهر لك كمدير فقط).
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (pathname === '/admin') navigate('/');
                          setPreviewLockAsVisitor(true);
                        }}
                        className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-amber-300/40 text-amber-100 font-semibold text-xs cursor-pointer"
                      >
                        معاينة شاشة القفل كزائر
                      </button>
                      {pathname !== '/admin' && (
                        <button
                          type="button"
                          onClick={() => navigate('/admin')}
                          className="px-3 py-1 rounded-lg bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer"
                        >
                          فتح لوحة الإدارة
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {profile?.isBanned && (
                <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 pt-4">
                  <div className="rounded-2xl bg-rose-950/60 border border-rose-500/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-rose-200">
                    <div className="flex items-center gap-2">
                      <Ban className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>
                        {profile.bannedUntil
                          ? `حسابك محظور مؤقتاً حتى ${formatDateTimeAr(profile.bannedUntil)}`
                          : 'حسابك محظور نهائياً من استخدام المنصة.'}
                        {profile.banReason ? ` (${profile.banReason})` : ''}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {firstPendingInvite && !profile?.isBanned && pathname !== '/account' && (
                <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 pt-4">
                  <div className="shimmer-surface rounded-2xl bg-gradient-to-l from-[#2A1759]/95 via-[#1C123B]/95 to-[#12121F] border border-[#FACC15]/50 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
                    <div className="flex items-start sm:items-center gap-2.5">
                      <MailCheck className="w-5 h-5 text-[#FACC15] shrink-0 mt-0.5 sm:mt-0" />
                      <p className="text-xs sm:text-sm font-semibold text-white">
                        {firstPendingInvite.message}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={inviteBusyId === firstPendingInvite.id}
                        onClick={() => {
                          void handleQuickInviteRespond(firstPendingInvite.id, 'accept');
                        }}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#FACC15] text-[#07070D] font-bold text-xs cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>قبول</span>
                      </button>
                      <button
                        type="button"
                        disabled={inviteBusyId === firstPendingInvite.id}
                        onClick={() => {
                          void handleQuickInviteRespond(firstPendingInvite.id, 'decline');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-white/15 text-slate-200 text-xs cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>رفض</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div key={pathname} className="page-enter flex-1 flex flex-col w-full min-w-0">
                {renderPage()}
              </div>
              {pathname !== '/' && (
                <div className="hidden md:block">
                  <Footer onNavigate={(p) => navigate(p)} />
                </div>
              )}
              <BottomDock
                currentPath={pathname}
                onNavigate={(p) => navigate(p)}
                onQuickTopUp={() => navigate('/apps')}
              />
            </>
          )}
        </div>
      </div>
    </StoreThemeProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <StorefrontShell />
      <AuthModal />
    </AuthProvider>
  );
}
