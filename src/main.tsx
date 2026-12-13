import './hooks/usePWAInstall';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  let hasReloaded = false;

  const reloadOnce = () => {
    if (hasReloaded) return;
    hasReloaded = true;
    window.location.reload();
  };

  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) {
        reloadOnce();
      }
    });
  }

  let checkingVersion = false;
  const checkLiveVersionAndUpdate = async () => {
    if (checkingVersion || !import.meta.env.PROD) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    checkingVersion = true;
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          void reg.update().catch(() => {});
        }
      }

      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;

      const data = (await res.json().catch(() => null)) as {
        version?: string;
      } | null;

      if (
        data &&
        typeof data.version === 'string' &&
        data.version.length > 0 &&
        data.version !== __APP_BUILD_VERSION__
      ) {
        const guardKey = 'fy_auto_updated_to';
        try {
          if (window.sessionStorage.getItem(guardKey) === data.version) {
            return;
          }
          window.sessionStorage.setItem(guardKey, data.version);
        } catch {
          // Proceed even if sessionStorage is restricted
        }

        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
        }
        if ('caches' in window) {
          const keys = await window.caches.keys();
          await Promise.all(keys.map((k) => window.caches.delete(k).catch(() => false)));
        }

        reloadOnce();
      }
    } catch {
      // Ignore transient network errors when checking for updates
    } finally {
      checkingVersion = false;
    }
  };

  void checkLiveVersionAndUpdate();

  window.addEventListener('load', () => {
    void checkLiveVersionAndUpdate();
  });
  window.addEventListener('focus', () => {
    void checkLiveVersionAndUpdate();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkLiveVersionAndUpdate();
    }
  });
  window.setInterval(() => {
    void checkLiveVersionAndUpdate();
  }, 180_000);
}

createRoot(document.getElementById('root')!).render(<App />);
