import { Crown, Gem, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isStandaloneMode } from '../hooks/usePWAInstall';
import { BrandLogo } from './BrandLogo';

const STOREFRONT_CACHE_KEY = 'fy_storefront_cache_v1';

export function AppSplashScreen() {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      // Installed PWA (Android/iOS) already displays its own OS launch splash screen
      if (isStandaloneMode()) return false;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) return false;
      // Returning visitors with cached storefront open instantly without extra splash
      if (window.localStorage.getItem(STOREFRONT_CACHE_KEY)) return false;
      const seen = sessionStorage.getItem('fyp_splash_seen');
      return !seen;
    } catch {
      return false;
    }
  });
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem('fyp_splash_seen', '1');
    } catch {
      // ignore storage failure
    }
    const fadeTimer = window.setTimeout(() => setFadingOut(true), 450);
    const removeTimer = window.setTimeout(() => setVisible(false), 750);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(removeTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      onClick={() => {
        setFadingOut(true);
        window.setTimeout(() => setVisible(false), 220);
      }}
      className={`fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#07070D] transition-opacity duration-300 cursor-pointer select-none ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Ambient Royal Aura */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] h-[380px] rounded-full bg-[#8B5CF6]/20 blur-[110px]" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[240px] h-[240px] rounded-full bg-[#FACC15]/14 blur-[80px]" />
      </div>

      <div className="relative flex flex-col items-center text-center px-6 modal-pop">
        <div className="relative">
          <div className="absolute -inset-3 rounded-3xl bg-gradient-to-tr from-[#FACC15]/30 via-[#8B5CF6]/30 to-[#22D3EE]/30 blur-xl animate-pulse" />
          <BrandLogo sizeClass="w-32 h-32 sm:w-40 sm:h-40" />
        </div>

        <div className="mt-5 flex items-center gap-2 text-[#FACC15] text-xs font-bold tracking-widest uppercase">
          <Crown className="w-4 h-4" />
          <span>VIP TOP-UP EXPERIENCE</span>
          <Gem className="w-4 h-4 text-[#22D3EE]" />
        </div>

        <h1 className="mt-2 font-heading text-2xl sm:text-3xl font-extrabold text-white tracking-wide">
          FOR YOU <span className="text-[#FACC15]">STORE</span>
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-[#A7A3B8] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#C4B5FD]" />
          <span>شحن فوري وآمن للكوينز والجواهر</span>
        </p>

        <div className="mt-6 w-36 h-1 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full bg-gradient-to-l from-[#FACC15] via-[#8B5CF6] to-[#22D3EE] animate-[pulse_0.7s_ease-in-out_infinite] w-full origin-right" />
        </div>
      </div>
    </div>
  );
}
