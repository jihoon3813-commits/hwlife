import React from 'react';
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import App from '../App';
import LivingPage from '../pages/LivingPage';
import LivingPage2 from '../pages/LivingPage2';
import SpecialPage from '../pages/SpecialPage';
import SpecialPage2 from '../pages/SpecialPage2';
import ConsentPage from '../pages/ConsentPage';
import LecturePage from '../pages/LecturePage';
import LectureLivingPage from '../pages/LectureLivingPage';
import LectureSpecialPage from '../pages/LectureSpecialPage';
import KccPage from '../pages/KccPage';
import Package60Page from '../pages/Package60Page';
import LgCarePage from '../pages/LgCarePage';
import LgCareNewPage from '../pages/LgCareNewPage';
import LgCareNew2Page from '../pages/LgCareNew2Page';
import LgPlusPage from '../pages/LgPlusPage';
import LivonCarePage from '../pages/LivonCarePage';
import Special299NewPage from '../pages/Special299NewPage';
import LgComparePage from '../pages/LgComparePage';
import LgOfficialMemberPage from '../pages/LgOfficialMemberPage';
import LgSpecialPage from '../pages/LgSpecialPage';
import LandingGiftOverlay from './LandingGiftOverlay';

const TRACKING_QUERY_KEY_RE =
  /^(utm_|fbclid|gclid|gbraid|wbraid|gad_|igshid|igsh|n_|napm|kclid|kakao_|daangn_|karrot_|kmckid|ttclid|preview|admin_preview|proxy|ref|source|src|inflow|medium|campaign)/i;

function extractQueryChannel(search: string): string | undefined {
  const sp = new URLSearchParams(search);
  const explicit = sp.get('channel');
  if (explicit) return explicit;
  for (const [k, v] of sp.entries()) {
    if (v === '' && !TRACKING_QUERY_KEY_RE.test(k)) {
      return k;
    }
  }
  return undefined;
}

function PremiumStaticRedirect() {
  React.useEffect(() => {
    window.location.replace('/premium/index.html' + window.location.search + window.location.hash);
  }, []);
  return null;
}

