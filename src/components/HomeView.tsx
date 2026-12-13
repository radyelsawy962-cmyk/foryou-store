import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Crown,
  ExternalLink,
  Layers,
  MapPin,
  MessageCircle,
  Radio,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import {
  CustomSection,
  ImperialFrameStyle,
  StoreBanner,
  StoreSettings,
  VipSpotlightItem,
} from '../types/store';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { formatPriceUsd } from '../utils/format';
import { BrandIntroCinema } from './BrandIntroCinema';
import { BrandLogo } from './BrandLogo';
import { IMPERIAL_FRAME_STYLES, ImperialCircularAvatar } from './ImperialCircularAvatar';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  appsCount: number;
  depositMethodsCount: number;
  banners: StoreBanner[];
  customSections: CustomSection[];
  vipSpotlights?: VipSpotlightItem[];
  settings: StoreSettings | null;
  onEnterApps: () => void;
  onEnterWallet: () => void;
  onSelectApp: (slug: string) => void;
  onOpenSection: (sectionId: number) => void;
  onNavigate: (path: string) => void;
}

const FALLBACK_BANNER: StoreBanner = {
  id: 0,
  title: 'جميع طرق الدفع والتحويل متوفرة',
  subtitle: 'شحن فوري وآمن برقم المعرف (ID) فقط خلال ثوانٍ',
  badge: 'FOR YOU STORE',
  imageUrl: '/src/assets/images/banner_instant_topup_1796612637572.jpg',
  targetAppSlug: null,
  targetType: 'apps',
  targetUrl: null,
  isActive: true,
  sortOrder: 0,
  createdAt: '',
};

const DEPOSIT_SHOWCASE_IMAGE =
  '/src/assets/images/card_deposit_showcase_1796692342429.jpg';

function buildWaLink(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  return `https://wa.me/${digits}`;
}

