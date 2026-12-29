import { Fragment, useState, useEffect, useCallback, useRef } from 'react';
import { useConvex, useQuery, useAction } from 'convex/react';
import { getFunctionName } from 'convex/server';
import { api } from '../convex/_generated/api';
import './styles/admin-theme.css';
import AdminLogin from './components/AdminLogin';
import AdminLayout from './components/AdminLayout';
import AdminDashboard from './pages/AdminDashboard';
import CustomerManagement from './pages/CustomerManagement';
import LgCustomerManagement from './pages/LgCustomerManagement';
import LgDiscountCustomerManagement from './pages/LgDiscountCustomerManagement';
import LgCompareManagement from './pages/LgCompareManagement';
import ProductManagement from './pages/ProductManagement';
import ChannelManagement from './pages/ChannelManagement';
import Statistics from './pages/Statistics';
import Settings from './pages/Settings';
import LandingManagement from './pages/LandingManagement';
import ConsentManagement from './pages/ConsentManagement';
import LgProductManagement from './pages/LgProductManagement';
import LgOfficialProductManagement from './pages/LgOfficialProductManagement';
import DiscountCodeManagement from './pages/DiscountCodeManagement';
import GiftManagement from './pages/GiftManagement';
import SettlementManagement from './pages/SettlementManagement';
import SEO from './components/SEO';
import { useAutoUpdateReload } from './hooks/useAutoUpdateReload';

const ACTIVE_MENU_KEY = 'admin_active_menu';
const SESSION_VERIFY_HTTP_TIMEOUT_MS = 5000;
const SESSION_VERIFY_WS_TIMEOUT_MS = 3500;
const SESSION_SLOW_HINT_MS = 3000;
const BSON_AUTO_SYNC_MENUS = new Set(['dashboard', 'customers', 'statistics']);
const BSON_AUTO_SYNC_COOLDOWN_MS = 3000;

