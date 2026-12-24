import { useState, useEffect, useCallback } from 'react';
import { useConvex, useQuery } from 'convex/react';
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
import SEO from './components/SEO';
import { useAutoUpdateReload } from './hooks/useAutoUpdateReload';

const ACTIVE_MENU_KEY = 'admin_active_menu';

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

          const proxyCheck = await convex.query(api.adminAuth.verifyProxyAccess, {
            adminToken: masterToken,
            subdomain: proxySubdomain,
          });
          if (cancelled) return;

          if (!proxyCheck?.valid) {
            const sessionCheck = await convex.query(api.adminAuth.verifyMasterAdminSession, {
              adminToken: masterToken,
            });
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

          const proxyCheck = await convex.query(api.adminAuth.verifyProxyAccess, {
            adminToken: masterToken,
            subdomain: parsedProxy.subdomain,
          });
          if (cancelled) return;

          if (!proxyCheck?.valid) {
            const sessionCheck = await convex.query(api.adminAuth.verifyMasterAdminSession, {
              adminToken: masterToken,
            });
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
            if (!parsedUser?.adminToken) {
              localStorage.removeItem('admin_user');
            } else {
              const verification = await convex.query(api.adminAuth.verifyMasterAdminSession, {
                adminToken: parsedUser.adminToken,
              });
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
        console.error('Admin session initialization error:', e);
        sessionStorage.removeItem('admin_proxy_user');
        if (!cancelled) {
          setAuthError('세션 확인 중 오류가 발생했습니다. 다시 로그인해 주세요.');
          setUser(null);
          setIsInitialized(true);
        }
      }
    };

    initSession();
    return () => {
      cancelled = true;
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
        <div className="sono-admin-theme h-screen flex flex-col items-center justify-center bg-[#f5f6f3]">
        <div className="w-9 h-9 border-[3px] border-[#295e52] border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-[#45554e] text-[13px] font-semibold">워크스페이스 세션을 확인하고 있습니다...</p>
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
          return <CustomerManagement channelId={undefined} userType={user.type} />;
        }
        return (
          <AdminDashboard
            channelId={channelScopeId}
            userType={user.type}
            onNavigate={(menu) => setActiveMenu(menu)}
          />
        );
      case 'customers':
        return <CustomerManagement channelId={channelScopeId} userType={user.type} />;
      case 'lg_customers':
        return <LgCustomerManagement channelId={channelScopeId} userType={user.type} />;
      case 'lg_discount_customers':
        return <LgDiscountCustomerManagement channelId={channelScopeId} userType={user.type} />;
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
          <LgOfficialProductManagement
            adminToken={user.adminToken}
            userType={user.type}
          />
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
        return <LandingManagement userType={user.type} subdomain={user.subdomain} />;
      case 'gifts':
        return <GiftManagement />;
      case 'statistics':
        return <Statistics channelId={channelScopeId} />;
      case 'settings':
        if (user.type === ('head_office' as any)) return <CustomerManagement channelId={undefined} userType={user.type} />;
        return <Settings user={user} />;
      default:
        return <CustomerManagement channelId={channelScopeId} userType={user.type} />;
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