export default function LandingRouter() {
  const [currentPath, setCurrentPath] = React.useState(() => window.location.pathname.toLowerCase());

  React.useEffect(() => {
    const handleLocationChange = () => {
      setCurrentPath(window.location.pathname.toLowerCase());
    };
    window.addEventListener('popstate', handleLocationChange);
    return () => window.removeEventListener('popstate', handleLocationChange);
  }, []);

  const withGiftOverlay = (
    element: React.ReactNode,
    landingKey: string,
    channelSubdomain?: string
  ) => (
    <>
      {element}
      <LandingGiftOverlay landingKey={landingKey} channelSubdomain={channelSubdomain} />
    </>
  );

  const path = currentPath;

  // /premium, /premium/ → 효원상조 × 프리미엄몰 결합 2종 독립 정적 페이지
  if (path === '/premium' || path === '/premium/') {
    return <PremiumStaticRedirect />;
  }

  // /lg-compare/:shortId → 고객용 LG구독 비교 모바일 화면
  if (path.startsWith('/lg-compare/')) {
    const rawParts = window.location.pathname.split('/').filter(Boolean);
    const shortId = rawParts[1] || '';
    return <LgComparePage shortId={shortId} />;
  }

  // /lg-members → 효원상조 회원전용 LG 가전구독(공홈) 화면 (기존 /lg, /lgplus와 분리)
  if (path === '/lg-members' || path.startsWith('/lg-members/')) {
    return <LgOfficialMemberPage />;
  }

  // /lg-only → only구독 전용 LG 가전구독 화면 (공홈 /lg-members와 카탈로그·접수·고객DB 완전 분리)
  if (path === '/lg-only' || path.startsWith('/lg-only/')) {
    return (
      <LgOfficialMemberPage
        catalogApi={api.lgOnlyCatalog}
        landingPath="/lg-only"
        inquirySource="lg_only_subscription"
        brandTag="[only구독]"
        sessionStorageKey="hwlg_only_session_v1"
      />
    );
  }

  // /lg-special → LG 가전구독 특별 할인전 (LG전자구독 | 공식총판, 신청 건은 고객관리(only구독)으로 귀속)
  if (path === '/lg-special' || path.startsWith('/lg-special/')) {
    const parts = path.split('/').filter(Boolean);
    const queryCh = extractQueryChannel(window.location.search);
    const sub = parts.length >= 2 ? parts[1] : (queryCh || undefined);
    return <LgSpecialPage channelSubdomain={sub} landingPath="/lg-special" />;
  }

  // /special299 경로 → 해피효원 스페셜299 가전결합 전용 랜딩페이지 (/package60 디자인, LG 구독할인 제외)
  if (path === '/special299' || path.startsWith('/special299/')) {
    const parts = path.split('/').filter(Boolean);
    const queryCh = extractQueryChannel(window.location.search);
    const sub = parts.length >= 2 ? parts[1] : (queryCh || undefined);
    return withGiftOverlay(<LgPlusPage variant="special299" channelSubdomain={sub} landingPath="/special299" />, '/special299', sub);
  }

  // /package60, /special-new, /special299_new, /special_299 경로 → 해피효원 스페셜299(new) 최신 랜딩페이지
  if (path === '/package60' || path.startsWith('/package60/') ||
      path === '/special-new' || path.startsWith('/special-new/') ||
      path === '/special299_new' || path.startsWith('/special299_new/') ||
      path === '/special_299' || path.startsWith('/special_299/')) {
    const parts = path.split('/').filter(Boolean);
    const queryCh = extractQueryChannel(window.location.search);
    const sub = parts.length >= 2 ? parts[1] : (queryCh || undefined);
    return withGiftOverlay(<LgPlusPage variant="package60" channelSubdomain={sub} landingPath="/package60" />, '/package60', sub);
  }

  // /special_new 경로 → 가전상조 60패키지 (기존 쇼핑몰 랜딩페이지 보관용)
  if (path === '/special_new' || path.startsWith('/special_new/')) {
    const parts = path.split('/').filter(Boolean);
    const queryCh = extractQueryChannel(window.location.search);
    const sub = parts.length >= 2 ? parts[1] : (queryCh || undefined);
    return withGiftOverlay(<Package60Page channelSubdomain={sub} landingPath="/special_new" />, '/special_new', sub);
  }
  
  // /triplecare, /triple_care, /triple-care, /careplus, /care_plus, /care-plus, /livon, /livoncare 경로 → 효원상조 트리플케어 (리본케어 결합) 랜딩페이지
  if (path === '/triplecare' || path.startsWith('/triplecare/') ||
      path === '/triple_care' || path.startsWith('/triple_care/') ||
      path === '/triple-care' || path.startsWith('/triple-care/') ||
      path === '/careplus' || path.startsWith('/careplus/') ||
      path === '/care_plus' || path.startsWith('/care_plus/') ||
      path === '/care-plus' || path.startsWith('/care-plus/') ||
      path === '/livon' || path.startsWith('/livon/') ||
      path === '/livoncare' || path.startsWith('/livoncare/')) {
    const parts = path.split('/').filter(Boolean);
    const sub = parts.length >= 2 ? parts[1] : undefined;
    return withGiftOverlay(<LivonCarePage channelSubdomain={sub} landingPath={path} />, '/triplecare', sub);
  }

  // /lgplus 경로 → 해피효원 스페셜299(1+1) 통합 랜딩페이지 (LgPlusPage)
  if (path === '/lgplus' || path.startsWith('/lgplus/')) {
    const parts = path.split('/').filter(Boolean);
    const queryCh = extractQueryChannel(window.location.search);
    const sub = parts.length >= 2 ? parts[1] : (queryCh || undefined);
    return withGiftOverlay(<LgPlusPage channelSubdomain={sub} landingPath="/lgplus" />, '/lgplus', sub);
  }

  // /lg_new2, /lg-new2 경로 → 기존 LG가전 구독 할인 전용 (new) 랜딩페이지 (LgCareNewPage)
  if (path === '/lg_new2' || path.startsWith('/lg_new2/') ||
      path === '/lg-new2' || path.startsWith('/lg-new2/')) {
    const parts = path.split('/').filter(Boolean);
    const queryCh = extractQueryChannel(window.location.search);
    const sub = parts.length >= 2 ? parts[1] : (queryCh || undefined);
    return withGiftOverlay(<LgCareNewPage channelSubdomain={sub} landingPath="/lg_new2" />, '/lg_new2', sub);
  }

  // /lg_new, /lg-new 경로 → LG가전 구독 매월 10% 할인 (feat. 효원상조) detail 랜딩페이지 (LgCareNew2Page)
  if (path === '/lg_new' || path.startsWith('/lg_new/') ||
      path === '/lg-new' || path.startsWith('/lg-new/')) {
    const parts = path.split('/').filter(Boolean);
    const queryCh = extractQueryChannel(window.location.search);
    const sub = parts.length >= 2 ? parts[1] : (queryCh || undefined);
    return <LgCareNew2Page channelSubdomain={sub} landingPath="/lg_new" />;
  }

  // /care_new, /care-new, /care2, /lgsub_new 경로 → LG가전 구독 할인 전용 (new) 랜딩페이지
  if (path === '/care_new' || path.startsWith('/care_new') ||
      path === '/care-new' || path.startsWith('/care-new') ||
      path === '/care2' || path.startsWith('/care2') ||
      path === '/lgsub_new' || path.startsWith('/lgsub_new')) {
    const parts = path.split('/').filter(Boolean);
    const sub = parts.length >= 2 ? parts[1] : undefined;
    return withGiftOverlay(<LgCareNewPage channelSubdomain={sub} landingPath={path} />, '/care_new', sub);
  }

  // /lgsub, /care, /care10, /care_copy, /care-solutions, /lg 경로 → LG가전 구독 할인 전용 랜딩페이지
  if (path === '/lgsub' || path.startsWith('/lgsub') ||
      path === '/care' || path.startsWith('/care') || 
      path === '/care-solutions' || path.startsWith('/care-solutions') ||
      path === '/lg' || path.startsWith('/lg')) {
    const parts = path.split('/').filter(Boolean);
    const sub = parts.length >= 2 ? parts[1] : undefined;
    const careKey = path.startsWith('/care10') ? '/care10' : '/care';
    return withGiftOverlay(<LgCarePage channelSubdomain={sub} landingPath={path} />, careKey, sub);
  }

  // /package_up 경로 → 가전상조 60패키지 (UP가전) 쇼핑몰 랜딩페이지
  if (path === '/package_up' || path.startsWith('/package_up/')) {
    const parts = path.split('/').filter(Boolean);
    const sub = parts.length >= 2 ? parts[1] : undefined;
    return withGiftOverlay(<Package60Page channelSubdomain={sub} landingPath="/package_up" />, '/package_up', sub);
  }

  // /special60 경로 → 가전상조 60패키지(new) 쇼핑몰 랜딩페이지 (/package60과 동일 구성)
  if (path === '/special60' || path.startsWith('/special60/')) {
    const parts = path.split('/').filter(Boolean);
    const sub = parts.length >= 2 ? parts[1] : undefined;
    return withGiftOverlay(<Package60Page channelSubdomain={sub} landingPath="/special60" />, '/special60', sub);
  }

  // /kcc 경로 → B2B 제휴 랜딩페이지
  if (path === '/kcc' || path.startsWith('/kcc/')) {
    return withGiftOverlay(<KccPage channelSubdomain="kcc" />, '/kcc', 'kcc');
  }
  
  // /lecture 경로 → 영업자 교육용 슬라이드
  if (path === '/lecture/living') {
    return <LectureLivingPage />;
  }
  if (path === '/lecture/special') {
    return <LectureSpecialPage />;
  }
  if (path === '/lecture') {
    return <LecturePage />;
  }

  const segments = path.split('/').filter(Boolean);
  
  // /consent 경로 → 동의서 서명 페이지
  const isConsentPath = path.startsWith('/consent');
  
  // Parse segments
  const isCarePath = path.startsWith('/care') || path.startsWith('/care-solutions') || path.startsWith('/lg');
  const isPackageUpPath = path.startsWith('/package_up');
  const isPackage60Path = path.startsWith('/package60');
  const isSpecialNewPath = path.startsWith('/special_new');
  const isSpecial60Path = path.startsWith('/special60');
  const isLiving2Path = path.startsWith('/living2');
  const isLivingPath = !isLiving2Path && path.startsWith('/living');
  const isSpecial2Path = path.startsWith('/special2');
  const isSpecialPath = !isSpecial2Path && !isSpecial60Path && !isSpecialNewPath && path.startsWith('/special');
  const queryChannel = extractQueryChannel(window.location.search) || null;
  
  const subdomainFromPath = (isCarePath || isLivingPath || isLiving2Path || isSpecialPath || isSpecial2Path || isPackage60Path || isSpecialNewPath || isPackageUpPath || isSpecial60Path)
    ? (segments.length >= 2 ? segments[1] : (queryChannel || null)) 
    : (segments.length >= 1 && !isConsentPath ? segments[0] : (queryChannel || null));

  // Consent page - 동의서 서명 (채널 조회 불필요)
  if (isConsentPath) {
    return <ConsentPage />;
  }

  // Queries
  const channelBySubdomain = useQuery(api.channels.getBySubdomain, 
    subdomainFromPath ? { subdomain: subdomainFromPath } : "skip"
  );
  
  const channel = channelBySubdomain;

  // Loading state
  const isSearchingChannel = subdomainFromPath && channelBySubdomain === undefined;

  if (isSearchingChannel) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#F2F4F6]">
        <div className="w-8 h-8 border-4 border-[#3182F6] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  // Routing
  if (isCarePath) {
    const careKey = path.startsWith('/care10') ? '/care10' : '/care';
    return withGiftOverlay(<LgCarePage channelSubdomain={channel?.subdomain} landingPath="/care" />, careKey, channel?.subdomain);
  }
  if (isPackageUpPath) {
    return withGiftOverlay(<Package60Page channelSubdomain={channel?.subdomain} landingPath="/package_up" />, '/package_up', channel?.subdomain);
  }
  if (isPackage60Path) {
    return withGiftOverlay(<LgPlusPage variant="package60" channelSubdomain={channel?.subdomain} landingPath="/package60" />, '/package60', channel?.subdomain);
  }
  if (isSpecialNewPath) {
    return withGiftOverlay(<Package60Page channelSubdomain={channel?.subdomain} landingPath="/special_new" />, '/special_new', channel?.subdomain);
  }
  if (isSpecial60Path) {
    return withGiftOverlay(<Package60Page channelSubdomain={channel?.subdomain} landingPath="/special60" />, '/special60', channel?.subdomain);
  }
  if (isLiving2Path) {
    return withGiftOverlay(<LivingPage2 channelSubdomain={channel?.subdomain} />, '/living2', channel?.subdomain);
  }
  if (isLivingPath) {
    return withGiftOverlay(<LivingPage channelSubdomain={channel?.subdomain} />, '/living', channel?.subdomain);
  }

  if (isSpecial2Path) {
    return withGiftOverlay(<SpecialPage2 channelSubdomain={channel?.subdomain} />, '/special2', channel?.subdomain);
  }
  if (isSpecialPath) {
    return withGiftOverlay(<SpecialPage channelSubdomain={channel?.subdomain} />, '/special', channel?.subdomain);
  }

  // 3. If it's a channel subdomain, check its primary landing
  if (channel) {
    const assignedPaths = channel.landingPages || (channel.landingPage ? [channel.landingPage] : []);
    const primaryPath = assignedPaths[0] || '/';
    
    if (primaryPath === '/special299') {
      return withGiftOverlay(<LgPlusPage variant="special299" channelSubdomain={channel.subdomain} landingPath="/special299" />, '/special299', channel.subdomain);
    }
    if (primaryPath === '/package60' || primaryPath === '/special-new') {
      return withGiftOverlay(<LgPlusPage variant="package60" channelSubdomain={channel.subdomain} landingPath="/package60" />, '/package60', channel.subdomain);
    }
    if (primaryPath === '/special_new') {
      return withGiftOverlay(<Package60Page channelSubdomain={channel.subdomain} landingPath="/special_new" />, '/special_new', channel.subdomain);
    }
    if (primaryPath === '/triplecare' || primaryPath === '/triple_care' || primaryPath === '/triple-care' || primaryPath === '/careplus' || primaryPath === '/care_plus' || primaryPath === '/livon') {
      return withGiftOverlay(<LivonCarePage channelSubdomain={channel.subdomain} landingPath={primaryPath} />, '/triplecare', channel.subdomain);
    }
    if (primaryPath === '/lg-special') {
      return <LgSpecialPage channelSubdomain={channel.subdomain} landingPath="/lg-special" />;
    }
    if (primaryPath === '/lgplus') {
      return withGiftOverlay(<LgPlusPage channelSubdomain={channel.subdomain} landingPath="/lgplus" />, '/lgplus', channel.subdomain);
    }
    if (primaryPath === '/lg_new2' || primaryPath === '/lg-new2') {
      return withGiftOverlay(<LgCareNewPage channelSubdomain={channel.subdomain} landingPath="/lg_new2" />, '/lg_new2', channel.subdomain);
    }
    if (primaryPath === '/lg_new' || primaryPath === '/lg-new') {
      return <LgCareNew2Page channelSubdomain={channel.subdomain} landingPath="/lg_new" />;
    }
    if (primaryPath === '/care_new' || primaryPath === '/care-new') {
      return withGiftOverlay(<LgCareNewPage channelSubdomain={channel.subdomain} landingPath={primaryPath} />, '/care_new', channel.subdomain);
    }
    if (primaryPath === '/care' || primaryPath === '/care-solutions' || primaryPath === '/lg') {
      return withGiftOverlay(<LgCarePage channelSubdomain={channel.subdomain} landingPath="/care" />, '/care', channel.subdomain);
    }
    if (primaryPath === '/care10') {
      return withGiftOverlay(<LgCarePage channelSubdomain={channel.subdomain} landingPath="/care" />, '/care10', channel.subdomain);
    }
    if (primaryPath === '/package_up') {
      return withGiftOverlay(<Package60Page channelSubdomain={channel.subdomain} landingPath="/package_up" />, '/package_up', channel.subdomain);
    }
    if (primaryPath === '/special60') {
      return withGiftOverlay(<Package60Page channelSubdomain={channel.subdomain} landingPath="/special60" />, '/special60', channel.subdomain);
    }
    if (primaryPath === '/living') {
      return withGiftOverlay(<LivingPage channelSubdomain={channel.subdomain} />, '/living', channel.subdomain);
    }
    if (primaryPath === '/living2') {
      return withGiftOverlay(<LivingPage2 channelSubdomain={channel.subdomain} />, '/living2', channel.subdomain);
    }
    if (primaryPath === '/special') {
      return withGiftOverlay(<SpecialPage channelSubdomain={channel.subdomain} />, '/special', channel.subdomain);
    }
    if (primaryPath === '/special2') {
      return withGiftOverlay(<SpecialPage2 channelSubdomain={channel.subdomain} />, '/special2', channel.subdomain);
    }
  }

  // 4. Default to main App
  return withGiftOverlay(<App />, '/', channel?.subdomain);
}


