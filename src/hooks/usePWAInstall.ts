import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

const BANNER_DISMISSED_KEY = 'fy_pwa_banner_dismissed_v2';
const LEGACY_INSTALLED_KEY = 'fy_pwa_installed_v1';

let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedJustInstalled = false;
let sharedRelatedInstalled = false;
let listenersBound = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((fn) => fn());
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

function readBannerDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    // Clear legacy key that permanently hid the button even outside standalone mode
    if (window.localStorage.getItem(LEGACY_INSTALLED_KEY) === '1') {
      window.localStorage.removeItem(LEGACY_INSTALLED_KEY);
    }
    return window.localStorage.getItem(BANNER_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function writeBannerDismissed(val: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (val) {
      window.localStorage.setItem(BANNER_DISMISSED_KEY, '1');
    } else {
      window.localStorage.removeItem(BANNER_DISMISSED_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function detectIsIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function detectIsAndroid(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent);
}

function detectIsInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Telegram|BytedanceWebview|musical_ly|TikTok|Snapchat|Line\/|MicroMessenger|Twitter|; wv\)/i.test(
    ua
  );
}

export function bindPWAInstallListeners() {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;

  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    sharedDeferredPrompt = event as BeforeInstallPromptEvent;
    sharedJustInstalled = false;
    sharedRelatedInstalled = false;
    writeBannerDismissed(false);
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    sharedDeferredPrompt = null;
    sharedJustInstalled = true;
    sharedRelatedInstalled = true;
    writeBannerDismissed(true);
    notifySubscribers();
  });

  const navWithApps = navigator as Navigator & {
    getInstalledRelatedApps?: () => Promise<Array<{ platform?: string }>>;
  };
  if (typeof navWithApps.getInstalledRelatedApps === 'function') {
    void navWithApps
      .getInstalledRelatedApps()
      .then((apps) => {
        if (Array.isArray(apps) && apps.length > 0) {
          sharedRelatedInstalled = true;
          notifySubscribers();
        }
      })
      .catch(() => {
        // Ignore unsupported environments
      });
  }
}

// Bind immediately on module import so early beforeinstallprompt events are never missed
bindPWAInstallListeners();

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [isIOS] = useState(detectIsIOS);
  const [isAndroid] = useState(detectIsAndroid);
  const [isInAppBrowser] = useState(detectIsInAppBrowser);

  useEffect(() => {
    bindPWAInstallListeners();
    const forceUpdate = () => setTick((t) => t + 1);
    subscribers.add(forceUpdate);
    return () => {
      subscribers.delete(forceUpdate);
    };
  }, []);

  const isStandalone = isStandaloneMode();
  const isInstalled = isStandalone || sharedRelatedInstalled || sharedJustInstalled;
  const isBannerDismissed = !sharedDeferredPrompt && readBannerDismissed();

  const promptInstall = useCallback(async () => {
    if (!sharedDeferredPrompt) return false;
    try {
      await sharedDeferredPrompt.prompt();
      const { outcome } = await sharedDeferredPrompt.userChoice;
      sharedDeferredPrompt = null;
      if (outcome === 'accepted') {
        sharedJustInstalled = true;
        sharedRelatedInstalled = true;
        writeBannerDismissed(true);
      }
      notifySubscribers();
      return outcome === 'accepted';
    } catch {
      return false;
    }
  }, []);

  const markManualInstalled = useCallback(() => {
    sharedDeferredPrompt = null;
    writeBannerDismissed(true);
    notifySubscribers();
  }, []);

  const dismissInstalledConfirmation = useCallback(() => {
    sharedJustInstalled = false;
    notifySubscribers();
  }, []);

  return {
    canInstall: !isInstalled && (Boolean(sharedDeferredPrompt) || isIOS),
    hasNativePrompt: Boolean(sharedDeferredPrompt),
    isIOS,
    isAndroid,
    isInAppBrowser,
    isStandalone,
    isInstalled,
    isBannerDismissed,
    justInstalled: sharedJustInstalled && !isStandalone,
    promptInstall,
    markManualInstalled,
    dismissInstalledConfirmation,
  };
}