async function queryViaHttp<T>(
  convexUrl: string,
  path: string,
  args: Record<string, unknown>,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(`${convexUrl.replace(/\/$/, '')}/api/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, args, format: 'json' }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const payload = await res.json();
    if (payload?.status === 'success') {
      return payload.value as T;
    }
    throw new Error(payload?.errorMessage || '세션 검증 응답이 올바르지 않습니다.');
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function queryWatchWithTimeout<T>(
  convex: ReturnType<typeof useConvex>,
  queryRef: any,
  args: Record<string, unknown>,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<T> {
  const watch = convex.watchQuery(queryRef, args);
  const existingResult = watch.localQueryResult();
  if (existingResult !== undefined) {
    return existingResult as T;
  }

  return await new Promise<T>((resolve, reject) => {
    let settled = false;
    let unsubscribe = () => {};

    const cleanup = () => {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      unsubscribe();
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('세션 확인 요청 시간이 초과되었습니다.'));
    }, timeoutMs);

    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });

    unsubscribe = watch.onUpdate(() => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        resolve(watch.localQueryResult() as T);
      } catch (err) {
        reject(err);
      }
    });
  });
}

async function verifySessionQuery<T>(
  convex: ReturnType<typeof useConvex>,
  queryRef: any,
  args: Record<string, unknown>,
  signal?: AbortSignal
): Promise<T> {
  const path = getFunctionName(queryRef);
  try {
    return await queryViaHttp<T>(convex.url, path, args, SESSION_VERIFY_HTTP_TIMEOUT_MS, signal);
  } catch (httpErr) {
    if (signal?.aborted) throw httpErr;
    return await queryWatchWithTimeout<T>(convex, queryRef, args, SESSION_VERIFY_WS_TIMEOUT_MS, signal);
  }
}

function readSavedActiveMenu(fallback: string): string {
  try {
    const saved = sessionStorage.getItem(ACTIVE_MENU_KEY);
    return saved && saved.trim() ? saved : fallback;
  } catch {
    return fallback;
  }
}

function readStoredMasterAdminToken(): string | null {
  try {
    const saved = localStorage.getItem('admin_user');
    if (!saved || saved === 'undefined' || saved === 'null') return null;
    const parsed = JSON.parse(saved);
    if (parsed?.type === 'admin' && typeof parsed?.adminToken === 'string' && parsed.adminToken.trim()) {
      return parsed.adminToken;
    }
    return null;
  } catch {
    return null;
  }
}

function stripProxyParamsFromUrl() {
  const url = new URL(window.location.href);
  if (url.searchParams.has('proxy') || url.searchParams.has('name')) {
    url.searchParams.delete('proxy');
    url.searchParams.delete('name');
    const nextSearch = url.searchParams.toString();
    window.history.replaceState({}, '', `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`);
  }
}

export default function AdminApp() {
  useAutoUpdateReload();
  const convex = useConvex();
  const [activeMenu, setActiveMenuState] = useState<string>(() => readSavedActiveMenu('dashboard'));
  const setActiveMenu = useCallback((menu: string) => {
    setActiveMenuState(menu);
    try {
      sessionStorage.setItem(ACTIVE_MENU_KEY, menu);
    } catch {
      // ignore storage errors
    }
  }, []);
  const [user, setUser] = useState<any>(null);
  const [proxyMasterToken, setProxyMasterToken] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string>('');
  const [isInitialized, setIsInitialized] = useState(false);
  const [sessionCheckDelayed, setSessionCheckDelayed] = useState(false);
  const [isBsonAutoSyncing, setIsBsonAutoSyncing] = useState(false);
  const syncBsonStatuses = useAction(api.bson.syncStatuses);
  const bsonSyncInFlightRef = useRef(false);
  const lastBsonSyncAtRef = useRef(0);
  const lastBsonSyncedTokenRef = useRef<string | null>(null);
  const prevMenuRef = useRef<string | null>(null);

  const triggerBsonAutoSync = useCallback(
    async (adminToken: string) => {
      if (!adminToken || bsonSyncInFlightRef.current) return;
      const now = Date.now();
      if (now - lastBsonSyncAtRef.current < BSON_AUTO_SYNC_COOLDOWN_MS) return;

      bsonSyncInFlightRef.current = true;
      lastBsonSyncAtRef.current = now;
      setIsBsonAutoSyncing(true);
      try {
        const res = await syncBsonStatuses({ adminToken });
        if (!res?.ok && res?.error) {
          console.warn('[BS-ON Auto Sync]', res.error);
        }
      } catch (err) {
        console.warn('[BS-ON Auto Sync Error]', err);
      } finally {
        bsonSyncInFlightRef.current = false;
        setIsBsonAutoSyncing(false);
      }
    },
    [syncBsonStatuses]
  );

  // 사이트 최초 로그인/세션 복원 및 관련 메뉴 진입 시 BS전산 자동 새로고침 (5분 주기 크론과 병행)
  useEffect(() => {
    if (!isInitialized || !user || user.type !== 'admin' || !user.adminToken) {
      lastBsonSyncedTokenRef.current = null;
      prevMenuRef.current = null;
      lastBsonSyncAtRef.current = 0;
      return;
    }

    const tokenChanged = lastBsonSyncedTokenRef.current !== user.adminToken;
    const menuChanged = prevMenuRef.current !== null && prevMenuRef.current !== activeMenu;
    lastBsonSyncedTokenRef.current = user.adminToken;
    prevMenuRef.current = activeMenu;

    if (tokenChanged || (menuChanged && BSON_AUTO_SYNC_MENUS.has(activeMenu))) {
      void triggerBsonAutoSync(user.adminToken);
    }
  }, [isInitialized, user, activeMenu, triggerBsonAutoSync]);

  const handleResetSession = useCallback(() => {
    localStorage.removeItem('admin_user');
    sessionStorage.removeItem('admin_proxy_user');
    stripProxyParamsFromUrl();
    setProxyMasterToken(null);
    setAuthError('세션을 초기화했습니다. 다시 로그인해 주세요.');
    setUser(null);
    setSessionCheckDelayed(false);
    setIsInitialized(true);
  }, []);

  const handleLogout = useCallback(async () => {
    const tokenToRevoke = user?.type === 'admin' ? user?.adminToken : null;
    localStorage.removeItem('admin_user');
    sessionStorage.removeItem('admin_proxy_user');
    sessionStorage.removeItem(ACTIVE_MENU_KEY);
    setProxyMasterToken(null);
    setAuthError('');
    setUser(null);
    if (tokenToRevoke) {
      try {
        await convex.mutation(api.adminAuth.revokeMasterAdminSession, {
          adminToken: tokenToRevoke,
        });
      } catch (e) {
        console.error('Failed to revoke master admin session:', e);
      }
    }
  }, [convex, user]);

  useEffect(() => {
    let cancelled = false;
    const abortController = new AbortController();
    const slowTimer = window.setTimeout(() => {
      if (!cancelled) {
        setSessionCheckDelayed(true);
      }
    }, SESSION_SLOW_HINT_MS);

    const initSession = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const proxySubdomain = params.get('proxy');

        // 1. Check for URL Proxy params (strictly requires verified Master Admin token)
        if (proxySubdomain) {
          const masterToken = readStoredMasterAdminToken();
          if (!masterToken) {
            sessionStorage.removeItem('admin_proxy_user');
            stripProxyParamsFromUrl();
            if (!cancelled) {
              setAuthError('총괄관리자 인증 세션이 필요한 링크입니다. 먼저 총괄관리자로 로그인해 주세요.');
              setUser(null);
              setIsInitialized(true);
            }
            return;
          }

          const proxyCheck = await verifySessionQuery<{
            valid: boolean;
            subdomain?: string;
            channelName?: string;
          }>(
            convex,
            api.adminAuth.verifyProxyAccess,
            {
              adminToken: masterToken,
              subdomain: proxySubdomain,
            },
            abortController.signal
          );
          if (cancelled) return;

          if (!proxyCheck?.valid) {
            const sessionCheck = await verifySessionQuery<{ valid: boolean }>(
              convex,
              api.adminAuth.verifyMasterAdminSession,
              {
                adminToken: masterToken,
              },
              abortController.signal
            );
            if (cancelled) return;

            sessionStorage.removeItem('admin_proxy_user');
            stripProxyParamsFromUrl();
            if (!sessionCheck?.valid) {
              localStorage.removeItem('admin_user');
              setAuthError('총괄관리자 세션이 만료되었거나 유효하지 않습니다. 다시 로그인해 주세요.');
            } else {
              setAuthError('유효하지 않은 파트너 채널 링크입니다.');
            }
            setUser(null);
            setIsInitialized(true);
            return;
          }

          const sessionUser = {
            type: 'channel',
            accountId: 'proxy',
            channelName: proxyCheck.channelName,
            subdomain: proxyCheck.subdomain,
            isProxy: true,
          };
          sessionStorage.setItem('admin_proxy_user', JSON.stringify(sessionUser));
          setProxyMasterToken(masterToken);
          setUser(sessionUser);
          setActiveMenu(readSavedActiveMenu('dashboard'));
          setIsInitialized(true);
          return;
        }

        // 2. Check for existing Proxy Session (re-verify Master Admin token on server)
        const savedProxy = sessionStorage.getItem('admin_proxy_user');
        if (savedProxy && savedProxy !== 'null') {
          const parsedProxy = JSON.parse(savedProxy);
          const masterToken = readStoredMasterAdminToken();

          if (!masterToken || !parsedProxy?.subdomain) {
            sessionStorage.removeItem('admin_proxy_user');
            if (!cancelled) {
              setUser(null);
              setIsInitialized(true);
            }
            return;
          }

          const proxyCheck = await verifySessionQuery<{
            valid: boolean;
            subdomain?: string;
            channelName?: string;
          }>(
            convex,
            api.adminAuth.verifyProxyAccess,
            {
              adminToken: masterToken,
              subdomain: parsedProxy.subdomain,
            },
            abortController.signal
          );
          if (cancelled) return;

          if (!proxyCheck?.valid) {
            const sessionCheck = await verifySessionQuery<{ valid: boolean }>(
              convex,
              api.adminAuth.verifyMasterAdminSession,
              {
                adminToken: masterToken,
              },
              abortController.signal
            );
            if (cancelled) return;

            sessionStorage.removeItem('admin_proxy_user');
            if (!sessionCheck?.valid) {
              localStorage.removeItem('admin_user');
              setAuthError('총괄관리자 세션이 만료되어 파트너 접속이 종료되었습니다.');
            }
            setUser(null);
            setIsInitialized(true);
            return;
          }

          const verifiedProxyUser = {
            type: 'channel',
            accountId: 'proxy',
            channelName: proxyCheck.channelName,
            subdomain: proxyCheck.subdomain,
            isProxy: true,
          };
          sessionStorage.setItem('admin_proxy_user', JSON.stringify(verifiedProxyUser));
          setProxyMasterToken(masterToken);
          setUser(verifiedProxyUser);
          setActiveMenu(readSavedActiveMenu('dashboard'));
          setIsInitialized(true);
          return;
        }

        // 3. Check for Master Admin / Staff Session
        const saved = localStorage.getItem('admin_user');
        if (saved && saved !== 'undefined' && saved !== 'null') {
          const parsedUser = JSON.parse(saved);
          if (parsedUser?.type === 'admin') {
            if (typeof parsedUser?.adminToken !== 'string' || !parsedUser.adminToken.trim()) {
              localStorage.removeItem('admin_user');
            } else {
              const verification = await verifySessionQuery<{ valid: boolean }>(
                convex,
                api.adminAuth.verifyMasterAdminSession,
                {
                  adminToken: parsedUser.adminToken,
                },
                abortController.signal
              );
              if (cancelled) return;

              if (verification?.valid) {
                setUser(parsedUser);
                setActiveMenu(readSavedActiveMenu('dashboard'));
              } else {
                localStorage.removeItem('admin_user');
                setAuthError('총괄관리자 세션이 만료되었거나 해제되었습니다. 다시 로그인해 주세요.');
              }
            }
          } else {
            setUser(parsedUser);
            const fallbackMenu = parsedUser?.type === 'head_office' ? 'customers' : 'dashboard';
            setActiveMenu(readSavedActiveMenu(fallbackMenu));
          }
        }
        if (!cancelled) {
          setIsInitialized(true);
        }
      } catch (e) {
        if (cancelled) return;
        console.error('Admin session initialization error:', e);
        sessionStorage.removeItem('admin_proxy_user');
        setAuthError('세션 확인 중 오류가 발생했습니다. 다시 로그인해 주세요.');
        setUser(null);
        setIsInitialized(true);
      } finally {
        window.clearTimeout(slowTimer);
      }
    };

    initSession();
    return () => {
      cancelled = true;
      abortController.abort();
      window.clearTimeout(slowTimer);
    };
  }, [convex]);

  const liveAdminSession = useQuery(
    api.adminAuth.verifyMasterAdminSession,
    isInitialized && user?.type === 'admin' && user?.adminToken
      ? { adminToken: user.adminToken }
      : 'skip'
  );

  const liveProxySession = useQuery(
    api.adminAuth.verifyProxyAccess,
    isInitialized && user?.isProxy && proxyMasterToken && user?.subdomain
      ? { adminToken: proxyMasterToken, subdomain: user.subdomain }
      : 'skip'
  );

  useEffect(() => {
    if (liveAdminSession && !liveAdminSession.valid) {
      localStorage.removeItem('admin_user');
      sessionStorage.removeItem('admin_proxy_user');
      setProxyMasterToken(null);
      setAuthError('총괄관리자 세션이 만료되었거나 로그아웃되었습니다. 다시 로그인해 주세요.');
      setUser(null);
    }
  }, [liveAdminSession]);

  useEffect(() => {
    if (liveProxySession && !liveProxySession.valid) {
      sessionStorage.removeItem('admin_proxy_user');
      stripProxyParamsFromUrl();
      setProxyMasterToken(null);
      setAuthError('총괄관리자 인증 세션이 만료되어 파트너 접속이 종료되었습니다.');
      setUser(null);
    }
  }, [liveProxySession]);

  useEffect(() => {
    if (!isInitialized) return;
    if (user && !user.isProxy) {
      localStorage.setItem('admin_user', JSON.stringify(user));
    }
  }, [user, isInitialized]);

  if (!isInitialized) {
    return (
      <>
        <SEO
          title="효원상조 파트너센터 | 가전결합상조 · LG가전구독 통합 관리"
          description="효원상조 공식 파트너 전용 관리자 센터입니다. 실시간 상담 접수, 고객·계약 관리, 채널별 유입 통계 및 전용 랜딩페이지를 한눈에 관리하세요."
          image="https://hyowon-life.com/admin-og.jpg"
          url="https://hyowon-life.com/admin"
        />
        <div className="sono-admin-theme h-screen flex flex-col items-center justify-center bg-[#f5f6f3] px-6 text-center">
        <div className="w-9 h-9 border-[3px] border-[#295e52] border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-[#45554e] text-[13px] font-semibold">워크스페이스 세션을 확인하고 있습니다...</p>
        {sessionCheckDelayed && (
          <div className="mt-5 flex flex-col items-center gap-2.5">
            <p className="text-[#86918a] text-[12px]">
              응답이 지연되고 있습니다. 잠시 기다리거나 세션을 초기화해 주세요.
            </p>
            <button
              type="button"
              onClick={handleResetSession}
              className="px-4 py-2 rounded-[8px] border border-[#dfe5d9] bg-white hover:bg-[#f9faf7] text-[#263d36] text-[12px] font-semibold transition-colors cursor-pointer"
            >
              세션 초기화 후 로그인
            </button>
          </div>
        )}
        </div>
      </>
    );
  }

  if (!user) {
    return (
      <>
        <SEO
          title="효원상조 파트너센터 | 가전결합상조 · LG가전구독 통합 관리"
          description="효원상조 공식 파트너 전용 관리자 센터입니다. 실시간 상담 접수, 고객·계약 관리, 채널별 유입 통계 및 전용 랜딩페이지를 한눈에 관리하세요."
          image="https://hyowon-life.com/admin-og.jpg"
          url="https://hyowon-life.com/admin"
        />
        <AdminLogin
          initialError={authError}
          onLogin={(userData) => {
            setAuthError('');
            setProxyMasterToken(null);
            sessionStorage.removeItem('admin_proxy_user');
            if (!userData?.isProxy) {
              localStorage.setItem('admin_user', JSON.stringify(userData));
            }
            setUser(userData);
            setActiveMenu(userData?.type === 'head_office' ? 'customers' : 'dashboard');
          }}
        />
      </>
    );
  }

  const channelScopeId = user.type === 'channel' ? (user.subdomain || user.accountId) : undefined;

  const renderContent = () => {
    if (!user) return null;

    switch (activeMenu) {
      case 'dashboard':
        if (user.type === 'head_office') {
          return (
            <CustomerManagement
              channelId={undefined}
              userType={user.type}
              adminToken={user.type === 'admin' ? user.adminToken : undefined}
            />
          );
        }
        return (
          <AdminDashboard
            channelId={channelScopeId}
            userType={user.type}
            onNavigate={(menu) => setActiveMenu(menu)}
          />
        );
      case 'customers':
        return (
          <CustomerManagement
            channelId={channelScopeId}
            userType={user.type}
            adminToken={user.type === 'admin' ? user.adminToken : undefined}
            isBsonAutoSyncing={isBsonAutoSyncing}
          />
        );
      case 'lg_customers':
        return <LgCustomerManagement channelId={channelScopeId} userType={user.type} />;
      case 'lg_discount_customers':
        return (
          <Fragment key="lg_discount_customers">
            <LgDiscountCustomerManagement
              channelId={channelScopeId}
              userType={user.type}
            />
          </Fragment>
        );
      case 'lg_only_customers': {
        const isTuAccount = (user.accountId || '').trim().toLowerCase() === 'tu';
        if (user.type !== 'admin' && !isTuAccount) {
          return <CustomerManagement channelId={channelScopeId} userType={user.type} />;
        }
        return (
          <Fragment key="lg_only_customers">
            <LgDiscountCustomerManagement
              channelId={channelScopeId}
              userType={user.type}
              title="고객관리(only구독)"
              sourceFilter="lg_only_subscription"
              badgeLabel="only구독 독립DB"
              subtitle="only구독 전용 신청 고객 및 증빙 파일을 독립 관리합니다. (구독할인 메뉴와 데이터 미연동)"
            />
          </Fragment>
        );
      }
      case 'lg_compare':
        if (user.type !== 'admin') return <CustomerManagement channelId={channelScopeId} userType={user.type} />;
        return (
          <LgCompareManagement
            channelId={channelScopeId}
            userType={user.type}
            adminToken={user.adminToken}
          />
        );
      case 'consent':
        return <ConsentManagement channelId={channelScopeId} />;
      case 'settlements': {
        const isTuAccount = (user.accountId || '').trim().toLowerCase() === 'tu';
        if (user.type !== 'admin' && !isTuAccount) {
          return <CustomerManagement channelId={channelScopeId} userType={user.type} />;
        }
        const settlementAdminToken =
          user.type === 'admin'
            ? user.adminToken
            : isTuAccount
              ? user.sessionToken
              : undefined;
        return (
          <SettlementManagement
            userType={user.type}
            accountId={user.accountId}
            adminToken={settlementAdminToken}
            sessionToken={settlementAdminToken}
            proxySubdomain={user.isProxy ? user.subdomain : undefined}
            channelName={user.channelName}
          />
        );
      }
      case 'products':
        return <ProductManagement key="products" />;
      case 'lg_products':
        return (
          <LgProductManagement
            onOpenLandingSetting={() => {
              setActiveMenu('landings');
            }}
          />
        );
      case 'lg_products_official':
        if (user.type !== 'admin') return <CustomerManagement channelId={channelScopeId} userType={user.type} />;
        return (
          <Fragment key="lg_products_official">
            <LgOfficialProductManagement
              adminToken={user.adminToken}
              userType={user.type}
            />
          </Fragment>
        );
      case 'lg_products_only':
        if (user.type !== 'admin') return <CustomerManagement channelId={channelScopeId} userType={user.type} />;
        return (
          <Fragment key="lg_products_only">
            <LgOfficialProductManagement
              adminToken={user.adminToken}
              userType={user.type}
              title="LG구독 제품관리(only구독)"
              badgeLabel="only구독 독립DB"
              subtitle="기존 ‘LG구독 제품관리(공홈)’ 및 ‘/lgplus’와 완전히 분리된 only구독 전용 독립 카탈로그 · 제휴카드 관리 (데이터 미연동)"
              catalogApi={api.lgOnlyCatalog}
              syncApi={api.lgOnlySync}
              landingPreviewUrl="/lg-only"
              landingPreviewLabel="only구독 랜딩 미리보기"
            />
          </Fragment>
        );
      case 'discount_codes':
        return <DiscountCodeManagement />;
      case 'channels':
        return (
          <ChannelManagement
            currentChannelId={channelScopeId}
            onLoginAsChannel={
              user.type === 'admin' && user.adminToken
                ? (channel) => {
                    const url = `${window.location.origin}/admin?proxy=${encodeURIComponent(channel.subdomain)}&name=${encodeURIComponent(channel.channelName)}`;
                    window.open(url, '_blank');
                  }
                : undefined
            }
          />
        );
      case 'landings':
        return (
          <LandingManagement
            userType={user.type}
            subdomain={user.subdomain}
            sessionToken={user.type === 'admin' ? user.adminToken : (user.isProxy ? proxyMasterToken || undefined : user.sessionToken)}
            isProxy={Boolean(user.isProxy)}
          />
        );
      case 'gifts':
        return <GiftManagement />;
      case 'statistics':
        return <Statistics channelId={channelScopeId} />;
      case 'settings':
        if (user.type === ('head_office' as any)) return <CustomerManagement channelId={undefined} userType={user.type} />;
        return <Settings user={user} />;
      default:
        return (
          <CustomerManagement
            channelId={channelScopeId}
            userType={user.type}
            adminToken={user.type === 'admin' ? user.adminToken : undefined}
          />
        );
    }
  };

  try {
    return (
      <>
        <SEO
          title="효원상조 파트너센터 | 가전결합상조 · LG가전구독 통합 관리"
          description="효원상조 공식 파트너 전용 관리자 센터입니다. 실시간 상담 접수, 고객·계약 관리, 채널별 유입 통계 및 전용 랜딩페이지를 한눈에 관리하세요."
          image="https://hyowon-life.com/admin-og.jpg"
          url="https://hyowon-life.com/admin"
        />
        <AdminLayout
        activeMenu={activeMenu}
        setActiveMenu={setActiveMenu}
        userType={user?.type || 'admin'}
        accountId={user?.accountId}
        userName={user?.channelName || '관리자'}
        isProxyMode={!!user?.isProxy}
        onExitProxy={() => {
          if (user?.isProxy) {
            sessionStorage.removeItem('admin_proxy_user');
            setProxyMasterToken(null);
            window.close();
          } else {
            void handleLogout();
          }
        }}
        onLogout={() => {
          void handleLogout();
        }}
        subdomain={user?.subdomain}
        channelId={channelScopeId}
      >
        {renderContent()}
      </AdminLayout>
      </>
    );
  } catch (e) {
    console.error('AdminApp Render Error:', e);
    return (
      <div className="sono-admin-theme min-h-screen flex items-center justify-center p-8">
        <div className="adm-panel p-10 text-center max-w-md w-full">
          <h1 className="text-[18px] font-bold text-[#263d36] mb-3">
            관리자 화면을 불러오는 중 오류가 발생했습니다.
          </h1>
          <p className="text-[#86918a] text-[12.5px] mb-6">
            {e instanceof Error ? e.message : String(e)}
          </p>
          <button
            onClick={() => {
              localStorage.removeItem('admin_user');
              sessionStorage.removeItem('admin_proxy_user');
              window.location.href = window.location.pathname;
            }}
            className="adm-btn primary w-full"
          >
            세션 초기화 후 재시도
          </button>
        </div>
      </div>
    );
  }
}