export function HomeView({
  appsCount,
  depositMethodsCount,
  banners,
  customSections,
  vipSpotlights = [],
  settings,
  onEnterApps,
  onEnterWallet,
  onSelectApp,
  onOpenSection,
  onNavigate,
}: HomeViewProps) {
  const vipCustomers = vipSpotlights.filter((item) => item.kind === 'vip_customer');
  const featuredAgencies = vipSpotlights.filter(
    (item) => item.kind === 'featured_agency'
  );
  const slides = banners.length > 0 ? banners : [FALLBACK_BANNER];
  const [activeSlide, setActiveSlide] = useState(0);
  const [bannerImgFailed, setBannerImgFailed] = useState<Record<number, boolean>>({});
  const [appsShowcaseFailed, setAppsShowcaseFailed] = useState(false);
  const [depositShowcaseFailed, setDepositShowcaseFailed] = useState(false);
  const {
    isInstalled,
    isBannerDismissed,
    hasNativePrompt,
    isInAppBrowser,
    isIOS,
    justInstalled,
    dismissInstalledConfirmation,
  } = usePWAInstall();

  // Touch & pointer swipe state for banner slider
  const pointerStartX = useRef<number | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const didSwipe = useRef(false);

  useEffect(() => {
    if (activeSlide >= slides.length) {
      setActiveSlide(0);
    }
  }, [slides.length, activeSlide]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [slides.length]);

  const currentSlide = slides[activeSlide] ?? slides[0];
  const entryTitle = settings?.entryCardTitle || 'شحن تطبيقات';
  const entrySubtitle =
    settings?.entryCardSubtitle || 'الدردشة الصوتية والبث المباشر';
  const entryImage =
    settings?.entryCardImageUrl ||
    '/src/assets/images/card_apps_showcase_1796612637758.jpg';

  const depositTitle = settings?.depositCardTitle || 'إيداع رصيد';
  const depositSubtitle =
    settings?.depositCardSubtitle || 'اشحن محفظتك بسهولة وأمان';
  const depositImage = settings?.depositCardImageUrl || DEPOSIT_SHOWCASE_IMAGE;

  const goPrevSlide = () => {
    setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const goNextSlide = () => {
    setActiveSlide((prev) => (prev + 1) % slides.length);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (slides.length <= 1) return;
    pointerStartX.current = e.clientX;
    didSwipe.current = false;
    setDragOffsetX(0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartX.current === null) return;
    const delta = e.clientX - pointerStartX.current;
    if (Math.abs(delta) > 12) {
      didSwipe.current = true;
    }
    setDragOffsetX(Math.max(-90, Math.min(90, delta)));
  };

  const handlePointerFinish = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartX.current === null) return;
    const delta = e.clientX - pointerStartX.current;
    pointerStartX.current = null;
    setDragOffsetX(0);

    if (Math.abs(delta) > 35 && slides.length > 1) {
      // Swipe left or right switches banner smoothly
      if (delta < 0) {
        goNextSlide();
      } else {
        goPrevSlide();
      }
      window.setTimeout(() => {
        didSwipe.current = false;
      }, 120);
      return;
    }
    if (!didSwipe.current) {
      handleBannerClick();
    }
    didSwipe.current = false;
  };

  const handleBannerClick = () => {
    const tType = currentSlide.targetType || (currentSlide.targetAppSlug ? 'app' : 'apps');
    if (tType === 'wallet') {
      onEnterWallet();
    } else if (tType === 'contact') {
      onNavigate('/contact');
    } else if (tType === 'section' && currentSlide.targetUrl) {
      const secId = Number(currentSlide.targetUrl);
      if (Number.isInteger(secId) && secId > 0) {
        onOpenSection(secId);
      } else {
        onEnterApps();
      }
    } else if (tType === 'url' && currentSlide.targetUrl?.startsWith('https://')) {
      window.open(currentSlide.targetUrl, '_blank', 'noopener,noreferrer');
    } else if (currentSlide.targetAppSlug) {
      onSelectApp(currentSlide.targetAppSlug);
    } else {
      onEnterApps();
    }
  };

  const waNum1 = (settings?.whatsappNumber1 || '').trim();
  const waNum2 = (settings?.whatsappNumber2 || '').trim();
  const waChannel = (settings?.whatsappChannelUrl || '').trim();
  const hasWhatsappContent =
    (settings?.whatsappEnabled ?? true) &&
    (Boolean(waNum1) || Boolean(waNum2) || Boolean(waChannel));

  return (
    <main className="max-w-4xl mx-auto w-full px-3.5 sm:px-6 pt-3 sm:pt-5 pb-[82px] md:pb-10 flex-1 flex flex-col justify-start gap-3.5 sm:gap-5">
      {/* 0. Continuous Video-Style Brand Intro Stage */}
      <BrandIntroCinema />

      {/* 1. Touch-Swipeable Promotional Carousel Banner */}
      <section aria-label="العروض الرئيسية" className="space-y-1.5 sm:space-y-2">
        <div
          role="region"
          aria-roledescription="شريط العروض المتحرك"
          className="relative group"
        >
          <div
            role="button"
            tabIndex={0}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerFinish}
            onPointerCancel={() => {
              pointerStartX.current = null;
              setDragOffsetX(0);
              didSwipe.current = false;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleBannerClick();
              } else if (e.key === 'ArrowRight') {
                goPrevSlide();
              } else if (e.key === 'ArrowLeft') {
                goNextSlide();
              }
            }}
            style={{
              transform: dragOffsetX ? `translateX(${dragOffsetX * 0.45}px)` : undefined,
            }}
            className="shimmer-surface touch-pan-y select-none relative block w-full h-[126px] sm:h-[176px] lg:h-[196px] rounded-2xl sm:rounded-3xl overflow-hidden border border-purple-400/25 hover:border-[#FACC15]/60 bg-[#120F24] text-right transition-[border-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
          >
            {!bannerImgFailed[currentSlide.id] ? (
              <img
                src={currentSlide.imageUrl}
                alt={currentSlide.title}
                draggable={false}
                referrerPolicy="no-referrer"
                onError={() =>
                  setBannerImgFailed((prev) => ({ ...prev, [currentSlide.id]: true }))
                }
                className="w-full h-full object-cover transition-opacity duration-300 pointer-events-none"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-l from-[#2A1554] via-[#17112B] to-[#261B12]" />
            )}

            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-l from-[#07070D]/90 via-[#07070D]/52 to-transparent pointer-events-none"
            />

            <div className="absolute inset-0 p-3.5 sm:p-6 lg:p-7 flex flex-col justify-between pointer-events-none">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <BrandLogo sizeClass="w-11 h-11 sm:w-14 sm:h-14" />
                <div className="text-xs sm:text-sm font-extrabold tracking-wide text-[#FACC15]">
                  {currentSlide.badge}
                </div>
              </div>

              <div className="max-w-xl space-y-0.5 sm:space-y-1">
                <h2 className="font-display font-extrabold text-base sm:text-2xl lg:text-[26px] text-white leading-snug line-clamp-1">
                  {currentSlide.title}
                </h2>
                {currentSlide.subtitle && (
                  <p className="text-[11px] sm:text-sm text-slate-200 line-clamp-1">
                    {currentSlide.subtitle}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Left/Right Slider Controls */}
          {slides.length > 1 && (
            <>
              <button
                type="button"
                aria-label="البنر السابق"
                onClick={(e) => {
                  e.stopPropagation();
                  goPrevSlide();
                }}
                className="absolute top-1/2 -translate-y-1/2 right-2 w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition cursor-pointer z-20"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="البنر التالي"
                onClick={(e) => {
                  e.stopPropagation();
                  goNextSlide();
                }}
                className="absolute top-1/2 -translate-y-1/2 left-2 w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition cursor-pointer z-20"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {/* Slide Pagination Dots */}
        {slides.length > 1 && (
          <div className="flex items-center justify-center gap-1.5">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`عرض الشريحة ${idx + 1}`}
                onClick={() => setActiveSlide(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  activeSlide === idx
                    ? 'w-5 bg-[#FACC15]'
                    : 'w-1.5 bg-purple-400/35 hover:bg-purple-300/60'
                }`}
              />
            ))}
          </div>
        )}
      </section>

      {/* 2. Compact Luminous Announcement Strip */}
      {(settings?.announcementEnabled ?? true) && (
        <div className="shimmer-surface rounded-xl sm:rounded-2xl bg-gradient-to-l from-[#6D28D9] via-[#8B5CF6] to-[#5B21B6] border border-purple-200/25 px-3 sm:px-5 py-2 sm:py-2.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-center text-[11px] sm:text-xs font-semibold text-white shadow-[0_8px_24px_-10px_rgba(139,92,246,0.75)]">
          <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FACC15] shrink-0" />
          <span>
            {settings?.announcementText ||
              'شحن فوري وآمن 100% برقم المعرف (ID) فقط · تسليم خلال ثوانٍ لجميع تطبيقات البث'}
          </span>
        </div>
      )}

      {/* 3. Side-by-Side Square Entry Cards with Admin-Controllable Outer Frames */}
      <section
        aria-label="أقسام المتجر الرئيسية"
        className="white-sheen-grid grid grid-cols-2 gap-3 sm:gap-5 max-w-2xl mx-auto w-full"
      >
        {/* Square Card 1: Top-Up Apps */}
        <button
          type="button"
          onClick={onEnterApps}
          className="white-sheen-card group relative flex flex-col w-full rounded-2xl sm:rounded-3xl overflow-hidden border border-purple-400/35 hover:border-[#FACC15]/80 bg-[#120F22] shadow-[0_18px_40px_-16px_rgba(139,92,246,0.45)] transition-all duration-200 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
        >
          <div className="relative w-full aspect-square overflow-hidden">
            {!appsShowcaseFailed ? (
              <img
                src={entryImage}
                alt={entryTitle}
                referrerPolicy="no-referrer"
                onError={() => setAppsShowcaseFailed(true)}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#2B144A] to-[#110F1E]" />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#07070D]/95 via-[#07070D]/30 to-transparent"
            />

            {settings?.appsCardFrameUrl && (
              <img
                src={settings.appsCardFrameUrl}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 z-10 w-full h-full object-cover opacity-90 mix-blend-screen"
              />
            )}

            <div className="absolute top-2.5 right-2.5 left-2.5 sm:top-3.5 sm:right-3.5 sm:left-3.5 z-20 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <BrandLogo sizeClass="w-9 h-9 sm:w-11 sm:h-11" />
                <span className="hidden sm:inline font-display font-extrabold text-xs text-[#FACC15] truncate">
                  FOR YOU
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] sm:text-xs font-semibold text-purple-100 bg-black/55 backdrop-blur-sm border border-white/15 rounded-lg px-2 py-0.5 shrink-0">
                <Coins className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#FACC15]" />
                <span>{appsCount > 0 ? `${appsCount} تطبيق` : 'فوري'}</span>
              </span>
            </div>

            <div className="absolute bottom-2.5 right-2.5 left-2.5 sm:bottom-3.5 sm:right-3.5 sm:left-3.5 z-20 text-right space-y-0.5">
              <h2 className="font-display text-sm sm:text-xl font-extrabold text-white leading-tight truncate drop-shadow">
                {entryTitle}
              </h2>
              <p className="text-[10px] sm:text-xs text-slate-200 flex items-center justify-between gap-1.5">
                <span className="truncate">{entrySubtitle}</span>
                <span className="inline-flex items-center gap-0.5 font-bold text-[#FACC15] shrink-0">
                  <span>دخول</span>
                  <ArrowLeft className="w-3 h-3 sm:w-3.5 sm:h-3.5 transition-transform group-hover:-translate-x-1" />
                </span>
              </p>
            </div>
          </div>

          <div className="bg-[#0B0A14] border-t border-purple-400/15 py-2 sm:py-2.5 px-2.5 sm:px-4 flex items-center justify-center">
            <span className="font-display font-bold text-xs sm:text-base text-white group-hover:text-[#FACC15] transition-colors truncate">
              {entryTitle}
            </span>
          </div>
        </button>

        {/* Square Card 2: Wallet Deposit */}
        <button
          type="button"
          onClick={onEnterWallet}
          className="white-sheen-card group relative flex flex-col w-full rounded-2xl sm:rounded-3xl overflow-hidden border border-[#FACC15]/35 hover:border-[#FACC15]/85 bg-[#120F22] shadow-[0_18px_40px_-16px_rgba(250,204,21,0.3)] transition-all duration-200 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
        >
          <div className="relative w-full aspect-square overflow-hidden">
            {!depositShowcaseFailed ? (
              <img
                src={depositImage}
                alt={depositTitle}
                referrerPolicy="no-referrer"
                onError={() => setDepositShowcaseFailed(true)}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#2B1F0E] via-[#1C1232] to-[#0E0C18]" />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#07070D]/95 via-[#07070D]/30 to-transparent"
            />

            {settings?.depositCardFrameUrl && (
              <img
                src={settings.depositCardFrameUrl}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 z-10 w-full h-full object-cover opacity-90 mix-blend-screen"
              />
            )}

            <div className="absolute top-2.5 right-2.5 left-2.5 sm:top-3.5 sm:right-3.5 sm:left-3.5 z-20 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <BrandLogo sizeClass="w-9 h-9 sm:w-11 sm:h-11" />
                <span className="hidden sm:inline font-display font-extrabold text-xs text-[#FACC15] truncate">
                  FOR YOU
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] sm:text-xs font-semibold text-amber-100 bg-black/55 backdrop-blur-sm border border-[#FACC15]/30 rounded-lg px-2 py-0.5 shrink-0">
                <Wallet className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#FACC15]" />
                <span>
                  {depositMethodsCount > 0 ? `${depositMethodsCount} طرق` : 'إيداع'}
                </span>
              </span>
            </div>

            <div className="absolute bottom-2.5 right-2.5 left-2.5 sm:bottom-3.5 sm:right-3.5 sm:left-3.5 z-20 text-right space-y-0.5">
              <h2 className="font-display text-sm sm:text-xl font-extrabold text-white leading-tight truncate drop-shadow">
                {depositTitle}
              </h2>
              <p className="text-[10px] sm:text-xs text-slate-200 flex items-center justify-between gap-1.5">
                <span className="truncate">{depositSubtitle}</span>
                <span className="inline-flex items-center gap-0.5 font-bold text-[#FACC15] shrink-0">
                  <span>دخول</span>
                  <ArrowLeft className="w-3 h-3 sm:w-3.5 sm:h-3.5 transition-transform group-hover:-translate-x-1" />
                </span>
              </p>
            </div>
          </div>

          <div className="bg-[#0B0A14] border-t border-[#FACC15]/20 py-2 sm:py-2.5 px-2.5 sm:px-4 flex items-center justify-center">
            <span className="font-display font-bold text-xs sm:text-base text-white group-hover:text-[#FACC15] transition-colors truncate">
              {depositTitle}
            </span>
          </div>
        </button>
      </section>

      {/* 3.5 High-Visibility Mobile App Direct Install CTA (placed right after main cards) */}
      {!isInstalled && !isBannerDismissed ? (
        <section
          aria-label="تثبيت تطبيق المتجر على الجوال"
          className="max-w-2xl mx-auto w-full rounded-2xl border border-[#FACC15]/35 bg-gradient-to-l from-[#1C123B]/95 via-[#140E2A]/95 to-[#0D0A18]/95 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-[0_14px_34px_-16px_rgba(250,204,21,0.28)]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FACC15]/25 to-[#8B5CF6]/25 border border-[#FACC15]/45 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-[#FACC15]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-extrabold text-white">
                تنزيل وتثبيت تطبيق FOR YOU STORE على الجوال
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
                {hasNativePrompt
                  ? 'اضغط «تثبيت تلقائي الآن» لإضافة التطبيق مباشرة على شاشتك الرئيسية في ثانية واحدة.'
                  : isInAppBrowser
                    ? 'افتح الرابط في متصفح Chrome أو Safari ليظهر لك زر التثبيت المباشر على الشاشة.'
                    : isIOS
                      ? 'أضف المنصة إلى شاشة iPhone الرئيسية عبر متصفح Safari للوصول الفوري بضغطة واحدة.'
                      : 'أضف المنصة كتطبيق مستقل على شاشة موبايلك للوصول الفوري بضغطة واحدة.'}
              </p>
            </div>
          </div>

          <PWAInstallButton
            alwaysShowWhenNotInstalled
            label={hasNativePrompt ? 'تثبيت تلقائي الآن' : undefined}
            className="shimmer-btn w-full sm:w-auto h-11 px-5 rounded-xl bg-gradient-to-l from-[#FACC15] to-[#EAB308] text-[#07070D] border-transparent hover:brightness-105 [&>svg]:text-[#07070D]"
          />
        </section>
      ) : justInstalled ? (
        <section
          role="status"
          aria-live="polite"
          className="max-w-2xl mx-auto w-full rounded-2xl border border-emerald-400/45 bg-emerald-500/15 px-4 py-3.5 flex items-center justify-between gap-3 shadow-lg"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
            <div className="min-w-0">
              <p className="font-display font-bold text-xs sm:text-sm text-emerald-100">
                تم تثبيت تطبيق FOR YOU STORE على جوالك بنجاح!
              </p>
              <p className="text-[11px] text-emerald-200/85">
                يمكنك الآن فتح المتجر مباشرة من أيقونته على شاشتك الرئيسية، وتم إخفاء زر التنزيل.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissInstalledConfirmation}
            aria-label="إغلاق رسالة تأكيد التثبيت"
            className="p-1.5 rounded-lg hover:bg-white/10 text-emerald-200 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </section>
      ) : null}

      {/* 4. Dynamic Custom Homepage Sections Managed from Admin */}
      {customSections.length > 0 && (
        <section
          aria-label="أقسام إضافية"
          className="max-w-2xl mx-auto w-full space-y-2.5"
        >
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#FACC15]" />
              <span>أقسام وعروض خاصة</span>
            </h2>
          </div>

          <div className="white-sheen-grid grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {customSections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => onOpenSection(sec.id)}
                className="white-sheen-card group relative flex flex-col rounded-2xl overflow-hidden border border-purple-400/25 hover:border-[#FACC15]/75 bg-[#120F22] shadow-lg transition-all duration-200 hover:-translate-y-0.5 cursor-pointer text-right"
              >
                <div className="relative w-full aspect-square overflow-hidden bg-[#0D0B18]">
                  <img
                    src={sec.imageUrl}
                    alt={sec.titleAr}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#07070D]/95 via-[#07070D]/25 to-transparent"
                  />
                  {sec.frameImageUrl && (
                    <img
                      src={sec.frameImageUrl}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="pointer-events-none absolute inset-0 z-10 w-full h-full object-cover opacity-90 mix-blend-screen"
                    />
                  )}
                  {sec.items.length > 0 && (
                    <span className="absolute top-2 left-2 z-20 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-black/65 border border-white/15 text-[#FACC15]">
                      {sec.items.length} عنصر
                    </span>
                  )}
                  <div className="absolute bottom-2 right-2 left-2 z-20 space-y-0.5">
                    <h3 className="font-display text-xs sm:text-sm font-extrabold text-white truncate">
                      {sec.titleAr}
                    </h3>
                    {sec.subtitleAr && (
                      <p className="text-[10px] text-slate-300 truncate">
                        {sec.subtitleAr}
                      </p>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 4.2 VIP High-Spender Customers Honor Roll (Circular Imperial Frames) */}
      {vipCustomers.length > 0 && (
        <section
          aria-label="كبار عملاء الشرف VIP"
          className="max-w-2xl mx-auto w-full space-y-3"
        >
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
              <Crown className="w-4 h-4 sm:w-5 sm:h-5 text-[#FACC15]" />
              <span>لوحة الشرف — كبار عملاء VIP</span>
            </h2>
            <span className="text-[10px] sm:text-xs font-bold px-2.5 py-0.5 rounded-lg bg-[#FACC15]/15 border border-[#FACC15]/35 text-[#FACC15]">
              أبطال الشحن
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {vipCustomers.map((vip) => {
              const frameKey = (
                Object.prototype.hasOwnProperty.call(
                  IMPERIAL_FRAME_STYLES,
                  vip.frameStyle
                )
                  ? vip.frameStyle
                  : 'imperial_gold'
              ) as ImperialFrameStyle;
              const frameMeta = IMPERIAL_FRAME_STYLES[frameKey];

              return (
                <div
                  key={vip.id}
                  className="shimmer-surface relative rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#1A1333]/95 via-[#110D20]/95 to-[#090812]/95 border border-[#FACC15]/30 pt-6 pb-4 px-3 text-center flex flex-col items-center gap-2.5 shadow-[0_18px_38px_-18px_rgba(250,204,21,0.35)]"
                >
                  <ImperialCircularAvatar
                    imageUrl={vip.avatarUrl}
                    name={vip.title}
                    frameStyle={frameKey}
                    size="md"
                  />

                  <span
                    className={`mt-1 px-2.5 py-0.5 rounded-lg border text-[10px] sm:text-[11px] font-extrabold ${frameMeta.badgeClasses}`}
                  >
                    {vip.badgeText || 'VIP الإمبراطور'}
                  </span>

                  <div className="space-y-0.5 w-full min-w-0">
                    <h3 className="font-display font-extrabold text-xs sm:text-sm text-white truncate">
                      {vip.title}
                    </h3>
                    {vip.subtitle && (
                      <p className="text-[10px] sm:text-[11px] text-slate-300 line-clamp-2 leading-relaxed">
                        {vip.subtitle}
                      </p>
                    )}
                    {vip.locationText && (
                      <p className="text-[10px] text-slate-400 inline-flex items-center justify-center gap-1 pt-0.5">
                        <MapPin className="w-3 h-3 text-[#FACC15] shrink-0" />
                        <span className="truncate">{vip.locationText}</span>
                      </p>
                    )}
                  </div>

                  {vip.showAmount && vip.totalSpentCents > 0 && (
                    <div className="mt-auto pt-1.5 border-t border-white/10 w-full">
                      <p
                        dir="ltr"
                        className="font-mono-tabular text-[11px] sm:text-xs font-extrabold text-emerald-300"
                      >
                        {formatPriceUsd(vip.totalSpentCents)}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4.3 Featured Authorized Agencies Showcase */}
      {featuredAgencies.length > 0 && (
        <section
          aria-label="الوكالات البارزة والمعتمدة"
          className="max-w-2xl mx-auto w-full space-y-3"
        >
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#C4B5FD]" />
              <span>الوكالات البارزة والمعتمدة</span>
            </h2>
            <span className="text-[10px] sm:text-xs font-bold px-2.5 py-0.5 rounded-lg bg-purple-500/20 border border-purple-400/35 text-purple-200">
              شركاء النخبة
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {featuredAgencies.map((agency) => {
              const frameKey = (
                Object.prototype.hasOwnProperty.call(
                  IMPERIAL_FRAME_STYLES,
                  agency.frameStyle
                )
                  ? agency.frameStyle
                  : 'royal_amethyst'
              ) as ImperialFrameStyle;
              const frameMeta = IMPERIAL_FRAME_STYLES[frameKey];

              return (
                <div
                  key={agency.id}
                  className="shimmer-surface rounded-2xl sm:rounded-3xl bg-gradient-to-l from-[#1C123B]/95 via-[#131026]/95 to-[#0A0914]/95 border border-purple-400/35 p-4 pt-5 flex items-center gap-4 shadow-[0_16px_36px_-18px_rgba(139,92,246,0.45)]"
                >
                  <ImperialCircularAvatar
                    imageUrl={agency.avatarUrl}
                    name={agency.title}
                    frameStyle={frameKey}
                    size="md"
                  />

                  <div className="min-w-0 flex-1 space-y-1.5 text-right">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-extrabold ${frameMeta.badgeClasses}`}
                      >
                        {agency.badgeText || 'وكالة معتمدة'}
                      </span>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    </div>

                    <h3 className="font-display font-extrabold text-sm sm:text-base text-white truncate">
                      {agency.title}
                    </h3>

                    {agency.subtitle && (
                      <p className="text-[11px] sm:text-xs text-slate-300 line-clamp-2 leading-relaxed">
                        {agency.subtitle}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 pt-0.5">
                      {agency.locationText && (
                        <span className="inline-flex items-center gap-1 text-purple-200 bg-white/5 px-2 py-0.5 rounded-md border border-white/10">
                          <MapPin className="w-3 h-3 text-[#FACC15] shrink-0" />
                          <span className="truncate">{agency.locationText}</span>
                        </span>
                      )}
                      {agency.showAmount && agency.totalSpentCents > 0 && (
                        <span
                          dir="ltr"
                          className="font-mono-tabular font-bold text-[#FACC15]"
                        >
                          {formatPriceUsd(agency.totalSpentCents)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. Admin-Controllable WhatsApp Direct Contact & Channel Hub */}
      {hasWhatsappContent && (
        <section
          aria-label="تواصل واتساب وقناة المتجر"
          className="max-w-2xl mx-auto w-full rounded-2xl border border-emerald-500/30 bg-gradient-to-l from-[#0B1F18]/90 via-[#0E1722]/95 to-[#120F22]/95 p-4 sm:p-5 space-y-3 shadow-[0_14px_34px_-16px_rgba(16,185,129,0.35)]"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
                <MessageCircle className="w-4.5 h-4.5 text-emerald-300" />
              </div>
              <div>
                <h2 className="font-display text-sm sm:text-base font-extrabold text-white">
                  تواصل مباشر عبر واتساب
                </h2>
                <p className="text-[11px] text-slate-300">
                  فريق خدمة العملاء جاهز للرد وتأكيد الطلبات الفورية
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {waNum1 && (
              <a
                href={buildWaLink(waNum1)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[140px] h-10 px-3.5 rounded-xl bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/45 text-emerald-100 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4 h-4 text-emerald-300 shrink-0" />
                <span dir="ltr" className="font-mono-tabular">
                  {waNum1}
                </span>
                <ExternalLink className="w-3.5 h-3.5 opacity-75 shrink-0" />
              </a>
            )}
            {waNum2 && (
              <a
                href={buildWaLink(waNum2)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[140px] h-10 px-3.5 rounded-xl bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/45 text-emerald-100 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4 h-4 text-emerald-300 shrink-0" />
                <span dir="ltr" className="font-mono-tabular">
                  {waNum2}
                </span>
                <ExternalLink className="w-3.5 h-3.5 opacity-75 shrink-0" />
              </a>
            )}
            {waChannel && (
              <a
                href={waChannel}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-10 px-4 rounded-xl bg-gradient-to-l from-emerald-600/35 to-[#7C3AED]/30 hover:from-emerald-600/45 hover:to-[#7C3AED]/45 border border-emerald-400/45 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition"
              >
                <Radio className="w-4 h-4 text-[#FACC15] shrink-0" />
                <span>
                  {settings?.whatsappChannelLabel ||
                    'انضم لقناة الواتساب لمتابعة كل جديد'}
                </span>
                <ExternalLink className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
              </a>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
