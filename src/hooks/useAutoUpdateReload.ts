import { useEffect } from 'react';

declare const __APP_BUILD_ID__: string;

const RELOAD_GUARD_KEY = 'hw_auto_reloaded_build_id';
const POLL_INTERVAL_MS = 30_000;

export function getCurrentBuildId(): string {
  try {
    return typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
  } catch {
    return 'dev';
  }
}

async function clearBrowserCachesOnly(): Promise<void> {
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // ignore cache clear failures
  }
}

/**
 * 배포 후 새로운 빌드(version.json)가 감지되면 로그인 세션(localStorage/sessionStorage)은 유지한 채
 * 브라우저 캐시만 정리하고 자동으로 새로고침한다.
 */
export function useAutoUpdateReload() {
  useEffect(() => {
    const currentBuildId = getCurrentBuildId();
    if (!currentBuildId || currentBuildId === 'dev') return;

    let checking = false;
    let reloading = false;

    const triggerReload = async (targetBuildId: string) => {
      if (reloading) return;
      try {
        if (sessionStorage.getItem(RELOAD_GUARD_KEY) === targetBuildId) return;
        sessionStorage.setItem(RELOAD_GUARD_KEY, targetBuildId);
      } catch {
        // ignore storage errors
      }
      reloading = true;
      await clearBrowserCachesOnly();
      window.location.reload();
    };

    const checkForUpdate = async () => {
      if (checking || reloading) return;
      checking = true;
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, {
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
        });
        if (!res.ok) return;
        const data = await res.json();
        const remoteBuildId = typeof data?.buildId === 'string' ? data.buildId.trim() : '';
        if (remoteBuildId && remoteBuildId !== currentBuildId) {
          await triggerReload(remoteBuildId);
        }
      } catch {
        // ignore transient network errors
      } finally {
        checking = false;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate();
      }
    };

    const handleFocus = () => {
      void checkForUpdate();
    };

    const handleOnline = () => {
      void checkForUpdate();
    };

    const handlePreloadError = () => {
      void triggerReload(`preload-${Date.now()}`);
    };

    void checkForUpdate();
    const timer = window.setInterval(() => {
      void checkForUpdate();
    }, POLL_INTERVAL_MS);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('vite:preloadError', handlePreloadError);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('vite:preloadError', handlePreloadError);
    };
  }, []);
}
