import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const INSTALLED_STORAGE_KEY = 'fy_pwa_installed_v1';

let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedJustInstalled = false;
let listenersBound = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((fn) => fn());
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

function readPersistedInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  if (isStandaloneMode()) return true;
  try {
    return window.localStorage.getItem(INSTALLED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writePersistedInstalled(val: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (val) {
      window.localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(INSTALLED_STORAGE_KEY);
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

function bindGlobalListeners() {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;

  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    sharedDeferredPrompt = event as BeforeInstallPromptEvent;
    // Browser confirms app is currently installable (not installed)
    sharedJustInstalled = false;
    writePersistedInstalled(false);
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    sharedDeferredPrompt = null;
    sharedJustInstalled = true;
    writePersistedInstalled(true);
    notifySubscribers();
  });
}

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [isIOS] = useState(detectIsIOS);

  useEffect(() => {
    bindGlobalListeners();
    const forceUpdate = () => setTick((t) => t + 1);
    subscribers.add(forceUpdate);
    return () => {
      subscribers.delete(forceUpdate);
    };
  }, []);

  const isStandalone = isStandaloneMode();
  const isInstalled = isStandalone || readPersistedInstalled();

  const promptInstall = useCallback(async () => {
    if (!sharedDeferredPrompt) return false;
    try {
      await sharedDeferredPrompt.prompt();
      const { outcome } = await sharedDeferredPrompt.userChoice;
      sharedDeferredPrompt = null;
      if (outcome === 'accepted') {
        sharedJustInstalled = true;
        writePersistedInstalled(true);
      }
      notifySubscribers();
      return outcome === 'accepted';
    } catch {
      return false;
    }
  }, []);

  const markManualInstalled = useCallback(() => {
    sharedDeferredPrompt = null;
    sharedJustInstalled = true;
    writePersistedInstalled(true);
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
    isStandalone,
    isInstalled,
    justInstalled: sharedJustInstalled && !isStandalone,
    promptInstall,
    markManualInstalled,
    dismissInstalledConfirmation,
  };
}
