import React, { useState, useMemo, useEffect, useRef } from "react";
import { useQuery, useMutation, useConvex } from "convex/react";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  ExternalLink,
  CheckCircle2,
  ShieldCheck,
  Calculator,
  ChevronDown,
  ChevronUp,
  LogOut,
  Play,
  ZoomIn,
  AlertTriangle,
  CreditCard,
  Heart,
  LayoutGrid,
  User,
  HelpCircle,
  Info,
  Copy,
  Check,
  PhoneCall,
  Mail,
  Lock,
} from "lucide-react";
import { api } from "../../convex/_generated/api";
import {
  buildOfficialQuote,
  compareOfficialTotals,
  formatKrw,
  formatFeeTextWithCommas,
  tierToDiscountPeriods,
  getOfficialCardImageUrl,
  OfficialCardTier,
  OfficialContractMonths,
} from "../utils/lgOfficialPricing";
import { formatPhoneNumber } from "../utils/phone";
import { getOptimizedImageUrl } from "../utils/lgeUrl";
import { useTrackVisit } from "../hooks/useTrackVisit";
import { getInquiryAttribution } from "../utils/attribution";

function formatBirthHyphen(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

interface VerifiedMemberSession {
  name: string;
  phone: string;
  address: string;
  detailAddress: string;
  gender?: string;
  birth?: string;
  consentVersion: string;
  isDevMock: boolean;
  isGuest?: boolean;
  memberType?: "guest" | "admin_member" | "hyowon_member";
}

const CONSENT_VERSION = "2026-12-v1";
const SESSION_STORAGE_KEY = "hwlg_member_session_v1";

interface LgOfficialMemberPageProps {
  catalogApi?: any;
  landingPath?: string;
  inquirySource?: string;
  brandTag?: string;
  sessionStorageKey?: string;
  skipGate?: boolean;
  embedded?: boolean;
  customLogo?: React.ReactNode;
  onDetailModeChange?: (isDetail: boolean) => void;
  detailFooter?: React.ReactNode;
  hideDiscountPrice?: boolean;
  onRequestSpecialPrice?: (info: {
    name: string;
    sku: string;
    categoryName?: string;
    months?: number;
    careCycle?: string;
    careType?: string;
  }) => void;
}

const DEFAULT_GUEST_SESSION: VerifiedMemberSession = {
  name: "비회원",
  phone: "",
  address: "",
  detailAddress: "",
  consentVersion: CONSENT_VERSION,
  isDevMock: false,
  isGuest: true,
  memberType: "guest",
};

function loadStoredMemberSession(storageKey: string): VerifiedMemberSession | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.name !== "string" || typeof parsed.phone !== "string") {
      return null;
    }
    return parsed as VerifiedMemberSession;
  } catch {
    return null;
  }
}

function cleanLabel(val?: string | null): string {
  const s = (val || "").trim();
  if (!s || s === "$undefined" || /^\$[A-Za-z0-9]+$/.test(s)) return "";
  return s;
}

function formatCycleLabel(cyc: string): string {
  const c = cleanLabel(cyc);
  if (!c || c === "-") return "기본";
  if (c === "자가관리" || c.includes("방문없음")) return "자가관리";
  if (c.endsWith("마다")) return c;
  return `${c}마다`;
}

function getDefaultOption(options: any[]): any | null {
  if (!options || options.length === 0) return null;
  const preferred = options.find((o) => o.isDefault);
  if (preferred) return preferred;
  const y6 = options.find((o) => o.months === 72);
  return y6 || options[0];
}

function isInteriorImageUrl(url?: string, kind?: string): boolean {
  if (kind === "interior") return true;
  if (!url) return false;
  return /interior|scene|lifestyle|_interior|_mo\./i.test(url);
}

function toStaticLgImageUrl(url?: string): string {
  if (!url) return "";
  return url.replace(/^https?:\/\/www\.lge\.co\.kr\/(kr\/images\/)/i, "https://static.lge.co.kr/$1");
}

function toProxiedLgDetailUrl(url?: string): string {
  if (!url) return "";
  let clean = url.trim();
  if (clean.startsWith("//")) clean = `https:${clean}`;
  if (!clean.includes("lge.co.kr")) return clean;
  const rawTarget = clean
    .replace(/^https?:\/\//i, "")
    .replace(/^www\.lge\.co\.kr/i, "static.lge.co.kr");
  return `https://images.weserv.nl/?url=${encodeURIComponent(rawTarget)}&w=960&output=webp&q=82`;
}

function handleLgImageError(e: React.SyntheticEvent<HTMLImageElement>, originalUrl?: string) {
  const img = e.currentTarget;
  if (!originalUrl) return;
  const step = img.dataset.fallbackStep || "0";
  if (step === "0" && img.src.includes("images.weserv.nl")) {
    img.dataset.fallbackStep = "1";
    img.src = toStaticLgImageUrl(originalUrl);
  } else if (step === "1" && img.src.includes("static.lge.co.kr")) {
    img.dataset.fallbackStep = "2";
    img.src = originalUrl.replace(/^https?:\/\/static\.lge\.co\.kr\//i, "https://www.lge.co.kr/");
  }
}

/**
 * 목록 메인 썸네일 및 원형 카테고리 아이콘용 정면 누끼/제품 썸네일 추출
 * (연출/공간 컷 제외, 정면 제품 컷 최우선)
 */
function getCutoutThumbUrl(product: any): string {
  if (!product) return "";
  const gallery: any[] = Array.isArray(product.galleryImages) ? product.galleryImages : [];

  // 1. product.image 자체가 랭킹 API의 누끼(450x450/350x350)이거나 연출컷이 아닌 정면 컷이면 우선 사용
  if (
    product.image &&
    !isInteriorImageUrl(product.image) &&
    (/450x450|350x350|medium01|_f01|assets\//i.test(product.image) ||
      !gallery.some((g) => g.url === product.image && isInteriorImageUrl(g.url, g.kind)))
  ) {
    return getOptimizedImageUrl(product.image, "thumb");
  }

  // 2. 갤러리 중 연출(interior)과 영상 포스터(poster)를 제외한 첫 번째 정면 제품 컷
  const frontCut = gallery.find(
    (g) => g?.url && g.kind !== "poster" && !isInteriorImageUrl(g.url, g.kind)
  );
  if (frontCut?.url) return getOptimizedImageUrl(frontCut.url, "thumb");

  return getOptimizedImageUrl(product.image || gallery[0]?.url || "", "thumb");
}

function findInitialGalleryIndex(product: any): number {
  const gallery: any[] = Array.isArray(product?.galleryImages) ? product.galleryImages : [];
  if (gallery.length <= 1) return 0;
  // LG 공홈 기준: PC 상세 첫 번째 이미지는 연출(interior) 이미지가 있으면 연출 이미지 우선 표시
  const sceneIdx = gallery.findIndex(
    (g) => g?.url && g.kind !== "poster" && isInteriorImageUrl(g.url, g.kind)
  );
  return sceneIdx >= 0 ? sceneIdx : 0;
}

function AnimatedCompareBars({
  firstLabel,
  firstAmount,
  secondLabel,
  secondAmount,
  ratio,
  animateKey,
}: {
  firstLabel: string;
  firstAmount: number;
  secondLabel: string;
  secondAmount: number | null;
  ratio: number;
  animateKey: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [widths, setWidths] = useState({ first: 0, second: 0 });
  const targetGoldPct = Math.max(4, Math.min(100, ratio * 100));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        // 하단 고정 신청바(~84px)를 지나 실제로 화면에 충분히 들어왔을 때 실행
        if (entry.isIntersecting && entry.intersectionRatio >= 0.45) {
          setInView(true);
        } else if (!entry.isIntersecting) {
          // 영역 밖으로 완전히 벗어나면 초기화해 다시 스크롤 진입 시 재실행
          setInView(false);
        }
      },
      { threshold: [0, 0.45], rootMargin: "0px 0px -96px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!inView) {
      setWidths({ first: 0, second: 0 });
      return;
    }
    setWidths({ first: 0, second: 0 });
    let timer = 0;
    const raf = requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        setWidths({ first: 100, second: targetGoldPct });
      }, 80);
    });
    return () => {
      cancelAnimationFrame(raf);
      if (timer) window.clearTimeout(timer);
    };
  }, [inView, animateKey, targetGoldPct]);

  return (
    <div ref={ref} className="space-y-3">
      <div className="space-y-1.5">
        <div className="flex justify-between text-[12.5px]">
          <span className="text-[#c5ccc7]">{firstLabel}</span>
          <strong className="font-bold tabular-nums">{formatKrw(firstAmount)}</strong>
        </div>
        <div className="h-3 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#7c837e]"
            style={{
              width: `${widths.first}%`,
              transition:
                widths.first > 0 ? "width 800ms cubic-bezier(0.22, 1, 0.36, 1)" : "none",
            }}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-[12.5px]">
          <span className="text-[#efd286] font-bold">{secondLabel}</span>
          <strong className="text-[#efd286] font-bold tabular-nums">
            {formatKrw(secondAmount)}
          </strong>
        </div>
        <div className="h-3 rounded-full bg-white/10 overflow-hidden">
          <div
            className="relative h-full rounded-full bg-gradient-to-r from-[#c99e42] to-[#efd286] overflow-hidden lg-gold-bar-shimmer"
            style={{
              width: `${widths.second}%`,
              transition:
                widths.second > 0
                  ? "width 950ms cubic-bezier(0.22, 1, 0.36, 1) 140ms"
                  : "none",
            }}
          />
        </div>
      </div>
    </div>
  );
}

function DetailSectionCard({ section }: { section: any }) {
  const [imgFailed, setImgFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const isVideo =
    section?.kind === "video" || /\.(?:mp4|webm)(?:\?|$)/i.test(String(section?.url || ""));

  if (!section?.url) return null;
  if (!isVideo && imgFailed) return null;
  if (isVideo && videoFailed && (!section.poster || imgFailed)) return null;

  const isGenericTitle =
    !section.title || /^(?:제품\s*)?상세\s*안내\s*\d+$/.test(String(section.title).trim());

  return (
    <figure className="max-w-[960px] mx-auto space-y-3 text-center">
      {(!isGenericTitle || section.text) && (
        <figcaption className="space-y-1.5 px-2 pt-2">
          {!isGenericTitle && (
            <h3 className="text-[19px] sm:text-[23px] font-black text-[#111] leading-[1.32] tracking-tight break-keep">
              {section.title}
            </h3>
          )}
          {section.text && (
            <p className="text-[13.5px] sm:text-[14.5px] text-[#555] leading-relaxed max-w-[740px] mx-auto break-keep">
              {section.text}
            </p>
          )}
        </figcaption>
      )}
      <div className="rounded-[16px] overflow-hidden bg-[#f7f8fa] border border-[#eeeff1]">
        {isVideo && !videoFailed ? (
          <video
            src={section.url}
            poster={section.poster || undefined}
            controls
            playsInline
            muted
            preload="metadata"
            onError={() => setVideoFailed(true)}
            className="w-full max-h-[640px] object-contain bg-[#111] block mx-auto"
          />
        ) : (
          <img
            src={toProxiedLgDetailUrl(isVideo ? section.poster : section.url)}
            alt={section.title || "제품 상세 안내"}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={(e) => {
              const raw = isVideo ? section.poster : section.url;
              if (e.currentTarget.src.includes("images.weserv.nl") && raw) {
                e.currentTarget.src = toStaticLgImageUrl(raw);
              } else {
                setImgFailed(true);
              }
            }}
            className="max-w-full w-auto max-h-[920px] h-auto mx-auto block"
          />
        )}
      </div>
      {section.notice && (
        <p className="text-[11.5px] text-[#888] leading-relaxed max-w-[820px] mx-auto text-left px-1 break-keep">
          {section.notice}
        </p>
      )}
    </figure>
  );
}

function buildCleanListUrl(): string {
  const sp = new URLSearchParams(window.location.search);
  sp.delete("model");
  const qs = sp.toString();
  return `${window.location.pathname}${qs ? `?${qs}` : ""}`;
}

function loadDaumPostcodeScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if ((window as any).kakao?.Postcode || (window as any).daum?.Postcode) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.getElementById("kakao-postcode-script") as HTMLScriptElement | null;
    if (existing) {
      if ((window as any).kakao?.Postcode || (window as any).daum?.Postcode) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("load failed")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.id = "kakao-postcode-script";
    script.src = "https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("load failed"));
    document.head.appendChild(script);
  });
}

function DaumPostcodeModal({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (result: { zipcode: string; address: string }) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setErrorMsg(null);
    setLoading(true);
    loadDaumPostcodeScript()
      .then(() => {
        if (cancelled || !containerRef.current) return;
        setLoading(false);
        containerRef.current.innerHTML = "";
        const PostcodeCtor = (window as any).kakao?.Postcode || (window as any).daum?.Postcode;
        new PostcodeCtor({
          oncomplete: (data: any) => {
            let fullAddr = String(data.roadAddress || data.jibunAddress || "").trim();
            const parts: string[] = [];
            const dong = String(data.bname || "").trim();
            const bldg = String(data.buildingName || "").trim();
            if (data.roadAddress) {
              if (dong) parts.push(dong);
              if (bldg && bldg !== dong && !fullAddr.includes(bldg)) parts.push(bldg);
            } else if (bldg && !fullAddr.includes(bldg)) {
              parts.push(bldg);
            }
            if (parts.length > 0) {
              fullAddr += ` (${parts.join(", ")})`;
            }
            onSelectRef.current({
              zipcode: String(data.zonecode || ""),
              address: fullAddr,
            });
          },
          width: "100%",
          height: "100%",
        }).embed(containerRef.current);
      })
      .catch(() => {
        if (!cancelled) {
          setLoading(false);
          setErrorMsg("주소 검색 서비스를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[160] bg-black/60 flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="주소 검색"
    >
      <div
        className="bg-white sm:rounded-[18px] w-full max-w-[520px] h-full sm:h-[620px] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[#efefef] flex items-center justify-between shrink-0">
          <h4 className="font-black text-[16px] text-[#111]">주소 검색</h4>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#222] hover:bg-[#f4f5f6] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="relative flex-1 min-h-0 bg-white">
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center text-[13px] text-[#666]">
              주소 검색을 불러오는 중입니다...
            </div>
          )}
          {errorMsg && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-3 text-[13px] text-[#c0392b]">
              <p>{errorMsg}</p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-[8px] border border-[#d6d9dd] text-[#222] font-semibold cursor-pointer"
              >
                닫기
              </button>
            </div>
          )}
          <div ref={containerRef} className="w-full h-full" />
        </div>
      </div>
    </div>
  );
}

function LgSubscribeHyowonLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 sm:gap-2.5 shrink-0 select-none">
      <span
        className={`flex ${
          compact
            ? "flex-col items-start gap-[3px] sm:flex-row sm:items-center sm:gap-[6px]"
            : "flex-row items-center gap-[6px]"
        }`}
      >
        <span
          className={`font-extrabold text-[#111] leading-none tracking-[-0.045em] whitespace-nowrap ${
            compact ? "text-[12.5px] sm:text-[17px]" : "text-[16px] sm:text-[17px]"
          }`}
        >
          LG전자 구독
        </span>
        <span
          className={`inline-flex items-center justify-center rounded-full bg-[#ea1d22] text-white font-semibold leading-none tracking-[0.01em] whitespace-nowrap ${
            compact
              ? "h-[14px] sm:h-[20px] px-[7px] sm:px-[10px] pb-[1px] text-[8.5px] sm:text-[11px]"
              : "h-[19px] px-[9px] pb-[1px] text-[10.5px]"
          }`}
        >
          subscribe
        </span>
      </span>
      <span className="text-[#c2c7cb] text-[11px] sm:text-[12px] font-medium leading-none shrink-0">
        ×
      </span>
      <img
        src="/lg-members-assets/hyowon.webp"
        alt="효원상조"
        className={`w-auto object-contain shrink-0 ${
          compact ? "h-[19px] sm:h-[21px]" : "h-[20px]"
        }`}
      />
    </span>
  );
}

export default function LgOfficialMemberPage({
  catalogApi = api.lgOfficialCatalog,
  landingPath = "/lg-members",
  inquirySource = "lg_official_member",
  brandTag = "[효원 회원전용]",
  sessionStorageKey = SESSION_STORAGE_KEY,
  skipGate = false,
  embedded = false,
  customLogo,
  onDetailModeChange,
  detailFooter,
  hideDiscountPrice = false,
  onRequestSpecialPrice,
}: LgOfficialMemberPageProps = {}) {
  const convex = useConvex();
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const channelParam = params.get("channel") || undefined;
  useTrackVisit(channelParam, landingPath);

  // Preconnect to global WebP image proxy (same CDN used by /care, /package60, /triplecare)
  useEffect(() => {
    const added: HTMLLinkElement[] = [];
    const ensureLink = (rel: string, href: string, crossOrigin?: string) => {
      if (document.querySelector(`link[rel="${rel}"][href="${href}"]`)) return;
      const el = document.createElement("link");
      el.rel = rel;
      el.href = href;
      if (crossOrigin) el.crossOrigin = crossOrigin;
      document.head.appendChild(el);
      added.push(el);
    };
    ensureLink("dns-prefetch", "https://images.weserv.nl");
    ensureLink("preconnect", "https://images.weserv.nl", "anonymous");
    return () => {
      added.forEach((el) => el.remove());
    };
  }, []);
  const initialEntry = params.get("entry") === "1";
  const initialModel = useMemo(() => {
    const st = window.history.state;
    // 이전 탭 세션 등에서 목록(list) 상태에 ?model=이 남아 있어도 새로고침 시 상세로 진입하지 않도록 차단
    if (st?.hwlg === "list") return "";
    return (params.get("model") || "").toUpperCase();
  }, [params]);

  // Member Gate State — 기본은 항상 미로그인 상태(체험 회원 자동 로그인 금지), 로그인 후에만 sessionStorage 유지
  const [memberSession, setMemberSession] = useState<VerifiedMemberSession | null>(() => {
    if (skipGate) {
      return DEFAULT_GUEST_SESSION;
    }
    if (initialEntry) {
      try {
        window.sessionStorage.removeItem(sessionStorageKey);
      } catch {
        // ignore
      }
      return null;
    }
    return loadStoredMemberSession(sessionStorageKey);
  });

  useEffect(() => {
    if (skipGate) return;
    try {
      if (memberSession) {
        window.sessionStorage.setItem(sessionStorageKey, JSON.stringify(memberSession));
        const sp = new URLSearchParams(window.location.search);
        if (sp.has("entry")) {
          sp.delete("entry");
          const qs = sp.toString();
          window.history.replaceState(
            window.history.state,
            "",
            `${window.location.pathname}${qs ? `?${qs}` : ""}`
          );
        }
      } else {
        window.sessionStorage.removeItem(sessionStorageKey);
      }
    } catch {
      // sessionStorage 차단 환경 무시
    }
  }, [memberSession, sessionStorageKey, skipGate]);
  const [gateStep, setGateStep] = useState<"verify" | "info">("verify");
  const [gateName, setGateName] = useState("");
  const [gatePhone, setGatePhone] = useState("");
  const [gateGender, setGateGender] = useState<string>("여성");
  const [gateBirth, setGateBirth] = useState<string>("");
  const [gateLookupAgree, setGateLookupAgree] = useState(false);
  const [gateProvideAgree, setGateProvideAgree] = useState(false);
  const [gateAddress, setGateAddress] = useState("");
  const [gateZipcode, setGateZipcode] = useState("");
  const [gateDetailAddress, setGateDetailAddress] = useState("");
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateChecking, setGateChecking] = useState(false);
  const [gateMatchedType, setGateMatchedType] = useState<"admin_member" | "hyowon_member" | null>(null);
  const [postcodeTarget, setPostcodeTarget] = useState<"delivery" | "gate" | "contractor" | null>(null);
  const gateDetailInputRef = useRef<HTMLInputElement>(null);
  const recvDetailInputRef = useRef<HTMLInputElement>(null);
  const contractorDetailInputRef = useRef<HTMLInputElement>(null);
  const [editingApplicant, setEditingApplicant] = useState<boolean>(false);
  const [appEditName, setAppEditName] = useState<string>("");
  const [appEditGender, setAppEditGender] = useState<string>("여성");
  const [appEditBirth, setAppEditBirth] = useState<string>("");
  const [appEditPhone, setAppEditPhone] = useState<string>("");
  const [appEditZipcode, setAppEditZipcode] = useState<string>("");
  const [appEditAddress, setAppEditAddress] = useState<string>("");
  const [appEditDetail, setAppEditDetail] = useState<string>("");

  // Catalog Filters
  const [categoryKey, setCategoryKey] = useState<string>("all");
  const [search, setSearch] = useState<string>("");
  const [sortBy, setSortBy] = useState<"recommend" | "price_asc" | "price_desc" | "latest">("recommend");
  const [onlyFavorites, setOnlyFavorites] = useState<boolean>(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [heroIndex, setHeroIndex] = useState<number>(0);
  const [memberMenuOpen, setMemberMenuOpen] = useState<boolean>(false);
  const [basisTooltipOpen, setBasisTooltipOpen] = useState<boolean>(false);
  const [careInfoOpen, setCareInfoOpen] = useState<boolean>(false);
  const [quickConsultOpen, setQuickConsultOpen] = useState<boolean>(false);
  const [qcName, setQcName] = useState<string>("");
  const [qcPhone, setQcPhone] = useState<string>("");
  const [qcWishModel, setQcWishModel] = useState<string>("");
  const [qcMemo, setQcMemo] = useState<string>("");
  const [qcAgree, setQcAgree] = useState<boolean>(false);
  const [qcSubmitting, setQcSubmitting] = useState<boolean>(false);
  const [qcDone, setQcDone] = useState<boolean>(false);
  const [visibleCount, setVisibleCount] = useState<number>(24);
  const [catScrollState, setCatScrollState] = useState({ left: false, right: false });
  const catScrollRef = useRef<HTMLDivElement>(null);
  const listScrollYRef = useRef<number>(0);
  const galleryInitializedForSkuRef = useRef<string>("");

  // Active Product Detail State
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [activeSku, setActiveSku] = useState<string | null>(initialModel || null);
  const [selectedMonths, setSelectedMonths] = useState<OfficialContractMonths>(72);
  const [selectedCycle, setSelectedCycle] = useState<string>("");
  const [selectedType, setSelectedType] = useState<string>("");
  const [galleryIndex, setGalleryIndex] = useState<number>(0);
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);
  const [showAllDetails, setShowAllDetails] = useState<boolean>(false);

  // Calculator State (separated from contract fee & representative card!)
  const [calcOpen, setCalcOpen] = useState<boolean>(false);
  const [cardGuideOpen, setCardGuideOpen] = useState<boolean>(false);
  const [draftCardKey, setDraftCardKey] = useState<string>("rep"); // "rep" | "none" | cardKey
  const [draftTierIdx, setDraftTierIdx] = useState<number>(0); // -1 = 실적 미달
  const [draftAutoPayOk, setDraftAutoPayOk] = useState<boolean>(true);
  const [appliedCardKey, setAppliedCardKey] = useState<string | null>(null);
  const [appliedMinSpend, setAppliedMinSpend] = useState<number | null>(null);
  const [calcNotice, setCalcNotice] = useState<string | null>(null);

  // Application Modal State
  const [appModalOpen, setAppModalOpen] = useState<boolean>(false);
  const [openedAppFromList, setOpenedAppFromList] = useState<boolean>(false);
  const [sameAsContractor, setSameAsContractor] = useState<boolean>(true);
  const [recvName, setRecvName] = useState<string>("");
  const [recvPhone, setRecvPhone] = useState<string>("");
  const [recvZipcode, setRecvZipcode] = useState<string>("");
  const [recvAddress, setRecvAddress] = useState<string>("");
  const [recvDetail, setRecvDetail] = useState<string>("");
  const [deliveryRequest, setDeliveryRequest] = useState<string>("");
  const [oldAppliancePickup, setOldAppliancePickup] = useState<boolean>(false);
  const [appAgree, setAppAgree] = useState<boolean>(false);
  const [appConsentOpen, setAppConsentOpen] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submittingType, setSubmittingType] = useState<"consult" | "direct" | null>(null);
  const [submitReceipt, setSubmitReceipt] = useState<{
    receiptNo: string;
    applyType?: "consult" | "direct";
    hyowonMonthly: number;
    normalMonthly: number;
    contractTotal: number;
    months: number;
    careCycle: string;
    careType: string;
    colorName: string;
    thumbnail: string;
    productName: string;
    sku: string;
    sameAsContractor: boolean;
    recipientName?: string;
    recipientPhone?: string;
    deliveryAddress: string;
    oldAppliancePickup: boolean;
    selectedCardLabel?: string;
    selectedCardEstFirstMonth?: number;
  } | null>(null);
  const [receiptCopied, setReceiptCopied] = useState<boolean>(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState<boolean>(false);
  const [reqKeyInitialized] = useState(true);
  const reqKeyRef = useRef<string>("");
  const historyReadyRef = useRef<boolean>(false);
  const allowExitRef = useRef<boolean>(false);
  const ignoreNextPopRef = useRef<boolean>(false);
  const initialModelHandledRef = useRef<boolean>(false);
  const navRef = useRef({
    activeGroupId: null as string | null,
    openedAppFromList: false,
    postcodeOpen: false,
    appModalOpen: false,
    cardGuideOpen: false,
    careInfoOpen: false,
    lightboxOpen: false,
    memberMenuOpen: false,
    exitConfirmOpen: false,
    quickConsultOpen: false,
  });

  useEffect(() => {
    navRef.current = {
      activeGroupId,
      openedAppFromList,
      postcodeOpen: postcodeTarget !== null,
      appModalOpen,
      cardGuideOpen,
      careInfoOpen,
      lightboxOpen,
      memberMenuOpen,
      exitConfirmOpen,
      quickConsultOpen,
    };
  }, [
    activeGroupId,
    openedAppFromList,
    postcodeTarget,
    appModalOpen,
    cardGuideOpen,
    careInfoOpen,
    lightboxOpen,
    memberMenuOpen,
    exitConfirmOpen,
    quickConsultOpen,
  ]);

  const pushModalHistory = (kind: "lightbox" | "cardGuide" | "careInfo" | "app" | "postcode") => {
    window.history.pushState({ hwlg: "modal", kind }, "", window.location.pathname + window.location.search);
  };

  const popModalHistoryIfActive = (kind: "lightbox" | "cardGuide" | "careInfo" | "app" | "postcode") => {
    const st = window.history.state;
    if (st?.hwlg === "modal" && st?.kind === kind) {
      ignoreNextPopRef.current = true;
      window.history.back();
    }
  };

  const openPostcode = (target: "delivery" | "gate" | "contractor") => {
    if (target === "delivery" && sameAsContractor) {
      setSameAsContractor(false);
    }
    setPostcodeTarget(target);
    pushModalHistory("postcode");
  };
  const closePostcode = () => {
    setPostcodeTarget(null);
    popModalHistoryIfActive("postcode");
  };
  const handleSelectPostcode = (res: { zipcode: string; address: string }) => {
    const target = postcodeTarget;
    closePostcode();
    if (target === "gate") {
      setGateZipcode(res.zipcode);
      setGateAddress(res.address);
      setGateDetailAddress("");
      requestAnimationFrame(() => gateDetailInputRef.current?.focus());
    } else if (target === "contractor") {
      setAppEditZipcode(res.zipcode);
      setAppEditAddress(res.address);
      setAppEditDetail("");
      requestAnimationFrame(() => contractorDetailInputRef.current?.focus());
    } else if (target === "delivery") {
      setSameAsContractor(false);
      setRecvZipcode(res.zipcode);
      setRecvAddress(res.address);
      setRecvDetail("");
      requestAnimationFrame(() => recvDetailInputRef.current?.focus());
    }
  };

  const handleStartEditApplicant = () => {
    if (!memberSession) return;
    setAppEditName(memberSession.name || "");
    setAppEditGender(memberSession.gender || "여성");
    setAppEditBirth(formatBirthHyphen(memberSession.birth || ""));
    setAppEditPhone(formatPhoneNumber(memberSession.phone || ""));
    const zipMatch = (memberSession.address || "").match(/^\[(\d{5})\]\s*(.*)$/);
    setAppEditZipcode(zipMatch ? zipMatch[1] : "");
    setAppEditAddress(zipMatch ? zipMatch[2] : memberSession.address || "");
    setAppEditDetail(memberSession.detailAddress || "");
    setEditingApplicant(true);
  };

  const handleSaveApplicantEdit = () => {
    if (!memberSession) return;
    if (!appEditName.trim()) {
      alert("신청자 이름을 입력해 주세요.");
      return;
    }
    if (appEditPhone.replace(/\D/g, "").length < 10) {
      alert("신청자 휴대폰 번호를 정확히 입력해 주세요.");
      return;
    }
    if (!appEditAddress.trim()) {
      alert("계약자 기본 주소를 입력하거나 주소 검색으로 선택해 주세요.");
      return;
    }
    if (!appEditDetail.trim()) {
      alert("계약자 상세 주소를 입력해 주세요.");
      contractorDetailInputRef.current?.focus();
      return;
    }
    const nextAddress = appEditZipcode
      ? `[${appEditZipcode}] ${appEditAddress.trim()}`
      : appEditAddress.trim();
    setMemberSession({
      ...memberSession,
      name: appEditName.trim(),
      gender: appEditGender,
      birth: appEditBirth.trim(),
      phone: appEditPhone.trim(),
      address: nextAddress,
      detailAddress: appEditDetail.trim(),
    });
    if (sameAsContractor) {
      setRecvName(appEditName.trim());
      setRecvPhone(appEditPhone.trim());
      setRecvZipcode(appEditZipcode);
      setRecvAddress(appEditAddress.trim());
      setRecvDetail(appEditDetail.trim());
    }
    setEditingApplicant(false);
  };

  const openCardGuide = () => {
    setCardGuideOpen(true);
    pushModalHistory("cardGuide");
  };
  const closeCardGuide = () => {
    setCardGuideOpen(false);
    popModalHistoryIfActive("cardGuide");
  };
  const openCareInfo = () => {
    setCareInfoOpen(true);
    pushModalHistory("careInfo");
  };
  const closeCareInfo = () => {
    setCareInfoOpen(false);
    popModalHistoryIfActive("careInfo");
  };
  const openLightbox = () => {
    setLightboxOpen(true);
    pushModalHistory("lightbox");
  };
  const closeLightbox = () => {
    setLightboxOpen(false);
    popModalHistoryIfActive("lightbox");
  };
  const openQuickConsult = () => {
    if (!memberSession) {
      setGateStep("verify");
      return;
    }
    setQcName(memberSession.isGuest ? "" : memberSession.name || "");
    setQcPhone(formatPhoneNumber(memberSession.phone || ""));
    setQcWishModel("");
    setQcMemo("");
    setQcAgree(false);
    setQcDone(false);
    setQuickConsultOpen(true);
    pushModalHistory("quickConsult");
  };
  const closeQuickConsult = () => {
    setQuickConsultOpen(false);
    popModalHistoryIfActive("quickConsult");
  };

  // Initialize root sentinel guard & popstate handler (PC + Mobile hardware back button support)
  useEffect(() => {
    if (!embedded && !historyReadyRef.current) {
      historyReadyRef.current = true;
      const st = window.history.state;
      const cleanListUrl = buildCleanListUrl();
      if (!st || !st.hwlg) {
        window.history.replaceState({ hwlg: "root_guard" }, "", cleanListUrl);
        window.history.pushState({ hwlg: "list" }, "", cleanListUrl);
      } else if (st.hwlg === "list" && new URLSearchParams(window.location.search).has("model")) {
        window.history.replaceState({ hwlg: "list" }, "", cleanListUrl);
      }
    }

    const handlePopState = () => {
      if (allowExitRef.current) return;
      if (ignoreNextPopRef.current) {
        ignoreNextPopRef.current = false;
        return;
      }

      const cur = navRef.current;

      // 1. 나가기 확인 모달이 열려 있으면 닫고 페이지 유지
      if (cur.exitConfirmOpen) {
        setExitConfirmOpen(false);
        window.history.pushState({ hwlg: "list" }, "", buildCleanListUrl());
        return;
      }

      // 2. 헤더 회원 드롭다운이 열려 있으면 닫고 현재 상태 유지
      if (cur.memberMenuOpen) {
        setMemberMenuOpen(false);
        window.history.pushState(
          cur.activeGroupId ? { hwlg: "detail", groupId: cur.activeGroupId } : { hwlg: "list" },
          "",
          cur.activeGroupId
            ? window.location.pathname + window.location.search
            : buildCleanListUrl()
        );
        return;
      }

      // 3. 열린 모달이 있으면 최상단 모달만 닫기 (직전 화면 유지!)
      if (cur.postcodeOpen) {
        setPostcodeTarget(null);
        return;
      }
      if (cur.lightboxOpen) {
        setLightboxOpen(false);
        return;
      }
      if (cur.careInfoOpen) {
        setCareInfoOpen(false);
        return;
      }
      if (cur.quickConsultOpen) {
        setQuickConsultOpen(false);
        return;
      }
      if (cur.cardGuideOpen) {
        setCardGuideOpen(false);
        return;
      }
      if (cur.appModalOpen) {
        setAppModalOpen(false);
        if (cur.openedAppFromList) {
          const savedY = listScrollYRef.current;
          setOpenedAppFromList(false);
          setActiveGroupId(null);
          setActiveSku(null);
          requestAnimationFrame(() => {
            window.scrollTo({ top: savedY, behavior: "instant" as ScrollBehavior });
          });
        }
        return;
      }

      // 4. 상세페이지에서 뒤로가기 -> 제품 목록으로 이동 (스크롤 복원 및 ?model= 제거)
      if (cur.activeGroupId) {
        const savedY = listScrollYRef.current;
        setActiveGroupId(null);
        setActiveSku(null);
        galleryInitializedForSkuRef.current = "";
        const cleanListUrl = buildCleanListUrl();
        if (window.history.state?.hwlg === "root_guard") {
          window.history.pushState({ hwlg: "list" }, "", cleanListUrl);
        } else if (new URLSearchParams(window.location.search).has("model")) {
          window.history.replaceState({ hwlg: "list" }, "", cleanListUrl);
        }
        requestAnimationFrame(() => {
          window.scrollTo({ top: savedY, behavior: "instant" as ScrollBehavior });
        });
        return;
      }

      // 5. 첫 페이지(목록)에서 뒤로가기 -> 정말 나갈지 확인 모달 노출 (embedded 모드는 기본 뒤로가기 유지)
      if (embedded) return;
      window.history.pushState({ hwlg: "list" }, "", buildCleanListUrl());
      setExitConfirmOpen(true);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [embedded]);

  const handleConfirmExit = () => {
    allowExitRef.current = true;
    setExitConfirmOpen(false);
    if (window.history.length > 2) {
      window.history.go(-2);
    } else {
      window.close();
      window.history.back();
    }
  };

  void reqKeyInitialized;

  // Fast slim catalog query (NO search arg -> instant 0ms client-side filtering & caching!)
  const catalog = useQuery(catalogApi.getMemberCatalog, {}) as any;
  const groupDetailRows = useQuery(
    catalogApi.getMemberProductGroupDetail,
    activeGroupId ? { groupId: activeGroupId, fallbackSku: activeSku || undefined } : "skip"
  ) as any;
  const submitApplication = useMutation(catalogApi.submitMemberApplication);
  const createQuickInquiry = useMutation(api.inquiries.create);

  const handleSubmitQuickConsult = async () => {
    if (!memberSession) return;
    const trimmedName = qcName.trim();
    if (!trimmedName || trimmedName === "비회원") {
      alert("성함을 직접 입력해 주세요.");
      return;
    }
    if (qcPhone.replace(/\D/g, "").length < 10) {
      alert("휴대폰 번호를 정확히 입력해 주세요.");
      return;
    }
    if (!qcAgree) {
      alert("상담 안내를 위한 개인정보 수집·이용에 동의해 주세요.");
      return;
    }
    setQcSubmitting(true);
    try {
      const wishText = qcWishModel.trim();
      const memoText = qcMemo.trim();
      const msgParts = ["[빠른 상담 신청] 제품 선택: 상담 시 진행"];
      if (wishText) msgParts.push(`희망 품목/모델: ${wishText}`);
      if (memoText) msgParts.push(`문의: ${memoText}`);

      await createQuickInquiry({
        name: trimmedName,
        phone: qcPhone.trim(),
        productName: `${brandTag} LG구독 빠른 상담 신청 (제품 상담 시 선택)`,
        appliance: wishText ? `상담 시 선택 (희망: ${wishText})` : "상담 시 제품 선택",
        message: msgParts.join(" | "),
        source: inquirySource,
        inflow: "direct",
        lgSubscribeConsult: "네",
        loginMemberType: memberSession.memberType || (memberSession.isGuest ? "guest" : "admin_member"),
        gender: !memberSession.isGuest && memberSession.gender ? memberSession.gender : undefined,
        birth: !memberSession.isGuest && memberSession.birth ? memberSession.birth : undefined,
        address: !memberSession.isGuest && memberSession.address ? memberSession.address : undefined,
        detailAddress:
          !memberSession.isGuest && memberSession.detailAddress ? memberSession.detailAddress : undefined,
        ...getInquiryAttribution(),
      });
      setQcDone(true);
    } catch (err: any) {
      alert(err?.message || "빠른 상담 신청 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setQcSubmitting(false);
    }
  };

  const allGroups = catalog?.groups || [];
  const categories = catalog?.categories || [];
  const cards = catalog?.cards || [];

  const updateCatScrollState = () => {
    const el = catScrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCatScrollState({
      left: el.scrollLeft > 4,
      right: el.scrollLeft < maxScroll - 4,
    });
  };

  useEffect(() => {
    if (activeGroupId) return;
    const raf = requestAnimationFrame(updateCatScrollState);
    window.addEventListener("resize", updateCatScrollState);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateCatScrollState);
    };
  }, [categories.length, activeGroupId]);

  useEffect(() => {
    setVisibleCount(24);
  }, [categoryKey, search, sortBy, onlyFavorites]);

  // Map clean front cutout product thumbnail per category for circular category tabs
  const categoryThumbMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const g of allGroups) {
      const ck = g.primary?.categoryKey;
      const cutout = g.primary?.image || "";
      if (ck && cutout && !map[ck]) {
        map[ck] = cutout;
      }
    }
    return map;
  }, [allGroups]);

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = allGroups.filter((g: any) => {
      const p = g.primary;
      if (categoryKey !== "all" && p?.categoryKey !== categoryKey) return false;
      if (onlyFavorites && !favorites.includes(g.groupId)) return false;
      if (q) {
        const hit = (g.variants || []).some((v: any) =>
          `${v.name || ""} ${v.sku || ""} ${v.colorName || ""} ${v.categoryName || ""} ${v.meta || ""}`
            .toLowerCase()
            .includes(q)
        );
        if (!hit) return false;
      }
      return true;
    });
    if (sortBy === "price_asc") {
      list = [...list].sort((a: any, b: any) => {
        const optA = getDefaultOption(a.primary?.options);
        const optB = getDefaultOption(b.primary?.options);
        const da = (hideDiscountPrice ? optA?.normalMonthly : optA?.hyowonMonthly) ?? 9999999;
        const db = (hideDiscountPrice ? optB?.normalMonthly : optB?.hyowonMonthly) ?? 9999999;
        return da - db;
      });
    } else if (sortBy === "price_desc") {
      list = [...list].sort((a: any, b: any) => {
        const optA = getDefaultOption(a.primary?.options);
        const optB = getDefaultOption(b.primary?.options);
        const da = (hideDiscountPrice ? optA?.normalMonthly : optA?.hyowonMonthly) ?? 0;
        const db = (hideDiscountPrice ? optB?.normalMonthly : optB?.hyowonMonthly) ?? 0;
        return db - da;
      });
    } else if (sortBy === "latest") {
      list = [...list].sort((a: any, b: any) => (b.primary?.releaseYear || 0) - (a.primary?.releaseYear || 0));
    }
    return list;
  }, [allGroups, categoryKey, onlyFavorites, favorites, sortBy, search]);

  const visibleGroups = useMemo(() => groups.slice(0, visibleCount), [groups, visibleCount]);

  const toggleFavorite = (groupId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavorites((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId]
    );
  };

  const heroSlides = useMemo(
    () => [
      {
        eyebrow: "효원상조 회원 전용",
        title: "LG 가전구독",
        highlight: "매월 10% 할인",
        cta: "회원 혜택 보기",
        image: "/lg-members-assets/banner.jpg",
        bg: "from-[#f3e6ea] via-[#efe5ea] to-[#e6dce3]",
        action: () => openCardGuide(),
      },
      {
        eyebrow: "추가 할인 혜택",
        title: "제휴카드 할인 정책",
        highlight: "한눈에 비교 안내",
        cta: "제휴카드 비교하기",
        image: "/lg-members-assets/hero-home.webp",
        bg: "from-[#edf1ee] via-[#e9eeeb] to-[#dde5e0]",
        action: () => openCardGuide(),
      },
      {
        eyebrow: "LG전자 공식 제품",
        title: "베스트 랭킹 가전",
        highlight: "5년·6년 맞춤 구독",
        cta: "인기 제품 살펴보기",
        image: "/lg-members-assets/hero-lg.webp",
        bg: "from-[#f1ece7] via-[#ebe5df] to-[#e2dad2]",
        action: () => {
          const el = document.getElementById("lg-official-grid");
          if (el) el.scrollIntoView({ behavior: "smooth" });
        },
      },
    ],
    []
  );

  const todayKstLabel = useMemo(() => {
    const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, "0");
    const d = String(now.getUTCDate()).padStart(2, "0");
    return `${y}.${m}.${d} 기준`;
  }, []);

  // Open ?model=SKU automatically once catalog loads (only once so Back returns cleanly to list!)
  useEffect(() => {
    if (!initialModel || initialModelHandledRef.current || allGroups.length === 0 || activeGroupId) return;
    for (const g of allGroups) {
      const hit = g.variants.find((v: any) => v.sku.toUpperCase() === initialModel);
      if (hit) {
        initialModelHandledRef.current = true;
        openVariant(g.groupId, hit, window.history.state?.hwlg === "detail");
        break;
      }
    }
  }, [initialModel, allGroups, activeGroupId]);

  const activeGroup = useMemo(
    () => allGroups.find((g: any) => g.groupId === activeGroupId) || null,
    [allGroups, activeGroupId]
  );

  const activeVariant = useMemo(() => {
    if (!activeGroup) return null;
    const summary =
      activeGroup.variants.find((v: any) => v.sku === activeSku) || activeGroup.primary;
    const detail = (groupDetailRows || []).find((d: any) => d.sku === summary.sku);
    if (!detail) {
      return {
        ...summary,
        galleryImages: summary.image
          ? [{ url: summary.image, kind: "photo", alt: summary.name, isPrimary: true, order: 0 }]
          : [],
        galleryClips: [],
        detailSections: [],
        specifications: [],
      };
    }
    return { ...summary, ...detail };
  }, [activeGroup, activeSku, groupDetailRows]);

  // Notify parent when toggling between embedded catalog grid and full detail view
  const isDetailView = Boolean(activeVariant && !openedAppFromList);
  useEffect(() => {
    onDetailModeChange?.(isDetailView);
  }, [isDetailView, onDetailModeChange]);

  // Once full gallery arrives for the active SKU, select its first front cutout (once per SKU)
  useEffect(() => {
    if (!activeVariant || !groupDetailRows) return;
    const skuKey = activeVariant.sku;
    if (galleryInitializedForSkuRef.current === skuKey) return;
    const detailHit = groupDetailRows.find((d: any) => d.sku === skuKey);
    if (!detailHit) return;
    galleryInitializedForSkuRef.current = skuKey;
    setGalleryIndex(findInitialGalleryIndex(activeVariant));
  }, [activeVariant, groupDetailRows]);

  const openVariant = (groupId: string, variant: any, replaceHistory = false) => {
    listScrollYRef.current = window.scrollY;
    setActiveGroupId(groupId);
    setActiveSku(variant.sku);
    galleryInitializedForSkuRef.current = "";
    const def = getDefaultOption(variant.options);
    if (def) {
      setSelectedMonths(def.months);
      setSelectedCycle(cleanLabel(def.careCycle) || "-");
      setSelectedType(cleanLabel(def.careType));
    }
    setGalleryIndex(0);
    setShowAllDetails(false);
    setCalcOpen(false);
    setDraftCardKey(variant.repCardKey || "none");
    setDraftTierIdx(0);
    setDraftAutoPayOk(true);
    setAppliedCardKey(null);
    setAppliedMinSpend(null);
    setCalcNotice(null);
    const detailUrl = `${window.location.pathname}?model=${encodeURIComponent(variant.sku)}`;
    const nextState = { hwlg: "detail", groupId, sku: variant.sku };
    if (replaceHistory) {
      window.history.replaceState(nextState, "", detailUrl);
    } else {
      window.history.pushState(nextState, "", detailUrl);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const closeDetailToList = () => {
    if (window.history.state?.hwlg === "detail") {
      window.history.back();
      return;
    }
    const savedY = listScrollYRef.current;
    setActiveGroupId(null);
    setActiveSku(null);
    galleryInitializedForSkuRef.current = "";
    window.history.replaceState({ hwlg: "list" }, "", buildCleanListUrl());
    requestAnimationFrame(() => {
      window.scrollTo({ top: savedY, behavior: "instant" as ScrollBehavior });
    });
  };

  const resetToListClean = () => {
    setActiveGroupId(null);
    setActiveSku(null);
    galleryInitializedForSkuRef.current = "";
    const cleanListUrl = buildCleanListUrl();
    if (
      window.history.state?.hwlg === "detail" ||
      new URLSearchParams(window.location.search).has("model")
    ) {
      window.history.replaceState({ hwlg: "list" }, "", cleanListUrl);
    }
  };

  const handleSelectColorVariant = (variant: any) => {
    setActiveSku(variant.sku);
    galleryInitializedForSkuRef.current = "";
    setGalleryIndex(0);
    setShowAllDetails(false);
    if (window.history.state?.hwlg === "detail" && activeGroupId) {
      window.history.replaceState(
        { hwlg: "detail", groupId: activeGroupId, sku: variant.sku },
        "",
        `${window.location.pathname}?model=${encodeURIComponent(variant.sku)}`
      );
    }
    const exact = variant.options.find(
      (o: any) =>
        o.months === selectedMonths &&
        (cleanLabel(o.careCycle) || "-") === selectedCycle &&
        cleanLabel(o.careType) === selectedType
    );
    if (!exact) {
      const def = getDefaultOption(variant.options);
      if (def) {
        setSelectedMonths(def.months);
        setSelectedCycle(cleanLabel(def.careCycle) || "-");
        setSelectedType(cleanLabel(def.careType));
      }
    }
  };

  const availableMonths = useMemo(() => {
    if (!activeVariant) return [] as OfficialContractMonths[];
    const set = new Set<OfficialContractMonths>(activeVariant.options.map((o: any) => o.months));
    return [60, 72].filter((m) => set.has(m as OfficialContractMonths)) as OfficialContractMonths[];
  }, [activeVariant]);

  const availableCycles = useMemo(() => {
    if (!activeVariant) return [] as string[];
    const set = new Set<string>(
      activeVariant.options
        .filter((o: any) => o.months === selectedMonths)
        .map((o: any) => cleanLabel(o.careCycle) || "-")
    );
    return Array.from(set);
  }, [activeVariant, selectedMonths]);

  const availableTypes = useMemo(() => {
    if (!activeVariant) return [] as string[];
    const set = new Set<string>(
      activeVariant.options
        .filter(
          (o: any) =>
            o.months === selectedMonths && (cleanLabel(o.careCycle) || "-") === selectedCycle
        )
        .map((o: any) => cleanLabel(o.careType))
        .filter(Boolean)
    );
    return Array.from(set);
  }, [activeVariant, selectedMonths, selectedCycle]);

  const activeOption = useMemo(() => {
    if (!activeVariant) return null;
    return (
      activeVariant.options.find(
        (o: any) =>
          o.months === selectedMonths &&
          (cleanLabel(o.careCycle) || "-") === selectedCycle &&
          (availableTypes.length === 0 || cleanLabel(o.careType) === selectedType)
      ) || getDefaultOption(activeVariant.options)
    );
  }, [activeVariant, selectedMonths, selectedCycle, selectedType, availableTypes]);

  // Helper: check if an option dimension is popular (strictly scoped to current parent selection)
  const isMonthPopular = (m: OfficialContractMonths) =>
    Boolean(activeVariant?.options?.some((o: any) => o.months === m && o.isPopular));
  const isCyclePopular = (cyc: string) =>
    Boolean(
      activeVariant?.options?.some(
        (o: any) => o.months === selectedMonths && (cleanLabel(o.careCycle) || "-") === cyc && o.isPopular
      )
    );
  const isTypePopular = (tp: string) =>
    Boolean(
      activeVariant?.options?.some(
        (o: any) =>
          o.months === selectedMonths &&
          (cleanLabel(o.careCycle) || "-") === selectedCycle &&
          cleanLabel(o.careType) === tp &&
          o.isPopular
      )
    );

  // Representative Card Quote + Calculator Draft Quote + Applied Personal Quote
  const calcBundle = useMemo(() => {
    if (!activeVariant || !activeOption) return null;
    const months: OfficialContractMonths = activeOption.months === 60 ? 60 : 72;

    // 대표 카드 검증: 제품 지정 카드 우선, 미지정 시 현재 유효한 대표 후보 카드 정책 자동 적용 (확인 중 노출 제거)
    const fallbackRepCard =
      cards.find((c: any) => c.isRepresentativeEligible && c.tiers?.length > 0) ||
      cards.find((c: any) => c.tiers?.length > 0) ||
      null;
    const ownRepCardDoc = activeVariant.repCardKey
      ? cards.find((c: any) => c.cardKey === activeVariant.repCardKey)
      : null;
    const repCardDoc =
      ownRepCardDoc && ownRepCardDoc.tiers?.length > 0 ? ownRepCardDoc : fallbackRepCard;

    const sortedRepTiers = repCardDoc
      ? [...(repCardDoc.tiers || [])].sort((a: any, b: any) => a.minSpend - b.minSpend)
      : [];
    const matchedOwnTier =
      ownRepCardDoc && activeVariant.repCardMinSpend
        ? ownRepCardDoc.tiers.find(
            (t: any) =>
              t.minSpend === activeVariant.repCardMinSpend &&
              t.totalDiscount === activeVariant.repCardDiscount
          )
        : null;
    const repTier = matchedOwnTier || sortedRepTiers[0] || null;

    const hasVerifiedRep = Boolean(repCardDoc && repTier && repTier.totalDiscount > 0);
    const effectiveRepMinSpend = repTier?.minSpend ?? 0;
    const effectiveRepDiscount = repTier?.totalDiscount ?? 0;
    const repPeriods = hasVerifiedRep
      ? tierToDiscountPeriods(repTier as OfficialCardTier, repCardDoc.validityYears, months)
      : [];
    const repQuote = buildOfficialQuote(activeOption.normalMonthly, months, repPeriods);

    const compare = compareOfficialTotals(
      activeVariant.purchaseMaxBenefit ?? null,
      repQuote.contractTotal,
      hasVerifiedRep ? repQuote.netTotal : repQuote.contractTotal
    );

    // Draft Calculator Quote
    const draftCardDoc =
      draftCardKey !== "none" ? cards.find((c: any) => c.cardKey === draftCardKey) || null : null;
    const draftTier =
      draftCardDoc && draftTierIdx >= 0 && draftAutoPayOk
        ? draftCardDoc.tiers[draftTierIdx] || null
        : null;
    const draftPeriods =
      draftCardDoc && draftTier
        ? tierToDiscountPeriods(draftTier as OfficialCardTier, draftCardDoc.validityYears, months)
        : [];
    const draftQuote = buildOfficialQuote(activeOption.normalMonthly, months, draftPeriods);

    // Applied Personal Quote (used in application modal & badge)
    const appliedCardDoc = appliedCardKey
      ? cards.find((c: any) => c.cardKey === appliedCardKey) || null
      : null;
    const appliedTier =
      appliedCardDoc && appliedMinSpend !== null
        ? appliedCardDoc.tiers.find((t: any) => t.minSpend === appliedMinSpend) || null
        : null;
    const appliedPeriods =
      appliedCardDoc && appliedTier
        ? tierToDiscountPeriods(appliedTier as OfficialCardTier, appliedCardDoc.validityYears, months)
        : [];
    const appliedQuote = buildOfficialQuote(activeOption.normalMonthly, months, appliedPeriods);

    return {
      months,
      repCardDoc: hasVerifiedRep ? repCardDoc : null,
      effectiveRepMinSpend,
      effectiveRepDiscount,
      repQuote,
      compare,
      draftCardDoc,
      draftTier,
      draftQuote,
      appliedCardDoc,
      appliedTier,
      appliedQuote,
    };
  }, [
    activeVariant,
    activeOption,
    cards,
    draftCardKey,
    draftTierIdx,
    draftAutoPayOk,
    appliedCardKey,
    appliedMinSpend,
  ]);

  const galleryItems = activeVariant?.galleryImages || [];
  const activeClip = useMemo(() => {
    if (!activeVariant?.galleryClips?.length) return null;
    return activeVariant.galleryClips.find((c: any) => c.index === galleryIndex) || null;
  }, [activeVariant, galleryIndex]);

  const handleApplyCalculator = () => {
    if (!calcBundle) return;
    if (calcBundle.draftCardDoc && calcBundle.draftTier && draftAutoPayOk) {
      setAppliedCardKey(calcBundle.draftCardDoc.cardKey);
      setAppliedMinSpend(calcBundle.draftTier.minSpend);
      setCalcNotice("내 카드 예상가를 신청 정보에 반영했습니다.");
    } else {
      setAppliedCardKey(null);
      setAppliedMinSpend(null);
      setCalcNotice("카드 없이 효원 할인가(계약 월액)로 계산했습니다.");
    }
    setCalcOpen(false);
    setTimeout(() => setCalcNotice(null), 3500);
  };

  const initApplicantFieldsForOpen = (session: VerifiedMemberSession) => {
    if (session.isGuest) {
      setAppEditName("");
      setAppEditGender("여성");
      setAppEditBirth("");
      setAppEditPhone(formatPhoneNumber(session.phone || ""));
      setAppEditZipcode("");
      setAppEditAddress("");
      setAppEditDetail("");
      setRecvName("");
      setRecvPhone(formatPhoneNumber(session.phone || ""));
      setRecvZipcode("");
      setRecvAddress("");
      setRecvDetail("");
      return;
    }
    setRecvName(session.name);
    setRecvPhone(session.phone);
    setRecvZipcode("");
    setRecvAddress(session.address);
    setRecvDetail(session.detailAddress);
  };

  const handleOpenApplication = () => {
    if (!memberSession) {
      setGateStep("verify");
      return;
    }
    setOpenedAppFromList(false);
    reqKeyRef.current = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    initApplicantFieldsForOpen(memberSession);
    setSameAsContractor(true);
    setEditingApplicant(false);
    setAppAgree(false);
    setAppConsentOpen(false);
    setSubmitReceipt(null);
    setAppModalOpen(true);
    pushModalHistory("app");
  };

  const handleQuickApplyFromList = (groupId: string, variant: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!memberSession) {
      setGateStep("verify");
      return;
    }
    listScrollYRef.current = window.scrollY;
    setActiveGroupId(groupId);
    setActiveSku(variant.sku);
    const def = getDefaultOption(variant.options);
    if (def) {
      setSelectedMonths(def.months);
      setSelectedCycle(cleanLabel(def.careCycle) || "-");
      setSelectedType(cleanLabel(def.careType));
    }
    setAppliedCardKey(null);
    setAppliedMinSpend(null);
    setOpenedAppFromList(true);
    reqKeyRef.current = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    initApplicantFieldsForOpen(memberSession);
    setSameAsContractor(true);
    setEditingApplicant(false);
    setAppAgree(false);
    setAppConsentOpen(false);
    setSubmitReceipt(null);
    setAppModalOpen(true);
    pushModalHistory("app");
  };

  const handleCloseAppModal = () => {
    setAppModalOpen(false);
    setEditingApplicant(false);
    popModalHistoryIfActive("app");
    if (openedAppFromList) {
      const savedY = listScrollYRef.current;
      setOpenedAppFromList(false);
      setActiveGroupId(null);
      setActiveSku(null);
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedY, behavior: "instant" as ScrollBehavior });
      });
    }
  };

  const handleSubmitApp = async (applyType: "consult" | "direct") => {
    if (!activeVariant || !activeOption || !calcBundle || !memberSession) return;
    const isGuestSession = Boolean(memberSession.isGuest);
    if (!isGuestSession && editingApplicant) {
      alert("수정 중인 신청자 정보를 먼저 저장해 주세요.");
      return;
    }
    if (!appAgree) {
      alert("필수 서비스 신청 및 개인정보 제공에 동의해 주세요.");
      return;
    }

    let effApplicantName = memberSession.name.trim();
    let effApplicantPhone = memberSession.phone.trim();
    let effApplicantGender = memberSession.gender || undefined;
    let effApplicantBirth = memberSession.birth || undefined;
    let effApplicantBaseAddr = memberSession.address.trim();
    let effApplicantDetailAddr = memberSession.detailAddress.trim();

    if (isGuestSession) {
      effApplicantName = appEditName.trim();
      effApplicantPhone = appEditPhone.trim();
      effApplicantGender = appEditGender || undefined;
      effApplicantBirth = appEditBirth.trim();
      effApplicantBaseAddr = appEditZipcode
        ? `[${appEditZipcode}] ${appEditAddress.trim()}`
        : appEditAddress.trim();
      effApplicantDetailAddr = appEditDetail.trim();

      if (!effApplicantName || effApplicantName === "비회원") {
        alert("신청자 성명을 직접 입력해 주세요. ('비회원'으로는 신청할 수 없습니다.)");
        return;
      }
      if (!effApplicantBirth) {
        alert("신청자 생년월일을 입력해 주세요.");
        return;
      }
      if (!effApplicantPhone || effApplicantPhone.replace(/\D/g, "").length < 10) {
        alert("신청자 휴대폰 번호를 정확히 입력해 주세요.");
        return;
      }
      if (!appEditAddress.trim()) {
        alert("주소 검색 버튼으로 계약자 기본 주소를 선택해 주세요.");
        return;
      }
      if (!effApplicantDetailAddr) {
        alert("계약자 상세 주소를 입력해 주세요.");
        contractorDetailInputRef.current?.focus();
        return;
      }
    }

    if (!sameAsContractor) {
      if (!recvName.trim()) {
        alert("설치자(인수자) 이름을 입력해 주세요.");
        return;
      }
      if (!recvPhone.trim() || recvPhone.replace(/\D/g, "").length < 10) {
        alert("설치자(인수자) 휴대폰 번호를 정확히 입력해 주세요.");
        return;
      }
      if (!recvAddress.trim()) {
        alert("주소 검색 버튼으로 배송 기본 주소를 선택해 주세요.");
        return;
      }
      if (!recvDetail.trim()) {
        alert("상세 주소를 입력해 주세요.");
        recvDetailInputRef.current?.focus();
        return;
      }
    }
    const baseDeliveryAddr = sameAsContractor
      ? effApplicantBaseAddr
      : `${recvZipcode ? `[${recvZipcode}] ` : ""}${recvAddress.trim()}`.trim();
    const detailDeliveryAddr = sameAsContractor
      ? effApplicantDetailAddr
      : recvDetail.trim();
    const finalAddress = `${baseDeliveryAddr} ${detailDeliveryAddr}`.trim();
    if (!finalAddress) {
      alert("배송지 주소를 입력해 주세요.");
      return;
    }

    setSubmitting(true);
    setSubmittingType(applyType);
    try {
      const res = await submitApplication({
        requestKey: reqKeyRef.current,
        isDevMock: memberSession.isDevMock,
        sku: activeVariant.sku,
        months: activeOption.months,
        careCycle: cleanLabel(activeOption.careCycle) || "-",
        careType: cleanLabel(activeOption.careType),
        expectedHyowonMonthly: calcBundle.repQuote.hyowonFee,
        selectedCardKey: appliedCardKey || undefined,
        selectedMinSpend: appliedMinSpend ?? undefined,
        applicantName: effApplicantName,
        applicantPhone: effApplicantPhone,
        applicantGender: effApplicantGender,
        applicantBirth: effApplicantBirth,
        contractorAddress: `${effApplicantBaseAddr} ${effApplicantDetailAddr}`.trim(),
        sameAsContractor,
        recipientName: sameAsContractor ? effApplicantName : recvName.trim(),
        recipientPhone: sameAsContractor ? effApplicantPhone : recvPhone.trim(),
        deliveryBaseAddress: baseDeliveryAddr,
        deliveryDetailAddress: detailDeliveryAddr,
        deliveryAddress: finalAddress,
        deliveryRequest: deliveryRequest.slice(0, 50),
        oldAppliancePickup,
        applyType,
        loginMemberType: memberSession.memberType || (memberSession.isGuest ? "guest" : "admin_member"),
        consentVersion: CONSENT_VERSION,
        ...getInquiryAttribution(),
      });

      setReceiptCopied(false);
      setSubmitReceipt({
        receiptNo: res.receiptNo,
        applyType,
        hyowonMonthly: calcBundle.repQuote.hyowonFee,
        normalMonthly: calcBundle.repQuote.normalMonthly,
        contractTotal: calcBundle.repQuote.contractTotal,
        months: activeOption.months,
        careCycle: cleanLabel(activeOption.careCycle) || "-",
        careType: cleanLabel(activeOption.careType),
        colorName: activeVariant.colorName || "",
        thumbnail: getCutoutThumbUrl(activeVariant),
        productName: activeVariant.name,
        sku: activeVariant.sku,
        sameAsContractor,
        recipientName: sameAsContractor ? effApplicantName : recvName.trim(),
        recipientPhone: sameAsContractor ? effApplicantPhone : recvPhone.trim(),
        deliveryAddress: finalAddress,
        oldAppliancePickup,
        selectedCardLabel:
          appliedCardKey && calcBundle.appliedCardDoc && calcBundle.appliedTier
            ? `${calcBundle.appliedCardDoc.cardCompany} ${calcBundle.appliedCardDoc.cardName}`
            : undefined,
        selectedCardEstFirstMonth:
          appliedCardKey && calcBundle.appliedCardDoc && calcBundle.appliedTier
            ? calcBundle.appliedQuote.firstMonthNet
            : undefined,
      });
    } catch (err: any) {
      alert(err?.message || "신청 접수 중 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
      setSubmittingType(null);
    }
  };

  // =========================================================================
  // Screen 1: Member Verification Gate (Dev Mock clearly marked!)
  // =========================================================================
  if (!memberSession) {
    return (
      <div className="min-h-screen bg-[#f5f6f4] flex items-center justify-center p-4">
        <div className="bg-white rounded-[20px] max-w-md w-full p-6 sm:p-8 shadow-xl border border-[#e6eae5] space-y-5">
          <div className="flex items-center justify-center pb-3 border-b border-[#eff2ee]">
            <LgSubscribeHyowonLogo />
          </div>

          {gateStep === "verify" ? (
            <div className="space-y-4">
              <div>
                <h1 className="text-[20px] font-bold text-[#1f2421]">효원상조 회원이신가요?</h1>
                <p className="text-[13px] text-[#666e69] mt-1">가입하신 이름과 휴대폰 번호를 입력해 주세요.</p>
              </div>
              <input
                value={gateName}
                onChange={(e) => {
                  setGateName(e.target.value);
                  if (gateError) setGateError(null);
                }}
                placeholder="이름 (예: 홍길동 / 비회원)"
                className="w-full px-3.5 py-2.5 border border-[#d6dcd7] rounded-[10px] text-[14px]"
              />
              <input
                value={gatePhone}
                onChange={(e) => {
                  setGatePhone(formatPhoneNumber(e.target.value));
                  if (gateError) setGateError(null);
                }}
                inputMode="numeric"
                maxLength={13}
                placeholder="휴대폰 번호 (예: 010-1234-5678)"
                className="w-full px-3.5 py-2.5 border border-[#d6dcd7] rounded-[10px] text-[14px]"
              />
              <label className="flex items-start gap-2 text-[12px] text-[#4c544f] cursor-pointer">
                <input
                  type="checkbox"
                  checked={gateLookupAgree}
                  onChange={(e) => setGateLookupAgree(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  [필수]{" "}
                  {gateName.trim() === "비회원"
                    ? "비회원 이용 및 안내를 위한 휴대폰 번호 확인에 동의합니다."
                    : "회원 혜택 자격 확인을 위한 성명·휴대폰 번호 조회에 동의합니다."}
                </span>
              </label>
              {gateError && <p className="text-[12px] text-[#c0392b] font-semibold">{gateError}</p>}
              <button
                type="button"
                disabled={gateChecking}
                onClick={async () => {
                  const trimmedName = gateName.trim();
                  const isGuestLogin = trimmedName === "비회원";
                  if (!trimmedName) {
                    setGateError("이름을 입력해 주세요. (비회원 이용 시 '비회원' 입력)");
                    return;
                  }
                  if (gatePhone.replace(/\D/g, "").length < 10) {
                    setGateError("휴대폰 번호를 정확히 입력해 주세요.");
                    return;
                  }
                  if (!gateLookupAgree) {
                    setGateError("조회용 필수 동의에 체크해 주세요.");
                    return;
                  }
                  setGateError(null);
                  if (isGuestLogin) {
                    // 비회원 로그인: 효원전산/어드민 조회 없이 즉시 입장하며, 실제 신청자 정보는 신청 모달에서 직접 입력받습니다.
                    setMemberSession({
                      name: "비회원",
                      phone: gatePhone.trim(),
                      gender: "",
                      birth: "",
                      address: "",
                      detailAddress: "",
                      consentVersion: CONSENT_VERSION,
                      isDevMock: true,
                      isGuest: true,
                      memberType: "guest",
                    });
                    return;
                  }
                  setGateChecking(true);
                  try {
                    const result: any = await convex.query(catalogApi.verifyMemberEligibility, {
                      name: trimmedName,
                      phone: gatePhone.trim(),
                    });
                    if (!result?.ok || !result.matchType) {
                      setGateError(
                        "등록된 효원상조/어드민 회원 정보를 찾을 수 없습니다. 성함과 휴대폰 번호를 다시 확인해 주세요."
                      );
                      return;
                    }
                    setGateMatchedType(
                      result.matchType === "hyowon_member" ? "hyowon_member" : "admin_member"
                    );
                    if (result.prefill) {
                      if (result.prefill.gender === "남성" || result.prefill.gender === "여성") {
                        setGateGender(result.prefill.gender);
                      }
                      if (result.prefill.birth) {
                        setGateBirth(formatBirthHyphen(result.prefill.birth));
                      }
                      if (result.prefill.address) {
                        const zipMatch = result.prefill.address.match(/^\[(\d{5})\]\s*(.*)$/);
                        setGateZipcode(zipMatch ? zipMatch[1] : "");
                        setGateAddress(zipMatch ? zipMatch[2] : result.prefill.address);
                      }
                      if (result.prefill.detailAddress) {
                        setGateDetailAddress(result.prefill.detailAddress);
                      }
                    }
                    setGateStep("info");
                  } catch (err: any) {
                    setGateError(err?.message || "회원 확인 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
                  } finally {
                    setGateChecking(false);
                  }
                }}
                className="w-full py-3 rounded-[10px] bg-[#1f2421] text-white font-bold text-[14px] cursor-pointer hover:bg-[#333b36] disabled:opacity-60 disabled:cursor-wait"
              >
                {gateChecking
                  ? "회원 정보 확인 중..."
                  : gateName.trim() === "비회원"
                    ? "비회원으로 둘러보기"
                    : "회원 확인하기"}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <h1 className="text-[20px] font-bold text-[#1f2421]">
                  LG 가전구독 혜택을 이용할 정보를 확인해 주세요.
                </h1>
                <p className="text-[12.5px] text-[#666e69] mt-1">
                  본인 확인: {gateName} ({gatePhone})
                </p>
              </div>
              <div className="grid grid-cols-[110px_1fr] gap-2.5">
                <select
                  value={gateGender}
                  onChange={(e) => setGateGender(e.target.value)}
                  className="px-3 py-2.5 border border-[#d6dcd7] rounded-[10px] text-[14px] bg-white"
                  aria-label="성별"
                >
                  <option value="여성">여성</option>
                  <option value="남성">남성</option>
                </select>
                <input
                  value={gateBirth}
                  onChange={(e) => setGateBirth(formatBirthHyphen(e.target.value))}
                  inputMode="numeric"
                  placeholder="생년월일 (예: 1988-06-12)"
                  maxLength={10}
                  className="w-full px-3.5 py-2.5 border border-[#d6dcd7] rounded-[10px] text-[14px]"
                />
              </div>
              <div className="space-y-2.5">
                <div className="flex gap-2">
                  <input
                    value={gateAddress}
                    readOnly
                    onClick={() => openPostcode("gate")}
                    placeholder="주소 검색으로 기본 주소를 선택해 주세요"
                    className="flex-1 min-w-0 px-3.5 py-2.5 border border-[#d6dcd7] bg-[#f8f9f8] rounded-[10px] text-[14px] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => openPostcode("gate")}
                    className="px-3.5 py-2.5 rounded-[10px] bg-[#1f2421] text-white text-[13px] font-bold hover:bg-[#333b36] shrink-0 cursor-pointer flex items-center gap-1"
                  >
                    <Search className="w-3.5 h-3.5" />
                    주소 검색
                  </button>
                </div>
                {gateZipcode && (
                  <p className="text-[11.5px] text-[#666e69] px-1">우편번호: {gateZipcode}</p>
                )}
                <input
                  ref={gateDetailInputRef}
                  value={gateDetailAddress}
                  onChange={(e) => setGateDetailAddress(e.target.value)}
                  placeholder="상세 주소 입력 (동·호수 등)"
                  className="w-full px-3.5 py-2.5 border border-[#d6dcd7] rounded-[10px] text-[14px]"
                />
              </div>
              <label className="flex items-start gap-2 text-[12px] text-[#4c544f] cursor-pointer">
                <input
                  type="checkbox"
                  checked={gateProvideAgree}
                  onChange={(e) => setGateProvideAgree(e.target.checked)}
                  className="mt-0.5"
                />
                <span>[필수] 제휴 혜택 이용 및 신청 안내를 위한 개인정보 제공에 동의합니다.</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  if (!gateProvideAgree || !gateAddress.trim()) {
                    setGateError("필수 제공 동의와 기본 주소를 입력해 주세요.");
                    return;
                  }
                  if (!gateDetailAddress.trim()) {
                    setGateError("상세 주소를 입력해 주세요.");
                    gateDetailInputRef.current?.focus();
                    return;
                  }
                  if (!gateBirth.trim()) {
                    setGateError("생년월일을 입력해 주세요.");
                    return;
                  }
                  setMemberSession({
                    name: gateName.trim(),
                    phone: gatePhone.trim(),
                    gender: gateGender,
                    birth: gateBirth.trim(),
                    address: gateZipcode ? `[${gateZipcode}] ${gateAddress.trim()}` : gateAddress.trim(),
                    detailAddress: gateDetailAddress.trim(),
                    consentVersion: CONSENT_VERSION,
                    isDevMock: false,
                    isGuest: false,
                    memberType: gateMatchedType || "admin_member",
                  });
                }}
                className="w-full py-3 rounded-[10px] bg-[#da0f47] text-white font-bold text-[14px] cursor-pointer"
              >
                할인 제품 보러 가기
              </button>
              {gateError && <p className="text-[12px] text-[#c0392b] font-semibold">{gateError}</p>}
            </div>
          )}
        </div>
        <DaumPostcodeModal
          open={postcodeTarget === "gate"}
          onClose={closePostcode}
          onSelect={handleSelectPostcode}
        />
      </div>
    );
  }

  // =========================================================================
  // Main Member Layout (Catalog & Original-Spec Detail)
  // =========================================================================
  return (
    <div className={embedded && !isDetailView ? "bg-white text-[#1a1d1f]" : "min-h-screen bg-white text-[#1a1d1f] pb-24"}>
      {/* Header */}
      {(!embedded || isDetailView) && (
      <header className="sticky top-0 z-40 bg-white border-b border-[#f0f1f0]">
        <div className="max-w-[1380px] mx-auto px-3.5 sm:px-6 h-[60px] sm:h-[64px] flex items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => {
              resetToListClean();
              setOnlyFavorites(false);
            }}
            className="flex items-center gap-1.5 sm:gap-2.5 cursor-pointer shrink-0"
          >
            {customLogo || <LgSubscribeHyowonLogo compact />}
          </button>

          <nav className="flex items-center gap-2.5 sm:gap-6 text-[12px] sm:text-[13px] font-semibold text-[#222] shrink-0">
            <button
              type="button"
              onClick={openCardGuide}
              className="inline-flex items-center gap-1.5 hover:text-[#da0f47] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <CreditCard className="w-4 h-4 text-[#444] shrink-0" />
              <span className="hidden sm:inline">제휴카드 안내</span>
            </button>

            <button
              type="button"
              onClick={() => {
                resetToListClean();
                setOnlyFavorites((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                onlyFavorites ? "text-[#da0f47]" : "hover:text-[#da0f47]"
              }`}
            >
              <Heart className={`w-4 h-4 shrink-0 ${onlyFavorites ? "fill-[#da0f47] text-[#da0f47]" : "text-[#444]"}`} />
              <span className="hidden sm:inline">관심 제품</span>
              {favorites.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#da0f47] text-white text-[10px] leading-none font-bold">
                  {favorites.length}
                </span>
              )}
            </button>

            {!skipGate && (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setMemberMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 sm:gap-1.5 hover:text-[#da0f47] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <User className="w-4 h-4 text-[#444] shrink-0" />
                <span className="whitespace-nowrap">
                  {memberSession.isGuest
                    ? "비회원"
                    : memberSession.isDevMock
                      ? "체험 회원"
                      : "인증 완료"}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#777] shrink-0" />
              </button>
              {memberMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMemberMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-48 rounded-[12px] bg-white border border-[#e6e8e6] shadow-lg z-50 py-1.5 text-[12.5px]">
                    <div className="px-3.5 py-2 border-b border-[#f0f2f0]">
                      <div className="font-bold text-[#111] flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#295e52]" />
                        {memberSession.name}
                      </div>
                      <div className="text-[11px] text-[#777] mt-0.5">
                        {memberSession.isGuest
                          ? "비회원 로그인 중"
                          : memberSession.memberType === "admin_member"
                            ? "효원 어드민 회원 인증 완료"
                            : "효원상조 회원 인증 완료"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMemberMenuOpen(false);
                        setMemberSession(null);
                        setGateStep("verify");
                        setGateName("");
                        setGatePhone("");
                        setGateLookupAgree(false);
                        setGateMatchedType(null);
                        setGateError(null);
                      }}
                      className="w-full px-3.5 py-2 text-left text-[#c0392b] font-semibold hover:bg-[#faf5f5] flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" /> 로그아웃
                    </button>
                  </div>
                </>
              )}
            </div>
            )}
          </nav>
        </div>
      </header>
      )}

      {/* Catalog List View */}
      {!activeVariant || openedAppFromList ? (
        <main className={embedded ? "max-w-[1380px] mx-auto px-4 sm:px-6 pt-10 pb-14 space-y-8" : "max-w-[1380px] mx-auto px-4 sm:px-6 pt-3 pb-10 space-y-8"}>
          {/* Hero Banner Carousel */}
          {!embedded && (
          <section className={`relative rounded-[16px] overflow-hidden bg-gradient-to-r ${heroSlides[heroIndex].bg} min-h-[220px] sm:min-h-[300px] lg:min-h-[340px] flex items-center`}>
            <img
              src={heroSlides[heroIndex].image}
              alt={heroSlides[heroIndex].title}
              decoding="sync"
              fetchPriority={heroIndex === 0 ? "high" : undefined}
              className="absolute inset-0 w-full h-full object-cover object-right"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#f3e8ec]/95 via-[#f3e8ec]/75 to-transparent sm:w-[62%]" />
            <div className="relative z-10 px-6 sm:px-14 py-10 max-w-[540px] space-y-3 sm:space-y-4">
              <div className="text-[13px] sm:text-[15px] font-bold text-[#a50034]">
                {heroSlides[heroIndex].eyebrow}
              </div>
              <h1 className="text-[28px] sm:text-[42px] lg:text-[48px] font-black text-[#141414] leading-[1.12] tracking-tight">
                {heroSlides[heroIndex].title}
                <br />
                <span className="text-[#c00f45]">{heroSlides[heroIndex].highlight}</span>
              </h1>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={heroSlides[heroIndex].action}
                  className="px-6 py-2.5 rounded-full bg-[#1a1c1e] text-white text-[13px] font-bold hover:bg-[#333638] transition-colors cursor-pointer"
                >
                  {heroSlides[heroIndex].cta}
                </button>
              </div>
            </div>

            <div className="absolute right-4 bottom-4 sm:right-6 sm:bottom-5 z-10 inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-black/55 backdrop-blur-sm text-white text-[12px] font-bold">
              <button
                type="button"
                onClick={() => setHeroIndex((heroIndex - 1 + heroSlides.length) % heroSlides.length)}
                className="hover:opacity-75 cursor-pointer"
                aria-label="이전 배너"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="tracking-wider tabular-nums">
                {String(heroIndex + 1).padStart(2, "0")} <span className="opacity-50">/</span>{" "}
                {String(heroSlides.length).padStart(2, "0")}
              </span>
              <button
                type="button"
                onClick={() => setHeroIndex((heroIndex + 1) % heroSlides.length)}
                className="hover:opacity-75 cursor-pointer"
                aria-label="다음 배너"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
          )}

          {/* Circular Category Tabs — left & right arrows + generous padding to prevent clipping */}
          <section className="relative">
            {catScrollState.left && (
              <>
                <div className="hidden md:block pointer-events-none absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-white via-white/85 to-transparent z-10" />
                <button
                  type="button"
                  onClick={() => catScrollRef.current?.scrollBy({ left: -420, behavior: "smooth" })}
                  className="flex absolute left-1 top-[32px] z-20 w-9 h-9 rounded-full bg-white border border-[#e0e2e4] shadow-md items-center justify-center hover:bg-[#f6f7f8] cursor-pointer"
                  aria-label="이전 카테고리 보기"
                >
                  <ChevronLeft className="w-4 h-4 text-[#222]" />
                </button>
              </>
            )}

            <div
              ref={catScrollRef}
              onScroll={updateCatScrollState}
              className="flex items-start gap-4 sm:gap-6 overflow-x-auto p-2.5 px-11 md:px-12 scroll-smooth"
              style={{ scrollbarWidth: "none" }}
            >
              <button
                type="button"
                onClick={() => {
                  setCategoryKey("all");
                  setOnlyFavorites(false);
                }}
                className="flex flex-col items-center gap-2 shrink-0 cursor-pointer group"
              >
                <div
                  className={`w-[70px] h-[70px] sm:w-[80px] sm:h-[80px] rounded-full flex items-center justify-center transition-all ${
                    categoryKey === "all" && !onlyFavorites
                      ? "bg-[#1a1c1e] text-white ring-2 ring-[#1a1c1e] ring-offset-2"
                      : "bg-[#f4f5f6] text-[#333] group-hover:bg-[#eaeced]"
                  }`}
                >
                  <LayoutGrid className="w-6 h-6 sm:w-7 sm:h-7" strokeWidth={1.6} />
                </div>
                <span
                  className={`text-[12.5px] sm:text-[13px] whitespace-nowrap ${
                    categoryKey === "all" && !onlyFavorites
                      ? "font-bold text-[#111]"
                      : "font-medium text-[#555]"
                  }`}
                >
                  전체
                </span>
              </button>

              {categories.map((cat: any, catIdx: number) => {
                const active = categoryKey === cat.key && !onlyFavorites;
                const rawThumb = categoryThumbMap[cat.key];
                const thumb = rawThumb ? getOptimizedImageUrl(rawThumb, "thumb") : "";
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      setCategoryKey(cat.key);
                      setOnlyFavorites(false);
                    }}
                    className="flex flex-col items-center gap-2 shrink-0 cursor-pointer group"
                  >
                    <div
                      className={`w-[70px] h-[70px] sm:w-[80px] sm:h-[80px] rounded-full flex items-center justify-center overflow-hidden bg-[#f5f6f7] p-2.5 transition-all ${
                        active
                          ? "ring-2 ring-[#1a1c1e] ring-offset-2"
                          : "group-hover:bg-[#ebeded]"
                      }`}
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={cat.name}
                          width={80}
                          height={80}
                          referrerPolicy="no-referrer"
                          loading={catIdx < 8 ? "eager" : "lazy"}
                          decoding={catIdx < 8 ? "sync" : "async"}
                          fetchPriority={catIdx < 4 ? "high" : undefined}
                          onError={(e) => handleLgImageError(e, rawThumb)}
                          className="w-full h-full object-contain mix-blend-multiply"
                        />
                      ) : (
                        <span className="text-[24px]">{cat.icon}</span>
                      )}
                    </div>
                    <span
                      className={`text-[12.5px] sm:text-[13px] whitespace-nowrap ${
                        active ? "font-bold text-[#111]" : "font-medium text-[#555]"
                      }`}
                    >
                      {cat.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {catScrollState.right && (
              <>
                <div className="hidden md:block pointer-events-none absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-white via-white/85 to-transparent z-10" />
                <button
                  type="button"
                  onClick={() => catScrollRef.current?.scrollBy({ left: 420, behavior: "smooth" })}
                  className="flex absolute right-1 top-[32px] z-20 w-9 h-9 rounded-full bg-white border border-[#e0e2e4] shadow-md items-center justify-center hover:bg-[#f6f7f8] cursor-pointer"
                  aria-label="다음 카테고리 보기"
                >
                  <ChevronRight className="w-4 h-4 text-[#222]" />
                </button>
              </>
            )}
          </section>

          {/* Section Header + Search + Sort + LG Ranking Grid */}
          <section id="lg-official-grid" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-[22px] sm:text-[24px] font-black text-[#111] tracking-tight">
                  {onlyFavorites
                    ? "관심 제품"
                    : categoryKey === "all"
                      ? "가전구독 제품"
                      : categories.find((c: any) => c.key === categoryKey)?.name || "가전구독 제품"}
                </h2>
                <span className="text-[13px] text-[#888] font-medium">{groups.length}개</span>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-[240px]">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="제품명 또는 모델명 검색"
                    className="w-full pl-4 pr-9 py-2 text-[12.5px] bg-[#f5f6f7] border border-transparent focus:border-[#cfd4d8] focus:bg-white rounded-full outline-none"
                  />
                  <Search className="w-4 h-4 text-[#555] absolute right-3.5 top-1/2 -translate-y-1/2" />
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="px-3 py-2 text-[12.5px] font-semibold text-[#222] bg-white border border-transparent hover:border-[#e2e4e6] rounded-lg cursor-pointer outline-none"
                >
                  <option value="recommend">추천순</option>
                  <option value="price_asc">낮은 가격순</option>
                  <option value="price_desc">높은 가격순</option>
                  <option value="latest">최신 출시순</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-[#767676] relative">
              <div className="inline-flex items-center gap-1.5 shrink-0">
                <span>{todayKstLabel}</span>
                <button
                  type="button"
                  onClick={() => setBasisTooltipOpen((v) => !v)}
                  className="text-[#999] hover:text-[#333] cursor-pointer"
                  aria-label="가격 산출 기준 안내"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </button>
                {basisTooltipOpen && (
                  <div className="absolute left-0 top-6 z-20 max-w-xs p-3 rounded-[10px] bg-white border border-[#e0e2e4] shadow-lg text-[11.5px] text-[#444] leading-relaxed">
                    {hideDiscountPrice
                      ? "특별할인가 및 제휴카드 추가 할인금액은 상담 신청 시 입력하신 휴대폰 번호로 문자 링크를 보내드려 확인하실 수 있습니다."
                      : "효원상조 회원 전용가는 동일 옵션의 공홈 정상 월 구독료에서 10% 할인 후 100원 미만 절사 기준입니다. 제휴카드 청구할인은 별도 조건 충족 시 예상 금액입니다."}
                  </div>
                )}
              </div>
              <span className="hidden sm:inline text-[#d4d8dc]">|</span>
              <p className="inline-flex items-center gap-1.5 text-[12px] sm:text-[12.5px] text-[#5c6268] break-keep">
                <Info className="w-3.5 h-3.5 text-[#da0f47] shrink-0" />
                <span>
                  조회되는 제품은 LG전자 공식 홈페이지 기준 <strong className="font-semibold text-[#222]">베스트 구독 제품</strong>이며, 이 외 모델도 신청 가능합니다. 자세한 내용은 상담 시 안내해 드립니다.
                </span>
              </p>
            </div>

            {!catalog ? (
              <div className="border-t border-l border-[#e5e7e9] grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 bg-white">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="border-r border-b border-[#e5e7e9] p-5 space-y-4 animate-pulse">
                    <div className="h-[210px] rounded-[12px] bg-[#f3f4f5]" />
                    <div className="h-4 w-3/4 rounded bg-[#f0f1f2]" />
                    <div className="h-3 w-1/3 rounded bg-[#f3f4f5]" />
                    <div className="h-5 w-1/2 rounded bg-[#eceeef]" />
                  </div>
                ))}
              </div>
            ) : groups.length === 0 ? (
              <div className="py-20 text-center text-[#666e69] border border-[#e5e7e9]">
                <p className="font-bold text-[#1a1d1f]">
                  {onlyFavorites ? "관심 제품으로 담은 상품이 없습니다." : "등록된 노출 상품이 없습니다."}
                </p>
                <p className="text-[12.5px] mt-1">
                  {onlyFavorites
                    ? "상품 우측 상단의 하트를 눌러 관심 제품을 담아 보세요."
                    : "총괄어드민 > LG구독 제품관리(공홈)에서 '수동 갱신' 또는 '시안 샘플 불러오기'를 실행해 주세요."}
                </p>
              </div>
            ) : (
              <>
                <div className="border-t border-l border-[#e5e7e9] grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 bg-white">
                  {visibleGroups.map((g: any, idx: number) => {
                  const p = g.primary;
                  const def = getDefaultOption(p.options);
                  const repCardDoc = p.repCardKey
                    ? cards.find((c: any) => c.cardKey === p.repCardKey)
                    : null;
                  const repValid =
                    repCardDoc &&
                    repCardDoc.isRepresentativeEligible &&
                    p.repCardDiscount > 0;
                  const maxBenefit =
                    def && repValid
                      ? Math.max(0, def.hyowonMonthly - p.repCardDiscount)
                      : null;
                  const isFav = favorites.includes(g.groupId);
                  const cutoutImg = p.image ? getOptimizedImageUrl(p.image, "thumb") : "";
                  const cleanType = cleanLabel(def?.careType);
                  const cleanCycle = cleanLabel(def?.careCycle) || "-";

                  return (
                    <div
                      key={g.groupId}
                      onClick={() => openVariant(g.groupId, p)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") openVariant(g.groupId, p);
                      }}
                      className="group relative border-r border-b border-[#e5e7e9] bg-white hover:bg-[#fcfcfc] transition-colors cursor-pointer flex md:flex-col p-3.5 sm:p-5 gap-3.5 md:gap-0"
                    >
                      <span className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 w-[22px] h-[22px] md:w-[26px] md:h-[26px] bg-[#111] text-white text-[11.5px] md:text-[13px] font-bold flex items-center justify-center rounded-[2px] tabular-nums">
                        {idx + 1}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => toggleFavorite(g.groupId, e)}
                        className="hidden md:flex absolute top-4 right-4 z-10 w-8 h-8 rounded-full items-center justify-center hover:bg-[#f5f5f5] cursor-pointer"
                        aria-label="관심 제품 담기"
                      >
                        <Heart
                          className={`w-[18px] h-[18px] ${
                            isFav ? "fill-[#da0f47] text-[#da0f47]" : "text-[#767676]"
                          }`}
                          strokeWidth={1.7}
                        />
                      </button>

                      {/* Clean front product cutout thumbnail (smaller on mobile + quick-apply button underneath; bold on PC) */}
                      <div className="w-[100px] md:w-full shrink-0 flex flex-col items-center justify-center pt-2 md:pt-0 md:block">
                        <div className="w-[96px] h-[96px] md:w-[calc(100%+16px)] md:-mx-2 md:aspect-square bg-[#f7f8f9] md:bg-white rounded-[8px] md:rounded-none flex items-center justify-center overflow-hidden shrink-0 md:mt-1 md:mb-3">
                          {cutoutImg ? (
                            <img
                              src={cutoutImg}
                              alt={p.name}
                              width={96}
                              height={96}
                              referrerPolicy="no-referrer"
                              loading={idx < 10 ? "eager" : "lazy"}
                              decoding={idx < 10 ? "sync" : "async"}
                              fetchPriority={idx < 4 ? "high" : undefined}
                              onError={(e) => handleLgImageError(e, p.image)}
                              className="w-full h-full object-contain mix-blend-multiply scale-[1.06] md:scale-[1.14] md:group-hover:scale-[1.19] transition-transform duration-200"
                            />
                          ) : (
                            <span className="text-[11px] text-[#aaa]">이미지</span>
                          )}
                        </div>
                        {def && (
                          <button
                            type="button"
                            onClick={(e) => {
                              if (hideDiscountPrice && onRequestSpecialPrice) {
                                e.stopPropagation();
                                onRequestSpecialPrice({
                                  name: p.name,
                                  sku: p.sku,
                                  categoryName: p.categoryName,
                                  months: def.months,
                                  careCycle: cleanCycle,
                                  careType: cleanType,
                                });
                                return;
                              }
                              handleQuickApplyFromList(g.groupId, p, e);
                            }}
                            className="md:hidden mt-2.5 w-full py-1.5 px-1 rounded-full border border-[#e0e2e5] bg-white text-[#222] active:bg-[#da0f47] active:border-[#da0f47] active:text-white text-[11.5px] font-bold whitespace-nowrap transition-colors cursor-pointer"
                          >
                            {hideDiscountPrice ? "특별할인가 받기" : "구독 신청하기"}
                          </button>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col text-left">
                        <div className="flex items-center justify-between gap-2 min-h-[18px] mb-1">
                          <span className="text-[11.5px] font-semibold text-[#c00f45]">
                            {p.releaseYear ? `${p.releaseYear}년 출시` : ""}
                          </span>
                          {g.variants.length > 0 && (
                            <span className="flex items-center gap-1 shrink-0">
                              {g.variants.slice(0, 4).map((v: any) => (
                                <span
                                  key={v.sku}
                                  className="w-[11px] h-[11px] rounded-full border border-black/15"
                                  style={{ background: v.colorHex || "#d1d5db" }}
                                  title={v.colorName}
                                />
                              ))}
                            </span>
                          )}
                        </div>

                        <h3 className="text-[14.5px] md:text-[15px] font-bold text-[#111] leading-[1.35] line-clamp-2">
                          {p.name}
                        </h3>

                        <div className="text-[11.5px] text-[#888] mt-1 truncate">{p.sku}</div>

                        {def && (
                          <div className="text-[11px] text-[#999] mt-0.5 truncate">
                            {def.months === 60 ? "5년" : "6년"}
                            {cleanCycle !== "-" ? ` · ${cleanCycle}` : ""}
                            {cleanType ? ` · ${cleanType}` : ""}
                          </div>
                        )}

                        {def && (
                          hideDiscountPrice ? (
                            <div className="mt-auto pt-4 space-y-1.5">
                              <div className="text-[11.5px] text-[#888] flex items-center gap-1.5">
                                <span>일반회원가</span>
                                <span className="tabular-nums">월 {formatKrw(def.normalMonthly)}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#fdeef2] text-[#da0f47] text-[12px] md:text-[12.5px] font-extrabold tracking-tight">
                                  <Lock className="w-3 h-3 shrink-0" />
                                  특별할인가
                                </span>
                              </div>
                              <div className="text-[11.5px] font-medium text-[#5c6268] leading-snug break-keep">
                                상담 신청 시 문자로 할인가 링크 발송
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  if (onRequestSpecialPrice) {
                                    e.stopPropagation();
                                    onRequestSpecialPrice({
                                      name: p.name,
                                      sku: p.sku,
                                      categoryName: p.categoryName,
                                      months: def.months,
                                      careCycle: cleanCycle,
                                      careType: cleanType,
                                    });
                                    return;
                                  }
                                  handleQuickApplyFromList(g.groupId, p, e);
                                }}
                                className="hidden md:flex mt-2.5 w-full py-2 rounded-full border border-[#e0e2e5] bg-white text-[#222] hover:bg-[#da0f47] hover:border-[#da0f47] hover:text-white text-[12.5px] font-bold transition-colors cursor-pointer items-center justify-center gap-1.5"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                특별할인가 받기
                              </button>
                            </div>
                          ) : (
                          <div className="mt-auto pt-4 space-y-1">
                            <div className="text-[11.5px] text-[#999] flex items-center gap-1.5">
                              <span>일반회원가</span>
                              <span className="line-through">월 {formatKrw(def.normalMonthly)}</span>
                            </div>
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-[17px] md:text-[18px] font-extrabold text-[#da0f47] tracking-tight">
                                10%
                              </span>
                              <span className="text-[17px] md:text-[18px] font-extrabold text-[#111] tracking-tight">
                                월 {formatKrw(def.hyowonMonthly)}
                              </span>
                            </div>
                            {maxBenefit !== null ? (
                              <div className="text-[12.5px] font-bold text-[#111] flex items-center gap-1.5">
                                <span>최대혜택가</span>
                                <span className="text-[#c00f45]">월 {formatKrw(maxBenefit)}</span>
                              </div>
                            ) : (
                              <div className="text-[12px] font-medium text-[#666] flex items-center gap-1">
                                <span>제휴카드 할인가</span>
                                <span className="text-[#222] font-semibold inline-flex items-center gap-0.5">
                                  <Calculator className="w-3 h-3" /> 직접 계산
                                </span>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={(e) => handleQuickApplyFromList(g.groupId, p, e)}
                              className="hidden md:block mt-2.5 w-full py-2 rounded-full border border-[#e0e2e5] bg-white text-[#222] hover:bg-[#da0f47] hover:border-[#da0f47] hover:text-white text-[12.5px] font-bold transition-colors cursor-pointer"
                            >
                              구독 신청하기
                            </button>
                          </div>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
                </div>
                {groups.length > visibleCount && (
                  <div className="flex justify-center gap-2 pt-4">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + 24)}
                      className="px-7 py-2.5 rounded-full border border-[#d6d9dd] bg-white text-[13.5px] font-bold text-[#111] hover:bg-[#f6f7f8] cursor-pointer"
                    >
                      제품 더보기 ({visibleGroups.length} / {groups.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleCount(groups.length)}
                      className="px-5 py-2.5 rounded-full border border-transparent text-[13px] font-semibold text-[#666] hover:text-[#111] cursor-pointer"
                    >
                      전체 보기
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Bottom Quick Consultation Banner (product selection during consultation) */}
          {!embedded && (
          <section className="rounded-[20px] bg-[#f8f9fa] border border-[#e6e9ed] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <div className="text-[12px] font-bold text-[#da0f47]">
                원하시는 모델이 목록에 없으신가요?
              </div>
              <h3 className="text-[19px] sm:text-[21px] font-black text-[#111] tracking-tight break-keep">
                제품 선택은 상담 시 편하게 진행해 드립니다
              </h3>
              <p className="text-[13px] text-[#60676d] leading-relaxed break-keep">
                조회되는 베스트 구독 제품 외 LG전자 공식 홈페이지 모델도 신청 가능하며, 자세한 조건과 혜택은 상담 시 안내해 드립니다.
              </p>
            </div>
            <button
              type="button"
              onClick={openQuickConsult}
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#da0f47] hover:bg-[#b80c3b] text-white text-[14.5px] font-extrabold shadow-sm transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <PhoneCall className="w-4 h-4" />
              빠른 상담 신청하기
            </button>
          </section>
          )}
        </main>
      ) : (
        /* =================================================================
           Detail View — LG Official Wide Layout (max-w-1380px, white bg, 1:1 gallery)
           ================================================================= */
        <main className="bg-white min-h-screen pb-28">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 pt-5 pb-12 space-y-10">
            <button
              type="button"
              onClick={closeDetailToList}
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#555] hover:text-[#111] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" /> 제품 목록
            </button>

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_500px] xl:grid-cols-[minmax(0,1fr)_520px] gap-8 lg:gap-12 xl:gap-16 items-start">
              {/* Left Sticky Gallery — True 1:1 Square, interior first, cutout transparent on white */}
              <div className="lg:sticky lg:top-[84px] space-y-4">
                {(() => {
                  const activeItem = galleryItems[galleryIndex];
                  const activeIsScene = Boolean(
                    activeItem?.url && isInteriorImageUrl(activeItem.url, activeItem.kind)
                  );
                  return (
                    <div
                      className={`relative w-full max-w-[720px] mx-auto aspect-square rounded-[18px] flex items-center justify-center overflow-hidden group ${
                        activeIsScene || activeClip ? "bg-transparent" : "bg-white"
                      }`}
                    >
                      {activeClip ? (
                        <video
                          key={activeClip.url}
                          src={activeClip.url}
                          poster={activeClip.poster}
                          controls
                          playsInline
                          className="w-full h-full object-contain bg-black rounded-[18px]"
                        />
                      ) : activeItem?.url ? (
                        <img
                          src={getOptimizedImageUrl(activeItem.url, "full")}
                          alt={activeItem.alt || activeVariant.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => handleLgImageError(e, activeItem.url)}
                          className={
                            activeIsScene
                              ? "w-full h-full object-cover"
                              : "w-full h-full object-contain p-4 sm:p-8 mix-blend-multiply"
                          }
                        />
                      ) : (
                        <img
                          src={getCutoutThumbUrl(activeVariant)}
                          alt={activeVariant.name}
                          className="w-full h-full object-contain p-4 sm:p-8 mix-blend-multiply"
                        />
                      )}

                      {/* Top-right Heart */}
                      {activeGroup && (
                        <button
                          type="button"
                          onClick={(e) => toggleFavorite(activeGroup.groupId, e)}
                          className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white shadow-sm border border-black/5 flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
                          aria-label="관심 제품"
                        >
                          <Heart
                            className={`w-5 h-5 ${
                              favorites.includes(activeGroup.groupId)
                                ? "fill-[#da0f47] text-[#da0f47]"
                                : "text-[#333]"
                            }`}
                            strokeWidth={1.7}
                          />
                        </button>
                      )}

                      {/* Left/Right Soft Chevrons */}
                      {galleryItems.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setGalleryIndex(
                                (galleryIndex - 1 + galleryItems.length) % galleryItems.length
                              )
                            }
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 shadow-sm border border-black/5 flex items-center justify-center text-[#222] hover:bg-white cursor-pointer"
                            aria-label="이전 사진"
                          >
                            <ChevronLeft className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setGalleryIndex((galleryIndex + 1) % galleryItems.length)}
                            className="absolute right-3.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 shadow-sm border border-black/5 flex items-center justify-center text-[#222] hover:bg-white cursor-pointer"
                            aria-label="다음 사진"
                          >
                            <ChevronRight className="w-5 h-5" />
                          </button>
                        </>
                      )}

                      {/* Bottom-left Counter Pill */}
                      {galleryItems.length > 0 && (
                        <span className="absolute left-4 bottom-4 px-3 py-1 rounded-full bg-[#333]/80 text-white text-[12px] font-bold tabular-nums">
                          {groupDetailRows === undefined
                            ? "이미지 확인 중..."
                            : `${galleryIndex + 1} / ${galleryItems.length}`}
                        </span>
                      )}

                      {/* Bottom-right Zoom Circle Button */}
                      <button
                        type="button"
                        onClick={openLightbox}
                        className="absolute right-4 bottom-4 w-9 h-9 rounded-full bg-white shadow-sm border border-black/5 flex items-center justify-center text-[#333] hover:bg-[#fafafa] cursor-pointer"
                        aria-label="전체 사진 확대 보기"
                        title="전체 사진 확대 보기"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })()}

                {/* Thumbnail Strip: 1:1 square, cutout transparent on white */}
                {galleryItems.length > 1 && (
                  <div className="flex items-center justify-center gap-2.5 flex-wrap">
                    {(galleryItems.length > 6 ? galleryItems.slice(0, 5) : galleryItems).map(
                      (img: any, idx: number) => {
                        const hasClip = (activeVariant.galleryClips || []).some(
                          (c: any) => c.index === idx
                        );
                        const isScene = isInteriorImageUrl(img.url, img.kind);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setGalleryIndex(idx)}
                            className={`relative w-[68px] sm:w-[78px] aspect-square rounded-[12px] overflow-hidden bg-white border-2 transition-all cursor-pointer shrink-0 ${
                              galleryIndex === idx
                                ? "border-[#111]"
                                : "border-[#e6e8ea] hover:border-[#b5b9be]"
                            }`}
                          >
                            <img
                              src={getOptimizedImageUrl(img.thumbUrl || img.url, "thumb")}
                              alt={img.alt || ""}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              onError={(e) => handleLgImageError(e, img.thumbUrl || img.url)}
                              className={
                                isScene
                                  ? "w-full h-full object-cover"
                                  : "w-full h-full object-contain p-1 mix-blend-multiply"
                              }
                            />
                            {hasClip && (
                              <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                                <Play className="w-4 h-4 fill-white" />
                              </span>
                            )}
                          </button>
                        );
                      }
                    )}
                    {galleryItems.length > 6 && (
                      <button
                        type="button"
                        onClick={openLightbox}
                        className="relative w-[68px] sm:w-[78px] aspect-square rounded-[12px] overflow-hidden border-2 border-[#e6e8ea] cursor-pointer shrink-0 bg-[#4b4e52] text-white font-extrabold text-[15px] flex items-center justify-center"
                      >
                        {galleryItems[5]?.url && (
                          <img
                            src={galleryItems[5].thumbUrl || galleryItems[5].url}
                            alt=""
                            className="absolute inset-0 w-full h-full object-cover opacity-35"
                          />
                        )}
                        <span className="relative z-10">+{galleryItems.length - 5}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column: Header, LG-Style Options, Pricing & Calculator, Total Graph, Review */}
              <div className="space-y-5">
                {/* Product Header (Reference Screenshot 2) */}
                <div className="space-y-1.5 px-1">
                  <div className="text-[13px] font-bold text-[#da0f47]">
                    {activeVariant.releaseYear ? `${activeVariant.releaseYear}년 출시 · ` : ""}
                    {activeVariant.categoryName}
                  </div>
                  <h1 className="text-[24px] sm:text-[27px] font-black text-[#111] leading-[1.25] tracking-tight">
                    {activeVariant.name}
                  </h1>
                  <p className="text-[13px] text-[#767676]">
                    {activeVariant.meta ? `${activeVariant.meta}  /  ` : ""}
                    <span className="font-mono">{activeVariant.sku}</span>
                  </p>
                </div>

                {/* Option Selection Card — LG Official Segmented Track Style (Screenshot 7!) */}
                <section className="rounded-[20px] bg-white border border-[#ebebeb] p-6 shadow-[0_2px_10px_rgba(0,0,0,0.025)] space-y-4">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-[17px] font-extrabold text-[#111]">옵션 선택</h2>
                    <button
                      type="button"
                      onClick={openCareInfo}
                      className="text-[#999] hover:text-[#333] cursor-pointer"
                      aria-label="옵션 안내"
                    >
                      <Info className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-3.5">
                    {/* Color Row */}
                    {activeGroup && activeGroup.variants.length > 1 ? (
                      <div className="grid grid-cols-[74px_1fr] items-center gap-3">
                        <span className="text-[13px] font-bold text-[#222]">색상</span>
                        <div className="flex flex-wrap gap-2">
                          {activeGroup.variants.map((v: any) => {
                            const selected = v.sku === activeVariant.sku;
                            return (
                              <button
                                key={v.sku}
                                type="button"
                                onClick={() => handleSelectColorVariant(v)}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-[13px] transition-all cursor-pointer ${
                                  selected
                                    ? "bg-white border-[1.5px] border-[#111] text-[#111] font-bold"
                                    : "bg-[#f4f5f7] border border-transparent text-[#444] font-medium hover:bg-[#ecedf0]"
                                }`}
                              >
                                <span
                                  className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                                  style={{ background: v.colorHex || "#8b95a1" }}
                                />
                                {v.colorName}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : activeVariant.colorName && activeVariant.colorName !== "기본" ? (
                      <div className="grid grid-cols-[74px_1fr] items-center gap-3">
                        <span className="text-[13px] font-bold text-[#222]">색상</span>
                        <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#222]">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-black/15"
                            style={{ background: activeVariant.colorHex || "#8b95a1" }}
                          />
                          {activeVariant.colorName}
                        </div>
                      </div>
                    ) : null}

                    {/* Contract Term Row — LG Official Segmented Track (5년 / 6년 ONLY) */}
                    <div className="grid grid-cols-[74px_1fr] items-center gap-3">
                      <span className="text-[13px] font-bold text-[#222]">계약 기간</span>
                      <div className="bg-[#f4f5f7] rounded-[14px] p-1 flex gap-1">
                        {availableMonths.map((m) => {
                          const active = selectedMonths === m;
                          const pop = isMonthPopular(m);
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => {
                                setSelectedMonths(m);
                                const validCycles = activeVariant.options.filter(
                                  (o: any) => o.months === m
                                );
                                const curCycValid = validCycles.some(
                                  (o: any) => (cleanLabel(o.careCycle) || "-") === selectedCycle
                                );
                                if (!curCycValid && validCycles[0]) {
                                  setSelectedCycle(cleanLabel(validCycles[0].careCycle) || "-");
                                  setSelectedType(cleanLabel(validCycles[0].careType));
                                }
                              }}
                              className={`flex-1 py-2.5 px-3 rounded-[11px] text-[13.5px] transition-all cursor-pointer flex items-center justify-center gap-1 ${
                                active
                                  ? "bg-white text-[#111] font-bold shadow-[0_1px_4px_rgba(0,0,0,0.08)]"
                                  : "bg-transparent text-[#444] font-medium hover:text-[#111]"
                              }`}
                            >
                              <span>{m / 12}년</span>
                              {pop && (
                                <span className="text-[11.5px] font-bold text-[#da0f47]">인기</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Care Cycle Row — LG Official Segmented Track */}
                    {!(availableCycles.length === 1 && availableCycles[0] === "-") && (
                      <div className="grid grid-cols-[74px_1fr] items-center gap-3">
                        <span className="text-[13px] font-bold text-[#222]">케어 주기</span>
                        <div className="bg-[#f4f5f7] rounded-[14px] p-1 flex flex-wrap gap-1">
                          {availableCycles.map((cyc) => {
                            const active = selectedCycle === cyc;
                            const pop = isCyclePopular(cyc);
                            return (
                              <button
                                key={cyc}
                                type="button"
                                onClick={() => {
                                  setSelectedCycle(cyc);
                                  const match = activeVariant.options.find(
                                    (o: any) =>
                                      o.months === selectedMonths &&
                                      (cleanLabel(o.careCycle) || "-") === cyc
                                  );
                                  if (match) setSelectedType(cleanLabel(match.careType));
                                }}
                                className={`flex-1 min-w-[96px] py-2.5 px-3 rounded-[11px] text-[13.5px] transition-all cursor-pointer flex items-center justify-center gap-1 ${
                                  active
                                    ? "bg-white text-[#111] font-bold shadow-[0_1px_4px_rgba(0,0,0,0.08)]"
                                    : "bg-transparent text-[#444] font-medium hover:text-[#111]"
                                }`}
                              >
                                <span>{formatCycleLabel(cyc)}</span>
                                {pop && (
                                  <span className="text-[11.5px] font-bold text-[#da0f47]">
                                    인기
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Care Type Row — LG Official Segmented Track (hidden when none) */}
                    {availableTypes.length > 0 && (
                      <div className="grid grid-cols-[74px_1fr] items-center gap-3">
                        <span className="text-[13px] font-bold text-[#222]">케어 유형</span>
                        <div className="bg-[#f4f5f7] rounded-[14px] p-1 flex flex-wrap gap-1">
                          {availableTypes.map((tp) => {
                            const active = selectedType === tp;
                            const pop = isTypePopular(tp);
                            return (
                              <button
                                key={tp}
                                type="button"
                                onClick={() => setSelectedType(tp)}
                                className={`flex-1 min-w-[96px] py-2.5 px-3 rounded-[11px] text-[13.5px] transition-all cursor-pointer flex items-center justify-center gap-1 ${
                                  active
                                    ? "bg-white text-[#111] font-bold shadow-[0_1px_4px_rgba(0,0,0,0.08)]"
                                    : "bg-transparent text-[#444] font-medium hover:text-[#111]"
                                }`}
                              >
                                <span>{tp}</span>
                                {pop && (
                                  <span className="text-[11.5px] font-bold text-[#da0f47]">
                                    인기
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={openCareInfo}
                      className="inline-flex items-center gap-1 text-[12px] text-[#767676] underline underline-offset-2 hover:text-[#111] cursor-pointer"
                    >
                      케어서비스 상세 안내 <Info className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </section>

                {/* Monthly Fee & Personal Calculator Card (EXACT Reference Screenshots 2 & 3!) */}
                {calcBundle && (
                  hideDiscountPrice ? (
                    <section className="rounded-[20px] bg-white border border-[#ebebeb] p-6 shadow-[0_2px_10px_rgba(0,0,0,0.025)] space-y-4">
                      <h2 className="text-[17px] font-extrabold text-[#111]">월 구독료</h2>

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[13.5px] text-[#767676]">
                          <span>일반회원가</span>
                          <span className="tabular-nums font-semibold">
                            월 {formatKrw(calcBundle.repQuote.normalMonthly)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[15px] font-extrabold text-[#111] flex items-center gap-2">
                            특별할인가
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#fdeef2] text-[#da0f47] text-[11.5px] font-bold">
                              <Lock className="w-3 h-3" />
                              비공개 안내
                            </span>
                          </span>
                          <span className="text-[18px] sm:text-[20px] font-black text-[#da0f47] tracking-tight">
                            문자 링크로 확인
                          </span>
                        </div>
                      </div>

                      <div className="rounded-[16px] bg-[#f7f8fa] p-4 sm:p-5 space-y-3.5">
                        <div className="flex items-start gap-2.5 text-[13px] text-[#333] leading-relaxed break-keep">
                          <Mail className="w-4 h-4 text-[#da0f47] shrink-0 mt-0.5" />
                          <p>
                            <strong className="text-[#111]">할인금액은 상담 신청 시 문자로 링크를 보내드립니다.</strong>
                            <br />
                            제휴카드 추가 할인까지 포함한 맞춤 구독 조건을 링크 및 상담으로 안내해 드립니다.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            onRequestSpecialPrice?.({
                              name: activeVariant.name,
                              sku: activeVariant.sku,
                              categoryName: activeVariant.categoryName,
                              months: activeOption?.months,
                              careCycle: cleanLabel(activeOption?.careCycle) || "-",
                              careType: cleanLabel(activeOption?.careType),
                            })
                          }
                          className="w-full py-3.5 rounded-[12px] bg-[#da0f47] hover:bg-[#b80c3b] text-white text-[14.5px] font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <Mail className="w-4 h-4" />
                          상담 신청하고 문자로 링크 받기
                        </button>

                        <button
                          type="button"
                          onClick={openCardGuide}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-[10px] bg-white border border-[#dcdfe3] text-[12.5px] font-bold text-[#222] hover:bg-[#f2f3f5] cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          제휴카드 안내 보기
                        </button>
                      </div>
                    </section>
                  ) : (
                  <section className="rounded-[20px] bg-white border border-[#ebebeb] p-6 shadow-[0_2px_10px_rgba(0,0,0,0.025)] space-y-4">
                    <h2 className="text-[17px] font-extrabold text-[#111]">월 구독료</h2>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[13.5px] text-[#767676]">
                        <span>일반회원가</span>
                        <span className="line-through">
                          월 {formatKrw(calcBundle.repQuote.normalMonthly)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[15px] font-extrabold text-[#111] flex items-center gap-2">
                          효원 할인가
                          <span className="px-2 py-0.5 rounded-[6px] bg-[#fdeef2] text-[#da0f47] text-[11.5px] font-bold">
                            10% 할인
                          </span>
                        </span>
                        <span className="text-[22px] font-black text-[#111] tracking-tight">
                          월 {formatKrw(calcBundle.repQuote.hyowonFee)}
                        </span>
                      </div>
                    </div>

                    {/* Inner Soft Box: Max Benefit + Card Guide + Personal Calculator Accordion */}
                    <div className="rounded-[16px] bg-[#f7f8fa] p-4 sm:p-5 space-y-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[14.5px] font-extrabold text-[#111]">
                          {calcBundle.repCardDoc ? "최대혜택가" : "제휴카드 할인"}
                        </span>
                        <span className="text-[22px] font-black text-[#da0f47] tracking-tight">
                          {calcBundle.repCardDoc
                            ? `월 ${formatKrw(calcBundle.repQuote.firstMonthNet)}`
                            : `월 ${formatKrw(calcBundle.repQuote.hyowonFee)}`}
                        </span>
                      </div>

                      {calcBundle.repCardDoc ? (
                        <>
                          <div className="flex items-center justify-between text-[12.5px] text-[#444] pt-2 border-t border-[#e8eaed]">
                            <span>
                              {calcBundle.repCardDoc.cardName}
                              {calcBundle.repCardDoc.brandNote
                                ? ` ${calcBundle.repCardDoc.brandNote}`
                                : ""}{" "}
                              · 전월{" "}
                              {(calcBundle.effectiveRepMinSpend / 10000).toLocaleString("ko-KR")}
                              만 원 이상
                            </span>
                            <strong className="text-[#111] whitespace-nowrap">
                              월 -{formatKrw(calcBundle.effectiveRepDiscount)}
                            </strong>
                          </div>
                          <p className="text-[11.5px] text-[#767676] leading-relaxed">
                            LG 공홈 대표 카드 기준입니다. 자동납부 및 행사 조건 충족 시 청구할인되며 연회비는 별도입니다.
                          </p>
                        </>
                      ) : (
                        <p className="text-[11.5px] text-[#767676] leading-relaxed pt-1 border-t border-[#e8eaed]">
                          아래 계산기에서 보유 중인 제휴카드를 선택하면 예상 월 요금을 바로 계산할 수 있습니다.
                        </p>
                      )}

                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={openCardGuide}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[9px] bg-white border border-[#dcdfe3] text-[12.5px] font-bold text-[#222] hover:bg-[#f2f3f5] cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          제휴카드 안내
                        </button>
                        {appliedCardKey && calcBundle.appliedCardDoc && (
                          <span className="text-[12px] text-[#444]">
                            내 카드 적용 시{" "}
                            <strong className="text-[#da0f47]">
                              월 {formatKrw(calcBundle.appliedQuote.firstMonthNet)}
                            </strong>
                          </span>
                        )}
                      </div>

                      {calcNotice && (
                        <div className="px-3 py-2 rounded-[8px] bg-[#eef5f0] text-[#264b3c] text-[12px] font-semibold">
                          {calcNotice}
                        </div>
                      )}

                      {/* Accordion Toggle Button (Screenshot 2) */}
                      <button
                        type="button"
                        onClick={() => {
                          if (!calcOpen) {
                            setDraftCardKey(
                              appliedCardKey || activeVariant.repCardKey || cards[0]?.cardKey || "none"
                            );
                            setDraftTierIdx(0);
                            setDraftAutoPayOk(true);
                          }
                          setCalcOpen(!calcOpen);
                        }}
                        className="w-full px-4 py-3 rounded-[12px] bg-white border border-[#e3e5e8] flex items-center justify-between text-[13.5px] font-bold text-[#111] hover:border-[#cfd3d8] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Calculator className="w-4 h-4 text-[#222]" />
                          나만의 월 요금 계산기
                        </span>
                        <span className="w-6 h-6 rounded-full bg-[#111] text-white flex items-center justify-center">
                          {calcOpen ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </span>
                      </button>

                      {/* Expanded Personal Calculator (EXACT Screenshot 3!) */}
                      {calcOpen && (
                        <div className="rounded-[14px] bg-white border border-[#e5e7ea] p-4 space-y-4 text-[12.5px]">
                          {/* Member-Only 10% Discount Box */}
                          <div className="space-y-1.5 pb-3 border-b border-[#f0f1f3]">
                            <div className="font-extrabold text-[#111] text-[13px]">
                              회원 전용 할인
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-[#555]">효원상조 10% 할인</span>
                              <strong className="text-[#da0f47] font-extrabold">
                                월 -{formatKrw(calcBundle.repQuote.hyowonDiscount)}
                              </strong>
                            </div>
                          </div>

                          {/* Affiliate Card Vertical Radio List */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-extrabold text-[#111] text-[13px]">
                                제휴카드 할인
                              </span>
                              <button
                                type="button"
                                onClick={openCardGuide}
                                className="px-2.5 py-1 rounded-[7px] border border-[#dcdfe3] text-[11.5px] font-semibold text-[#444] hover:bg-[#f6f7f8] cursor-pointer"
                              >
                                카드 안내
                              </button>
                            </div>

                            <div className="divide-y divide-[#f2f3f5] border-y border-[#f2f3f5]">
                              {cards.map((c: any) => {
                                const checked = draftCardKey === c.cardKey;
                                const tierForDisplay =
                                  checked && draftTierIdx >= 0
                                    ? c.tiers[draftTierIdx] || c.tiers[0]
                                    : c.tiers[0];
                                const maxDisc = Math.min(
                                  calcBundle.repQuote.hyowonFee,
                                  tierForDisplay?.totalDiscount || 0
                                );
                                return (
                                  <label
                                    key={c.cardKey}
                                    className="flex items-center justify-between gap-3 py-2.5 cursor-pointer"
                                  >
                                    <span className="flex items-start gap-2.5 min-w-0">
                                      <input
                                        type="radio"
                                        name="memberOfferCard"
                                        checked={checked}
                                        onChange={() => {
                                          setDraftCardKey(c.cardKey);
                                          setDraftTierIdx(0);
                                          setDraftAutoPayOk(true);
                                        }}
                                        className="mt-1 accent-[#111]"
                                      />
                                      <span className="min-w-0">
                                        <span className="block font-bold text-[#111] leading-snug">
                                          [{c.cardCompany}] {c.cardName}
                                        </span>
                                        <span className="block text-[11px] text-[#767676] mt-0.5">
                                          전월{" "}
                                          {((tierForDisplay?.minSpend || 0) / 10000).toLocaleString(
                                            "ko-KR"
                                          )}
                                          만 원 이상 · {c.validityYears === 5 ? 60 : 72}개월
                                          {c.brandNote ? ` · ${c.brandNote}` : ""}
                                        </span>
                                      </span>
                                    </span>
                                    <strong
                                      className={`whitespace-nowrap text-[12.5px] ${
                                        checked ? "text-[#da0f47]" : "text-[#222]"
                                      }`}
                                    >
                                      월 최대 -{formatKrw(maxDisc)}
                                    </strong>
                                  </label>
                                );
                              })}

                              <label className="flex items-center justify-between gap-3 py-2.5 cursor-pointer">
                                <span className="flex items-center gap-2.5">
                                  <input
                                    type="radio"
                                    name="memberOfferCard"
                                    checked={draftCardKey === "none"}
                                    onChange={() => setDraftCardKey("none")}
                                    className="accent-[#111]"
                                  />
                                  <span className="font-bold text-[#111]">카드 사용 안 함</span>
                                </span>
                                <strong className="text-[#444]">0원</strong>
                              </label>
                            </div>
                          </div>

                          {/* Spend Tier Select & AutoPay Checkbox */}
                          {calcBundle.draftCardDoc && (
                            <div className="space-y-2.5 pt-1">
                              <label className="block space-y-1.5">
                                <span className="font-bold text-[#222] text-[12.5px]">
                                  전월 실적 구간
                                </span>
                                <select
                                  value={draftTierIdx}
                                  onChange={(e) => setDraftTierIdx(Number(e.target.value))}
                                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#d6d9dd] bg-white text-[13px] font-medium"
                                >
                                  <option value={-1}>
                                    {(
                                      (calcBundle.draftCardDoc.tiers[0]?.minSpend || 0) / 10000
                                    ).toLocaleString("ko-KR")}
                                    만 원 미만 (할인 미적용)
                                  </option>
                                  {calcBundle.draftCardDoc.tiers.map((t: any, idx: number) => {
                                    const nextTier = calcBundle.draftCardDoc.tiers[idx + 1];
                                    return (
                                      <option key={idx} value={idx}>
                                        {(t.minSpend / 10000).toLocaleString("ko-KR")}만 원 이상
                                        {nextTier
                                          ? ` ~ ${(nextTier.minSpend / 10000).toLocaleString("ko-KR")}만 원 미만`
                                          : ""}
                                      </option>
                                    );
                                  })}
                                </select>
                              </label>

                              <label className="flex items-center gap-2 text-[12.5px] font-medium text-[#222] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={draftAutoPayOk}
                                  onChange={(e) => setDraftAutoPayOk(e.target.checked)}
                                  className="w-4 h-4 accent-[#111] rounded"
                                />
                                <span>
                                  자동납부 및 행사 조건 충족
                                  {calcBundle.draftCardDoc.brandNote
                                    ? ` (${calcBundle.draftCardDoc.brandNote})`
                                    : ""}
                                </span>
                              </label>

                              <p className="text-[11px] text-[#888]">
                                연회비 {formatFeeTextWithCommas(calcBundle.draftCardDoc.annualFeeText)} 별도 ·{" "}
                                {calcBundle.draftCardDoc.effectiveMonth} 기준
                              </p>
                            </div>
                          )}

                          {/* My Expected Monthly Result Box */}
                          <div className="rounded-[12px] bg-[#f8f9fa] p-4 space-y-2">
                            <div className="flex justify-between text-[12.5px]">
                              <span className="text-[#555]">예상 청구할인</span>
                              <strong className="text-[#111]">
                                {calcBundle.draftQuote.firstMonthDiscount > 0
                                  ? `월 -${formatKrw(calcBundle.draftQuote.firstMonthDiscount)}`
                                  : "0원"}
                              </strong>
                            </div>
                            <div className="flex justify-between items-baseline pt-1">
                              <span className="font-extrabold text-[14px] text-[#111]">
                                내 예상 월 요금
                              </span>
                              <strong className="text-[20px] font-black text-[#da0f47]">
                                월 {formatKrw(calcBundle.draftQuote.firstMonthNet)}
                              </strong>
                            </div>
                            <div className="pt-2 border-t border-[#e8eaed] space-y-1 text-[11.5px] text-[#555]">
                              {calcBundle.draftQuote.groupedPeriods.map((gp, i) => (
                                <div key={i} className="flex justify-between">
                                  <span>
                                    {gp.startMonth}~{gp.endMonth}회차
                                  </span>
                                  <strong className="text-[#222]">월 {formatKrw(gp.net)}</strong>
                                </div>
                              ))}
                              <div className="flex justify-between font-bold text-[#111] pt-1">
                                <span>약정기간 예상 합계 ({calcBundle.months}회)</span>
                                <span>{formatKrw(calcBundle.draftQuote.netTotal)}</span>
                              </div>
                            </div>
                          </div>

                          <p className="text-[11px] text-[#767676] leading-relaxed">
                            효원 할인가(월 {formatKrw(calcBundle.repQuote.hyowonFee)})가 실제 계약 요금입니다. 카드 혜택은 청구 시 조건 충족 여부에 따라 적용됩니다.
                          </p>

                          <button
                            type="button"
                            onClick={handleApplyCalculator}
                            className="w-full py-3 rounded-[10px] bg-[#1a1c1e] text-white font-bold text-[13.5px] hover:bg-[#333] cursor-pointer"
                          >
                            계산 결과 반영하기
                          </button>
                        </div>
                      )}
                    </div>
                  </section>
                  )
                )}

                {/* Total Comparison Card (EXACT Dark Graph + Notes) */}
                {!hideDiscountPrice && calcBundle && (
                  <section className="rounded-[20px] bg-white border border-[#ebebeb] p-6 shadow-[0_2px_10px_rgba(0,0,0,0.025)] space-y-4">
                    <div className="flex items-baseline justify-between">
                      <h2 className="text-[17px] font-extrabold text-[#111]">
                        {calcBundle.compare.mode === "purchase"
                          ? "구매 vs 구독 금액 비교"
                          : "총 금액 안내"}
                      </h2>
                      <span className="text-[12px] text-[#767676] font-semibold">
                        {calcBundle.months / 12}년 계약 ({calcBundle.months}회)
                      </span>
                    </div>

                    {calcBundle.compare.mode === "pending" ? (
                      <div className="space-y-2">
                        <div className="flex justify-between text-[14px] py-2 border-b border-[#f0f1f3]">
                          <span className="text-[#555]">효원 구독 총 요금</span>
                          <strong className="text-[#111]">{formatKrw(calcBundle.compare.first)}</strong>
                        </div>
                        <p className="text-[12px] text-[#767676]">
                          제휴카드 청구할인을 적용하지 않은 계약 총액 기준입니다.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="rounded-[16px] bg-[#161817] text-white p-5 space-y-4">
                          {calcBundle.compare.mode === "purchase" &&
                            calcBundle.compare.savings !== null && (
                              <div className="pb-1">
                                <span className="block text-[12px] text-[#c5ccc7]">
                                  최대 혜택 적용 시
                                </span>
                                <strong className="text-[18px] font-black text-[#efd286]">
                                  구독이 구매 대비 {formatKrw(calcBundle.compare.savings)} ↓
                                </strong>
                              </div>
                            )}

                          <AnimatedCompareBars
                            firstLabel={
                              calcBundle.compare.mode === "purchase"
                                ? "최대 혜택 구매가"
                                : "구독 총 요금"
                            }
                            firstAmount={calcBundle.compare.first}
                            secondLabel="최대 혜택 구독 총 요금"
                            secondAmount={calcBundle.compare.second}
                            ratio={calcBundle.compare.ratio}
                            animateKey={`${activeVariant.sku}_${calcBundle.months}_${calcBundle.repQuote.hyowonFee}_${calcBundle.compare.second ?? "none"}`}
                          />
                        </div>

                        <ul className="text-[11.5px] text-[#666] space-y-1 list-disc pl-4 leading-relaxed">
                          <li>
                            효원 할인가 {formatKrw(calcBundle.repQuote.hyowonFee)} ×{" "}
                            {calcBundle.months}개월 = {formatKrw(calcBundle.repQuote.contractTotal)}
                          </li>
                          {calcBundle.repCardDoc && (
                            <li>
                              {calcBundle.repCardDoc.cardName}
                              {calcBundle.repCardDoc.brandNote
                                ? ` ${calcBundle.repCardDoc.brandNote}`
                                : ""}{" "}
                              · 전월{" "}
                              {(calcBundle.effectiveRepMinSpend / 10000).toLocaleString("ko-KR")}
                              만 원 이상, 자동납부 및 행사 조건 충족 기준 예시입니다.
                            </li>
                          )}
                          {calcBundle.compare.mode === "subscription" &&
                            calcBundle.compare.purchaseDiff !== null &&
                            calcBundle.compare.purchaseDiff > 0 && (
                              <li>
                                동일 모델 최대 혜택 구매가{" "}
                                {formatKrw(activeVariant.purchaseMaxBenefit)} · 구매 시{" "}
                                {formatKrw(calcBundle.compare.purchaseDiff)} 더 저렴합니다.
                              </li>
                            )}
                          <li>내 계산기 선택과 별도로 산정하며 연회비와 추가 설치비는 제외됩니다.</li>
                        </ul>
                      </>
                    )}
                  </section>
                )}

                {/* Official Review Link */}
                <div className="space-y-1.5">
                  <a
                    href={activeVariant.reviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3.5 px-5 rounded-[14px] bg-white border border-[#e0e2e5] font-bold text-[14px] text-[#111] flex items-center justify-between hover:bg-[#fafafa]"
                  >
                    <span>공홈 제품 리뷰 보기 ({activeVariant.sku})</span>
                    <ExternalLink className="w-4 h-4 text-[#666]" />
                  </a>
                  <p className="text-[11.5px] text-[#888] px-1">
                    LG전자에서 리뷰가 바로 보이지 않으면 상단의 &lsquo;리뷰&rsquo;를 눌러 주세요.
                  </p>
                </div>
              </div>
            </div>

            {/* Specifications */}
            <section className="rounded-[20px] bg-white border border-[#ebebeb] p-6 sm:p-8 space-y-4">
              <h2 className="text-[19px] font-black text-[#111]">제품 스펙</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 border-t border-[#222]">
                {[
                  { name: "모델명", value: activeVariant.sku },
                  { name: "제품 분류", value: activeVariant.categoryName },
                  ...(activeVariant.colorName && activeVariant.colorName !== "기본"
                    ? [{ name: "색상", value: activeVariant.colorName }]
                    : []),
                  ...(activeVariant.specifications || []),
                ].map((sp: any, idx: number) => (
                  <div key={idx} className="flex border-b border-[#eceeef] py-3 px-2 text-[13px]">
                    <span className="w-36 font-bold text-[#444] shrink-0">{sp.name}</span>
                    <span className="text-[#111]">{sp.value}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Official Detail Sections */}
            <section className="rounded-[20px] bg-white border border-[#ebebeb] p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="space-y-0.5">
                  <h2 className="text-[19px] font-black text-[#111]">
                    제품 상세 안내
                    {activeVariant.detailSections?.length > 0
                      ? ` (${activeVariant.detailSections.length}개)`
                      : ""}
                  </h2>
                  <p className="text-[12px] text-[#767676]">
                    LG전자 · {activeVariant.sku} | 연출 이미지의 색상과 세부 구성은 선택한 모델과 다를 수 있습니다.
                  </p>
                </div>
                <a
                  href={activeVariant.overviewUrl || activeVariant.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[12.5px] font-bold text-[#295e52] flex items-center gap-1 hover:underline shrink-0"
                >
                  LG 공식 원문 보기 <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {groupDetailRows === undefined ? (
                <div className="max-w-[960px] mx-auto space-y-4 animate-pulse">
                  <div className="h-6 w-56 mx-auto rounded bg-[#f0f1f2]" />
                  <div className="h-[320px] w-full rounded-[16px] bg-[#f4f5f6]" />
                  <p className="text-center text-[12.5px] text-[#888]">
                    제품 상세 안내를 불러오는 중입니다...
                  </p>
                </div>
              ) : activeVariant.detailSections?.length > 0 ? (
                <>
                  <div className="space-y-10">
                    {(showAllDetails
                      ? activeVariant.detailSections
                      : activeVariant.detailSections.slice(0, 4)
                    ).map((sec: any, idx: number) => (
                      <DetailSectionCard
                        key={`${activeVariant.sku}-${sec.order ?? idx}-${sec.url}`}
                        section={sec}
                      />
                    ))}
                  </div>
                  {activeVariant.detailSections.length > 4 && (
                    <div className="pt-2 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setShowAllDetails(!showAllDetails)}
                        className="w-full max-w-[560px] py-3.5 rounded-[13px] border border-[#cfd6d0] font-bold text-[13.5px] cursor-pointer hover:bg-[#f6f7f6] flex items-center justify-center gap-1.5"
                      >
                        {showAllDetails ? (
                          <>
                            제품 상세 접기 <ChevronUp className="w-4 h-4" />
                          </>
                        ) : (
                          <>
                            제품 상세 더보기 (+{activeVariant.detailSections.length - 4}개){" "}
                            <ChevronDown className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-[14px] border border-[#eaedeb] bg-[#f8f9fa] px-6 py-10 text-center space-y-3">
                  <p className="text-[13.5px] text-[#555] font-medium">
                    이 모델의 상세 이미지가 아직 동기화되지 않았습니다.
                  </p>
                  <p className="text-[12px] text-[#888]">
                    총괄어드민 &gt; LG구독 제품관리(공홈)에서 &lsquo;수동 갱신&rsquo;을 실행하거나 아래 버튼으로 LG 공식 상세 페이지를 확인해 주세요.
                  </p>
                  <a
                    href={activeVariant.overviewUrl || activeVariant.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#1a1c1e] text-white text-[13px] font-bold hover:bg-[#333]"
                  >
                    LG전자 공식 상세 보기 <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </section>

            {/* Post-application flow copy */}
            <section className="rounded-[20px] bg-white border border-[#ebebeb] p-6 space-y-2">
              <h3 className="text-[15px] font-black text-[#111]">신청 후 이렇게 진행돼요</h3>
              <ol className="text-[12.5px] text-[#555] space-y-1.5 list-decimal pl-5 leading-relaxed">
                <li>
                  신청 당일 또는 다음 날, LG전자 고객센터 <strong>1544-7777</strong>에서 계약 안내 전화를 드릴 예정입니다.
                </li>
                <li>
                  통화에서 제품과 월 구독료, 계약 조건을 확인하신 후 녹취로 계약을 진행합니다. 신용 심사 기준을 충족하지 못하면 청약이 어려울 수 있습니다.
                </li>
                <li>
                  계약이 완료되면 원하시는 배송일을 확인하고, 설치 가능한 일정에 맞춰 배송해 드립니다.
                </li>
              </ol>
            </section>
          </div>

          {/* Sticky Bottom Bar (Reference Screenshots 2 & 3 — Crimson Pill CTA!) */}
          {calcBundle && (
            <div className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#e5e7ea] shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
              <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
                <div className="hidden sm:block min-w-0">
                  <div className="font-extrabold text-[15px] text-[#111] truncate">
                    {activeVariant.name}
                  </div>
                  <div className="text-[12px] text-[#767676] truncate">
                    {activeVariant.sku} · {activeOption.months / 12}년 ·{" "}
                    {formatCycleLabel(activeOption.careCycle)}
                    {cleanLabel(activeOption.careType) ? ` · ${cleanLabel(activeOption.careType)}` : ""}
                  </div>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-2.5 sm:gap-5 flex-1 sm:flex-initial min-w-0">
                  <div className="text-left sm:text-right min-w-0">
                    <div className="flex items-center sm:justify-end gap-1.5 text-[11px] text-[#888] whitespace-nowrap">
                      <span>일반회원가</span>
                      <span className={`${hideDiscountPrice ? "" : "line-through"} tabular-nums`}>
                        월 {formatKrw(calcBundle.repQuote.normalMonthly)}
                      </span>
                    </div>
                    {hideDiscountPrice ? (
                      <div className="flex items-baseline sm:justify-end gap-1.5 leading-tight mt-0.5 whitespace-nowrap">
                        <span className="text-[12px] sm:text-[13px] font-extrabold text-[#da0f47] whitespace-nowrap">
                          특별할인가
                        </span>
                        <span className="text-[13px] sm:text-[14px] font-bold text-[#111] whitespace-nowrap">
                          상담 시 문자 링크 안내
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-baseline sm:justify-end gap-1.5 leading-tight mt-0.5 whitespace-nowrap">
                        <span className="text-[10.5px] sm:text-[11.5px] font-bold text-[#da0f47] whitespace-nowrap">
                          효원 할인가 10%
                        </span>
                        <span className="text-[17px] sm:text-[21px] font-black text-[#111] whitespace-nowrap tabular-nums tracking-tight">
                          월 {formatKrw(calcBundle.repQuote.hyowonFee)}
                        </span>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (hideDiscountPrice && onRequestSpecialPrice) {
                        onRequestSpecialPrice({
                          name: activeVariant.name,
                          sku: activeVariant.sku,
                          categoryName: activeVariant.categoryName,
                          months: activeOption.months,
                          careCycle: cleanLabel(activeOption.careCycle) || "-",
                          careType: cleanLabel(activeOption.careType),
                        });
                        return;
                      }
                      handleOpenApplication();
                    }}
                    className="px-5 sm:px-9 py-2.5 sm:py-3 rounded-full bg-[#da0f47] hover:bg-[#b80c3b] text-white font-bold text-[14px] sm:text-[15px] whitespace-nowrap cursor-pointer transition-colors shrink-0"
                  >
                    {hideDiscountPrice ? "특별할인가 링크 받기" : "구독 신청하기"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      )}
      {isDetailView && detailFooter}

      {/* Care Service Info Modal */}
      {careInfoOpen && activeVariant && activeOption && (
        <div className="fixed inset-0 z-[120] bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-[18px] max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-[16px] text-[#111]">케어서비스 상세 안내</h3>
              <button onClick={closeCareInfo} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-[13px] text-[#444] leading-relaxed space-y-2">
              <div className="font-bold text-[#111]">
                {activeOption.months / 12}년 · {formatCycleLabel(activeOption.careCycle)}
                {cleanLabel(activeOption.careType) ? ` · ${cleanLabel(activeOption.careType)}` : ""}
              </div>
              <p>
                {cleanLabel(activeOption.careCycle) === "자가관리"
                  ? "선택하신 옵션은 방문 없이 직접 관리(자가관리)하는 방식입니다."
                  : `선택하신 상품은 ${formatCycleLabel(activeOption.careCycle)} 케어 매니저가 방문해 관리하는 조건입니다.`}{" "}
                케어 유형별 관리 항목과 소모품 제공 범위는 모델에 따라 달라집니다.
              </p>
            </div>
            <a
              href={activeVariant.officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 rounded-[10px] border border-[#111] font-bold text-[13px] flex items-center justify-center gap-1 hover:bg-[#f6f7f8]"
            >
              LG전자에서 서비스 상세 확인 <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* Lightbox Modal (Full cuts) */}
      {lightboxOpen && activeVariant && (
        <div className="fixed inset-0 z-[130] bg-black/92 flex flex-col p-4">
          <div className="flex items-center justify-between text-white mb-3">
            <span className="font-bold text-[14px]">
              {activeVariant.name} · {galleryIndex + 1} / {galleryItems.length}
            </span>
            <button onClick={closeLightbox} className="p-2 cursor-pointer">
              <X className="w-6 h-6" />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center relative overflow-hidden">
            {activeClip ? (
              <video
                src={activeClip.url}
                poster={activeClip.poster}
                controls
                playsInline
                className="max-h-full max-w-full object-contain"
              />
            ) : galleryItems[galleryIndex] ? (
              <img
                src={getOptimizedImageUrl(galleryItems[galleryIndex].url, "full")}
                alt=""
                referrerPolicy="no-referrer"
                onError={(e) => handleLgImageError(e, galleryItems[galleryIndex].url)}
                className="max-h-full max-w-full object-contain"
              />
            ) : null}
          </div>
          <div className="flex gap-2 overflow-x-auto pt-3 pb-1 justify-center">
            {galleryItems.map((img: any, idx: number) => (
              <button
                key={idx}
                type="button"
                onClick={() => setGalleryIndex(idx)}
                className={`w-16 h-16 shrink-0 rounded-[8px] overflow-hidden border-2 bg-white cursor-pointer ${
                  galleryIndex === idx ? "border-[#efd286]" : "border-transparent opacity-60"
                }`}
              >
                <img
                  src={getOptimizedImageUrl(img.thumbUrl || img.url, "thumb")}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={(e) => handleLgImageError(e, img.thumbUrl || img.url)}
                  className="w-full h-full object-contain"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Card Guide Modal */}
      {cardGuideOpen && (
        <div className="fixed inset-0 z-[120] bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-[18px] w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-[#e6eae6] flex items-center justify-between">
              <h3 className="font-bold text-[16px] flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-[#295e52]" /> 제휴카드 할인 정책 비교
              </h3>
              <button onClick={closeCardGuide} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto hide-scrollbar space-y-3 text-[12.5px] bg-[#f4f6f8]">
              {cards.map((c: any) => {
                const imgUrl = getOfficialCardImageUrl(c);
                return (
                  <div
                    key={c.cardKey}
                    className="p-4 rounded-[14px] bg-white border border-[#dce1e5] shadow-sm flex flex-col sm:flex-row sm:items-center gap-4 hover:border-[#c3ccd3] transition-colors"
                  >
                    {/* Card Image Thumbnail (Official LG card art or clean fallback) */}
                    <div className="w-[96px] h-[62px] rounded-[8px] bg-[#f7f8fa] border border-[#eceef0] flex items-center justify-center overflow-hidden shrink-0">
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={`${c.cardCompany} ${c.cardName}`}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-contain p-1"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-[#7a8289] px-1 text-center">
                          <CreditCard className="w-4 h-4 mb-0.5" />
                          <span className="text-[9.5px] font-bold leading-tight truncate max-w-[84px]">
                            {c.cardCompany}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Card Details */}
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-start justify-between flex-wrap gap-2">
                        <div className="font-bold text-[14px] text-[#111]">
                          {c.cardCompany} {c.cardName}
                          <span className="ml-2 text-[11px] font-medium text-[#666e69] tabular-nums">
                            {c.issuanceType}발급 · {c.validityYears}년 탭 · 연회비 {formatFeeTextWithCommas(c.annualFeeText)}
                          </span>
                        </div>
                        <a
                          href={c.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[12px] font-bold text-[#da0f47] flex items-center gap-1 hover:underline shrink-0"
                        >
                          LG 공식 카드 안내 (새 창) <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {c.tiers.map((t: any, idx: number) => (
                          <span key={idx} className="px-2.5 py-1 rounded-full bg-[#f5f6f5] text-[12px] font-semibold text-[#222]">
                            {(t.minSpend / 10000).toLocaleString("ko-KR")}만원↑ →{" "}
                            {formatKrw(t.totalDiscount)}
                          </span>
                        ))}
                      </div>
                      {c.spendExcluded?.length > 0 && (
                        <div className="text-[11px] text-[#9b3d35] line-through">
                          실적 제외: {c.spendExcluded.join(", ")}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Application Modal — 2-column layout matching reference screenshots */}
      {appModalOpen && activeVariant && activeOption && calcBundle && (
        <div
          className="fixed inset-0 z-[130] bg-black/55 flex items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="구독 신청"
        >
          <div className="bg-white sm:rounded-[24px] w-full max-w-[1040px] h-full sm:h-auto sm:max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 sm:px-8 py-5 border-b border-[#efefef] flex items-center justify-between shrink-0">
              <h3 className="font-black text-[20px] sm:text-[22px] text-[#111] tracking-tight">
                구독 신청
              </h3>
              <button
                type="button"
                onClick={handleCloseAppModal}
                aria-label="닫기"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#222] hover:bg-[#f4f5f6] transition-colors cursor-pointer"
              >
                <X className="w-6 h-6" strokeWidth={1.7} />
              </button>
            </div>

            {submitReceipt ? (
              <div className="flex-1 overflow-y-auto hide-scrollbar p-6 sm:p-8 lg:p-10">
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_370px] gap-8 lg:gap-10 items-start">
                  {/* Left: Celebration Hero + Receipt Number Copy + 3-Step Next Guide */}
                  <div className="space-y-6">
                    <div className="flex items-start gap-4">
                      <div className="w-14 h-14 rounded-2xl bg-[#e9f5ef] border border-[#cde8da] flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-8 h-8 text-[#1f6b50]" strokeWidth={2} />
                      </div>
                      <div className="space-y-1.5">
                        <div className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-bold ${
                          submitReceipt.applyType === "consult"
                            ? "bg-[#e6f0fb] text-[#1d4f8a]"
                            : "bg-[#e9f5ef] text-[#1f6b50]"
                        }`}>
                          {submitReceipt.applyType === "consult"
                            ? "효원상조 회원전용 상담 신청 완료"
                            : "효원상조 회원전용 다이렉트 접수 완료"}
                        </div>
                        <h4 className="text-[22px] sm:text-[26px] font-black text-[#111] leading-tight tracking-tight">
                          {submitReceipt.applyType === "consult"
                            ? "상담 후 신청이 접수되었습니다."
                            : "구독 신청이 접수되었습니다."}
                        </h4>
                        <p className="text-[13.5px] text-[#555] leading-relaxed break-keep">
                          {submitReceipt.applyType === "consult"
                            ? "효원상조 전담 상담사가 확인 후 제품·조건·할인 혜택을 안내드리겠습니다."
                            : <>아직 계약이 체결된 단계는 아닙니다. LG전자 고객센터(<strong className="text-[#111]">1544-7777</strong>)에서 걸려 오는 계약 안내 전화를 받아 주세요.</>}
                        </p>
                      </div>
                    </div>

                    {/* Receipt Number Strip */}
                    <div className="rounded-[16px] bg-[#f7f8fa] border border-[#eceef0] px-5 py-4 flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <div className="text-[11.5px] font-semibold text-[#767676]">접수번호</div>
                        <div className="text-[17px] sm:text-[18px] font-black font-mono text-[#111] tracking-tight mt-0.5">
                          {submitReceipt.receiptNo}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(submitReceipt.receiptNo);
                            setReceiptCopied(true);
                            setTimeout(() => setReceiptCopied(false), 2000);
                          } catch {
                            alert("접수번호 복사에 실패했습니다.");
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border text-[12.5px] font-bold cursor-pointer transition-colors ${
                          receiptCopied
                            ? "bg-[#e9f5ef] border-[#cde8da] text-[#1f6b50]"
                            : "bg-white border-[#dcdfe3] text-[#222] hover:bg-[#f2f3f5]"
                        }`}
                      >
                        {receiptCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> 복사됨
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> 접수번호 복사
                          </>
                        )}
                      </button>
                    </div>

                    {/* Next Steps Card */}
                    <div className="rounded-[16px] border border-[#eceef0] bg-white p-5 space-y-4">
                      <div className="text-[14.5px] font-black text-[#111]">
                        신청 후 이렇게 진행돼요
                      </div>
                      <ol className="space-y-3.5">
                        {[
                          {
                            step: 1,
                            title: "LG전자 고객센터 해피콜",
                            desc: "신청 당일 또는 다음 날 1544-7777에서 제품과 월 구독료 안내 전화를 드릴 예정입니다.",
                          },
                          {
                            step: 2,
                            title: "통화 녹취로 계약 진행",
                            desc: "상담원과 조건 확인 후 녹취로 계약합니다. 신용 심사 기준에 미달하면 청약이 어려울 수 있습니다.",
                          },
                          {
                            step: 3,
                            title: "희망일 확인 후 배송 · 설치",
                            desc: "계약 완료 후 원하시는 날짜와 설치 가능 일정을 맞춰 배송해 드립니다.",
                          },
                        ].map((item) => (
                          <li key={item.step} className="flex items-start gap-3">
                            <span className="w-6 h-6 rounded-full bg-[#1a1c1e] text-white text-[11.5px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {item.step}
                            </span>
                            <div className="space-y-0.5">
                              <div className="text-[13.5px] font-bold text-[#111]">{item.title}</div>
                              <p className="text-[12.5px] text-[#666] leading-relaxed break-keep">
                                {item.desc}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>

                    {memberSession.isDevMock && (
                      <div className="rounded-[12px] bg-[#fdf7eb] border border-[#eeddb7] px-4 py-3 text-[12px] text-[#8a6022] font-semibold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>개발/검수용 모의 접수 완료 상태입니다. 외부(LG)로 전송되지 않습니다.</span>
                      </div>
                    )}
                  </div>

                  {/* Right: Structured Application Receipt Card */}
                  <aside className="rounded-[18px] bg-[#f7f8fa] border border-[#eceef0] p-5 sm:p-6 space-y-5">
                    <div className="text-[15px] font-black text-[#111]">신청 내역 요약</div>

                    <div className="flex items-center gap-3.5 pb-4 border-b border-[#e6e8eb]">
                      <div className="w-16 h-16 rounded-[12px] bg-white border border-[#eceef0] flex items-center justify-center p-1.5 shrink-0 overflow-hidden">
                        {submitReceipt.thumbnail ? (
                          <img
                            src={submitReceipt.thumbnail}
                            alt={submitReceipt.productName}
                            className="w-full h-full object-contain mix-blend-multiply"
                          />
                        ) : (
                          <span className="text-[10px] text-[#aaa]">이미지</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-[14px] font-extrabold text-[#111] leading-snug line-clamp-2 break-keep">
                          {submitReceipt.productName}
                        </div>
                        <div className="text-[11.5px] text-[#767676] font-mono">
                          {submitReceipt.sku}
                          {submitReceipt.colorName && submitReceipt.colorName !== "기본"
                            ? ` · ${submitReceipt.colorName}`
                            : ""}
                        </div>
                        <div className="text-[11.5px] text-[#555]">
                          {submitReceipt.months === 60 ? "5년" : "6년"}
                          {submitReceipt.careCycle !== "-"
                            ? ` · ${formatCycleLabel(submitReceipt.careCycle)}`
                            : ""}
                          {submitReceipt.careType ? ` · ${submitReceipt.careType}` : ""}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5 text-[13px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#666]">일반회원가</span>
                        <span className="text-[#888] line-through tabular-nums">
                          월 {formatKrw(submitReceipt.normalMonthly)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#111]">효원 계약 월액</span>
                        <strong className="text-[19px] font-black text-[#d61844] tabular-nums">
                          월 {formatKrw(submitReceipt.hyowonMonthly)}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[12.5px]">
                        <span className="text-[#666]">
                          약정 총액 ({submitReceipt.months}개월)
                        </span>
                        <strong className="font-bold text-[#222] tabular-nums">
                          {formatKrw(submitReceipt.contractTotal)}
                        </strong>
                      </div>
                      {submitReceipt.selectedCardLabel && submitReceipt.selectedCardEstFirstMonth !== undefined && (
                        <div className="pt-2 border-t border-[#e6e8eb] flex items-center justify-between gap-2 text-[12px]">
                          <span className="text-[#666] truncate">
                            카드 예상 ({submitReceipt.selectedCardLabel})
                          </span>
                          <strong className="text-[#333] tabular-nums whitespace-nowrap">
                            월 {formatKrw(submitReceipt.selectedCardEstFirstMonth)}
                          </strong>
                        </div>
                      )}
                    </div>

                    <div className="pt-4 border-t border-[#e6e8eb] space-y-2.5 text-[12.5px]">
                      {!submitReceipt.sameAsContractor && submitReceipt.recipientName && (
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-[#767676] shrink-0">설치자(인수자)</span>
                          <strong className="font-semibold text-[#111] text-right break-keep">
                            {submitReceipt.recipientName}
                            {submitReceipt.recipientPhone ? ` · ${submitReceipt.recipientPhone}` : ""}
                          </strong>
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-[#767676] shrink-0">배송 주소</span>
                        <strong className="font-semibold text-[#111] text-right break-keep">
                          {submitReceipt.deliveryAddress}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[#767676] shrink-0">폐가전 수거</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11.5px] font-bold ${
                            submitReceipt.oldAppliancePickup
                              ? "bg-[#fef1e4] text-[#b45309]"
                              : "bg-[#eceef0] text-[#555]"
                          }`}
                        >
                          {submitReceipt.oldAppliancePickup ? "수거 요청" : "미요청"}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleCloseAppModal}
                      className="w-full py-3.5 rounded-[12px] bg-[#1a1c1e] hover:bg-[#333638] text-white font-bold text-[14.5px] cursor-pointer transition-colors"
                    >
                      확인
                    </button>
                  </aside>
                </div>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto hide-scrollbar px-6 sm:px-8 py-6 sm:py-7">
                  <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_350px] gap-8 lg:gap-11 items-start">
                    {/* Left Column: Product Summary, Benefit, Applicant, Delivery, Next Steps */}
                    <div className="min-w-0">
                      {/* 1. Selected Product */}
                      <div className="flex items-start gap-4 pb-6 border-b border-[#efefef]">
                        <div className="w-[82px] h-[82px] sm:w-[92px] sm:h-[92px] rounded-[12px] bg-[#f7f8fa] flex items-center justify-center p-2 shrink-0 overflow-hidden">
                          <img
                            src={getCutoutThumbUrl(activeVariant)}
                            alt={activeVariant.name}
                            className="w-full h-full object-contain mix-blend-multiply"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-[16px] sm:text-[18px] font-black text-[#111] leading-snug break-keep">
                            {activeVariant.name}
                          </div>
                          <div className="text-[13px] text-[#555]">
                            {activeVariant.sku}
                            {activeVariant.colorName && activeVariant.colorName !== "기본"
                              ? ` · ${activeVariant.colorName}`
                              : ""}
                          </div>
                          <div className="text-[13px] text-[#555]">
                            {activeOption.months === 60 ? "5년" : "6년"}
                            {cleanLabel(activeOption.careCycle)
                              ? ` · ${
                                  cleanLabel(activeOption.careCycle) === "자가관리"
                                    ? "자가관리"
                                    : `${cleanLabel(activeOption.careCycle)} 주기`
                                }`
                              : ""}
                            {cleanLabel(activeOption.careType)
                              ? ` · ${cleanLabel(activeOption.careType)}`
                              : ""}
                          </div>
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                if (openedAppFromList) {
                                  setAppModalOpen(false);
                                  setOpenedAppFromList(false);
                                  if (activeGroupId && activeVariant) {
                                    window.history.replaceState(
                                      { hwlg: "detail", groupId: activeGroupId, sku: activeVariant.sku },
                                      "",
                                      `${window.location.pathname}?model=${encodeURIComponent(activeVariant.sku)}`
                                    );
                                  }
                                  window.scrollTo({ top: 0, behavior: "smooth" });
                                } else {
                                  handleCloseAppModal();
                                }
                              }}
                              className="text-[12.5px] font-semibold text-[#222] underline underline-offset-2 hover:text-[#da0f47] cursor-pointer"
                            >
                              옵션 변경
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* 2. Exclusive Benefit */}
                      <section className="py-6 space-y-3">
                        <h4 className="text-[17px] font-black text-[#111]">전용 혜택</h4>
                        <div className="rounded-[12px] bg-[#fff5f7] px-5 py-4 flex items-center justify-between gap-3">
                          <span className="text-[13.5px] font-semibold text-[#333]">
                            효원상조 회원 전용 10% 할인
                          </span>
                          <strong className="text-[14px] font-extrabold text-[#d61844] whitespace-nowrap">
                            월 -{formatKrw(calcBundle.repQuote.hyowonDiscount)}
                          </strong>
                        </div>
                      </section>

                      {/* 3. Applicant Info (View + Inline Edit; direct input for Guest) */}
                      <section className="pb-6 space-y-3 border-b border-[#efefef]">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-[17px] font-black text-[#111]">신청자 정보</h4>
                          {!memberSession.isGuest &&
                            (!editingApplicant ? (
                              <button
                                type="button"
                                onClick={handleStartEditApplicant}
                                className="px-3 py-1 rounded-[8px] border border-[#dcdfe3] bg-white text-[12px] font-bold text-[#333] hover:bg-[#f4f5f6] cursor-pointer"
                              >
                                수정
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingApplicant(false)}
                                  className="px-3 py-1 rounded-[8px] border border-[#dcdfe3] bg-white text-[12px] font-semibold text-[#555] hover:bg-[#f4f5f6] cursor-pointer"
                                >
                                  취소
                                </button>
                                <button
                                  type="button"
                                  onClick={handleSaveApplicantEdit}
                                  className="px-3 py-1 rounded-[8px] bg-[#1a1c1e] text-white text-[12px] font-bold hover:bg-[#333638] cursor-pointer"
                                >
                                  저장
                                </button>
                              </div>
                            ))}
                        </div>

                        {!memberSession.isGuest && !editingApplicant ? (
                          <div className="rounded-[14px] bg-[#f7f8fa] px-5 py-4 space-y-3 text-[13.5px]">
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-[#767676] shrink-0">이름 · 성별</span>
                              <strong className="font-bold text-[#111] text-right">
                                {memberSession.name} · {memberSession.gender || "확인 중"}
                              </strong>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-[#767676] shrink-0">생년월일</span>
                              <strong className="font-bold text-[#111] text-right tabular-nums">
                                {memberSession.birth || "전산 연동 예정"}
                              </strong>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-[#767676] shrink-0">휴대폰</span>
                              <strong className="font-bold text-[#111] text-right tabular-nums">
                                {memberSession.phone}
                              </strong>
                            </div>
                            <div className="flex items-start justify-between gap-4">
                              <span className="text-[#767676] shrink-0">계약자 주소</span>
                              <strong className="font-bold text-[#111] text-right break-keep">
                                {memberSession.address} {memberSession.detailAddress}
                              </strong>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-[14px] bg-white border border-[#dfe2e6] p-4 space-y-3.5 text-[13.5px]">
                            <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-3">
                              <label className="block space-y-1">
                                <span className="text-[12px] font-bold text-[#444]">이름</span>
                                <input
                                  value={appEditName}
                                  onChange={(e) => setAppEditName(e.target.value)}
                                  placeholder={
                                    memberSession.isGuest
                                      ? "신청자 성명을 직접 입력해 주세요"
                                      : "신청자 이름"
                                  }
                                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#d6d9dd] outline-none focus:border-[#111]"
                                />
                              </label>
                              <label className="block space-y-1">
                                <span className="text-[12px] font-bold text-[#444]">성별</span>
                                <select
                                  value={appEditGender}
                                  onChange={(e) => setAppEditGender(e.target.value)}
                                  className="w-full px-3 py-2.5 rounded-[10px] border border-[#d6d9dd] bg-white outline-none focus:border-[#111]"
                                >
                                  <option value="여성">여성</option>
                                  <option value="남성">남성</option>
                                </select>
                              </label>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <label className="block space-y-1">
                                <span className="text-[12px] font-bold text-[#444]">생년월일</span>
                                <input
                                  value={appEditBirth}
                                  onChange={(e) => setAppEditBirth(formatBirthHyphen(e.target.value))}
                                  inputMode="numeric"
                                  placeholder="1988-06-12"
                                  maxLength={10}
                                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#d6d9dd] outline-none focus:border-[#111] tabular-nums"
                                />
                              </label>
                              <label className="block space-y-1">
                                <span className="text-[12px] font-bold text-[#444]">휴대폰</span>
                                <input
                                  value={appEditPhone}
                                  onChange={(e) => setAppEditPhone(formatPhoneNumber(e.target.value))}
                                  inputMode="numeric"
                                  maxLength={13}
                                  placeholder="010-1234-5678"
                                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#d6d9dd] outline-none focus:border-[#111] tabular-nums"
                                />
                              </label>
                            </div>
                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="text-[12px] font-bold text-[#444]">계약자 주소</span>
                                {appEditZipcode && (
                                  <span className="text-[11px] text-[#767676] tabular-nums">
                                    우편번호 {appEditZipcode}
                                  </span>
                                )}
                              </div>
                              <div className="flex gap-2">
                                <input
                                  value={appEditAddress}
                                  readOnly
                                  onClick={() => openPostcode("contractor")}
                                  placeholder="주소 검색을 눌러 선택해 주세요"
                                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-[10px] border border-[#d6d9dd] bg-[#fafbfc] cursor-pointer outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => openPostcode("contractor")}
                                  className="px-3.5 py-2.5 rounded-[10px] bg-[#1a1c1e] text-white text-[12.5px] font-bold hover:bg-[#333638] shrink-0 cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Search className="w-3.5 h-3.5" />
                                  주소 검색
                                </button>
                              </div>
                            </div>
                            <label className="block space-y-1">
                              <span className="text-[12px] font-bold text-[#444]">상세 주소</span>
                              <input
                                ref={contractorDetailInputRef}
                                value={appEditDetail}
                                onChange={(e) => setAppEditDetail(e.target.value)}
                                placeholder="상세 주소 입력 (동·호수 등)"
                                className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#d6d9dd] outline-none focus:border-[#111]"
                              />
                            </label>
                          </div>
                        )}
                        <p className="text-[11.5px] text-[#767676]">
                          {memberSession.isGuest
                            ? "비회원 로그인 상태입니다. 신청하실 분의 실제 성명·생년월일·연락처·주소를 직접 입력해 주세요."
                            : memberSession.isDevMock
                              ? "체험 회원 기준입니다. 우측 '수정' 버튼으로 정보를 변경할 수 있습니다."
                              : "주소 등 변경이 필요하면 우측 '수정' 버튼을 눌러 주세요."}
                        </p>
                      </section>

                      {/* 4. Delivery Info (Always visible; read-only muted when sameAsContractor) */}
                      <section className="py-6 space-y-4 border-b border-[#efefef]">
                        <h4 className="text-[17px] font-black text-[#111]">배송 정보</h4>
                        <label className="inline-flex items-center gap-2 text-[13.5px] font-bold text-[#111] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sameAsContractor}
                            onChange={(e) => setSameAsContractor(e.target.checked)}
                            className="w-[18px] h-[18px] rounded-[4px] accent-[#111] cursor-pointer"
                          />
                          <span>계약자 정보와 동일</span>
                        </label>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <label className="block space-y-1.5">
                            <span className="text-[13px] font-bold text-[#222]">인수자</span>
                            <input
                              value={
                                sameAsContractor
                                  ? memberSession.isGuest
                                    ? appEditName
                                    : memberSession.name
                                  : recvName
                              }
                              readOnly={sameAsContractor}
                              disabled={sameAsContractor}
                              onChange={(e) => setRecvName(e.target.value)}
                              placeholder="인수자 이름"
                              className={`w-full px-4 py-3 rounded-[10px] border text-[13.5px] outline-none ${
                                sameAsContractor
                                  ? "bg-[#f4f5f6] border-[#e8eaec] text-[#555] cursor-not-allowed"
                                  : "bg-white border-[#d6d9dd] text-[#111] focus:border-[#111]"
                              }`}
                            />
                          </label>
                          <label className="block space-y-1.5">
                            <span className="text-[13px] font-bold text-[#222]">휴대폰</span>
                            <input
                              value={
                                sameAsContractor
                                  ? memberSession.isGuest
                                    ? appEditPhone
                                    : memberSession.phone
                                  : recvPhone
                              }
                              readOnly={sameAsContractor}
                              disabled={sameAsContractor}
                              onChange={(e) => setRecvPhone(formatPhoneNumber(e.target.value))}
                              inputMode="numeric"
                              maxLength={13}
                              placeholder="인수자 휴대폰 번호"
                              className={`w-full px-4 py-3 rounded-[10px] border text-[13.5px] outline-none ${
                                sameAsContractor
                                  ? "bg-[#f4f5f6] border-[#e8eaec] text-[#555] cursor-not-allowed"
                                  : "bg-white border-[#d6d9dd] text-[#111] focus:border-[#111]"
                              }`}
                            />
                          </label>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-bold text-[#222]">배송 주소</span>
                            {!sameAsContractor && recvZipcode && (
                              <span className="text-[11.5px] font-medium text-[#767676] tabular-nums">
                                우편번호 {recvZipcode}
                              </span>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <input
                              value={
                                sameAsContractor
                                  ? memberSession.isGuest
                                    ? appEditZipcode
                                      ? `[${appEditZipcode}] ${appEditAddress}`
                                      : appEditAddress
                                    : memberSession.address
                                  : recvAddress
                              }
                              readOnly
                              onClick={() => openPostcode("delivery")}
                              placeholder="주소 검색을 눌러 기본 주소를 선택해 주세요"
                              className={`flex-1 min-w-0 px-4 py-3 rounded-[10px] border text-[13.5px] outline-none cursor-pointer ${
                                sameAsContractor
                                  ? "bg-[#f4f5f6] border-[#e8eaec] text-[#555]"
                                  : "bg-[#fafbfc] border-[#d6d9dd] text-[#111] focus:border-[#111]"
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => openPostcode("delivery")}
                              className="px-4 py-3 rounded-[10px] bg-[#1a1c1e] hover:bg-[#333638] text-white text-[13px] font-bold shrink-0 cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Search className="w-3.5 h-3.5" />
                              주소 검색
                            </button>
                          </div>
                        </div>

                        <label className="block space-y-1.5">
                          <span className="text-[13px] font-bold text-[#222]">상세 주소</span>
                          <input
                            ref={recvDetailInputRef}
                            value={
                              sameAsContractor
                                ? memberSession.isGuest
                                  ? appEditDetail
                                  : memberSession.detailAddress
                                : recvDetail
                            }
                            readOnly={sameAsContractor}
                            disabled={sameAsContractor}
                            onChange={(e) => setRecvDetail(e.target.value)}
                            placeholder="상세 주소 입력 (동·호수 등)"
                            className={`w-full px-4 py-3 rounded-[10px] border text-[13.5px] outline-none ${
                              sameAsContractor
                                ? "bg-[#f4f5f6] border-[#e8eaec] text-[#555] cursor-not-allowed"
                                : "bg-white border-[#d6d9dd] text-[#111] focus:border-[#111]"
                            }`}
                          />
                        </label>

                        <label className="block space-y-1.5">
                          <span className="text-[13px] font-bold text-[#222]">
                            배송 요청사항 (선택)
                          </span>
                          <input
                            value={deliveryRequest}
                            maxLength={50}
                            onChange={(e) => setDeliveryRequest(e.target.value)}
                            placeholder="희망 배송일 또는 요청사항을 적어 주세요"
                            className="w-full px-4 py-3 rounded-[10px] border border-[#e3e5e8] bg-white text-[13.5px] text-[#111] placeholder:text-[#999] outline-none focus:border-[#111]"
                          />
                        </label>

                        <label className="inline-flex items-center gap-2 text-[13.5px] text-[#333] pt-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={oldAppliancePickup}
                            onChange={(e) => setOldAppliancePickup(e.target.checked)}
                            className="w-[17px] h-[17px] rounded-[4px] accent-[#111] cursor-pointer"
                          />
                          <span>폐가전 수거 요청</span>
                        </label>
                      </section>

                      {/* 5. Post-application process steps */}
                      <section className="pt-6 pb-2 space-y-4">
                        <h4 className="text-[17px] font-black text-[#111]">
                          신청 후 이렇게 진행돼요
                        </h4>
                        <ol className="space-y-4">
                          {[
                            {
                              step: 1,
                              title: "LG전자 고객센터 해피콜",
                              desc: "신청 당일 또는 다음 날 1544-7777에서 계약 안내 전화를 드릴 예정입니다.",
                            },
                            {
                              step: 2,
                              title: "통화 녹취로 계약 진행",
                              desc: "제품과 구독료를 확인한 후 녹취로 계약합니다. 신용 심사 기준에 미달하면 청약이 어려울 수 있습니다.",
                            },
                            {
                              step: 3,
                              title: "희망일 확인 후 배송",
                              desc: "계약 완료 후 희망하시는 날짜와 설치 가능 일정을 맞춰 배송합니다.",
                            },
                          ].map((item) => (
                            <li key={item.step} className="flex items-start gap-3">
                              <span className="w-6 h-6 rounded-full bg-[#f1f2f4] text-[#444] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                                {item.step}
                              </span>
                              <div className="space-y-0.5">
                                <div className="text-[14px] font-bold text-[#111]">
                                  {item.title}
                                </div>
                                <p className="text-[12.5px] text-[#666] leading-relaxed break-keep">
                                  {item.desc}
                                </p>
                              </div>
                            </li>
                          ))}
                        </ol>
                      </section>
                    </div>

                    {/* Right Column: Sticky Application Summary & Submit CTA */}
                    <aside className="lg:sticky lg:top-0 self-start space-y-4">
                      <h4 className="text-[17px] font-black text-[#111]">신청 정보</h4>

                      <div className="rounded-[14px] bg-[#f7f8fa] p-5 space-y-3 text-[13.5px]">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[#666]">일반회원가</span>
                          <span className="text-[#777] line-through tabular-nums">
                            월 {formatKrw(calcBundle.repQuote.normalMonthly)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 text-[#d61844] font-semibold">
                          <span>효원상조 회원 10% 할인</span>
                          <span className="tabular-nums">
                            -{formatKrw(calcBundle.repQuote.hyowonDiscount)}
                          </span>
                        </div>

                        <div className="border-t border-[#e8eaed] pt-3 flex items-center justify-between gap-3">
                          <span className="font-extrabold text-[#111] text-[14px]">
                            효원 할인가
                          </span>
                          <strong className="text-[20px] font-black text-[#d61844] tracking-tight tabular-nums">
                            월 {formatKrw(calcBundle.repQuote.hyowonFee)}
                          </strong>
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-1">
                          <span className="text-[13px] text-[#555]">
                            구독 총 요금 · {calcBundle.months}개월
                          </span>
                          <strong className="text-[14px] font-extrabold text-[#111] tabular-nums">
                            {formatKrw(calcBundle.repQuote.contractTotal)}
                          </strong>
                        </div>

                        {appliedCardKey && calcBundle.appliedCardDoc && calcBundle.appliedTier && (
                          <div className="pt-2.5 mt-1 border-t border-[#e8eaed] space-y-0.5 text-[12px]">
                            <div className="flex items-center justify-between gap-2 text-[#444]">
                              <span>내 카드 예상 월액</span>
                              <strong className="text-[#d61844] tabular-nums">
                                월 {formatKrw(calcBundle.appliedQuote.firstMonthNet)}
                              </strong>
                            </div>
                            <div className="text-[11px] text-[#767676]">
                              {calcBundle.appliedCardDoc.cardCompany}{" "}
                              {calcBundle.appliedCardDoc.cardName} · 계약액과 분리 안내
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Expandable Consent Details */}
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setAppConsentOpen((v) => !v)}
                          className="w-full py-2 flex items-center justify-between text-[13px] text-[#555] hover:text-[#111] cursor-pointer"
                        >
                          <span>서비스 신청 동의 내용</span>
                          <ChevronDown
                            className={`w-4 h-4 transition-transform ${
                              appConsentOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {appConsentOpen && (
                          <div className="mt-1 mb-2 p-3.5 rounded-[10px] bg-[#f7f8fa] text-[11.5px] text-[#555] leading-relaxed space-y-1.5">
                            <p>
                              <strong>제공받는 자:</strong> LG전자(주) 및 위탁 설치·상담센터
                            </p>
                            <p>
                              <strong>제공 항목:</strong> 성명, 휴대폰 번호, 계약자/배송지 주소, 선택 제품·옵션 정보, 배송 요청사항
                            </p>
                            <p>
                              <strong>이용 목적:</strong> 가전구독 해피콜 상담, 신용 심사 및 녹취 계약 진행, 제품 설치·배송 안내
                            </p>
                            <p>
                              ※ 최종 계약은 LG전자 고객센터(1544-7777) 해피콜 통화 시 확정됩니다.
                            </p>
                          </div>
                        )}

                        <label className="flex items-center gap-2.5 py-2 text-[13px] font-semibold text-[#111] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={appAgree}
                            onChange={(e) => setAppAgree(e.target.checked)}
                            className="w-[18px] h-[18px] rounded-[4px] accent-[#111] shrink-0 cursor-pointer"
                          />
                          <span>[필수] 서비스 신청 내용 확인 및 동의</span>
                        </label>
                      </div>

                      <p className="text-[11.5px] text-[#767676] leading-relaxed">
                        {memberSession.isDevMock
                          ? "체험용 정보만 사용해 주세요. 입력값은 외부로 전송되지 않습니다."
                          : "원하시는 진행 방식을 선택해 주세요. 최종 계약은 해피콜 통화 녹취로 진행됩니다."}
                      </p>

                      <div className="hidden lg:flex flex-col gap-2.5">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleSubmitApp("consult")}
                          className="w-full py-3 px-4 rounded-[12px] border-[1.5px] border-[#1f2421] bg-white hover:bg-[#f6f7f6] text-[#1f2421] font-bold text-[14.5px] cursor-pointer transition-colors disabled:opacity-50"
                        >
                          {submitting && submittingType === "consult"
                            ? "접수 중..."
                            : "상담받고 신청하기"}
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleSubmitApp("direct")}
                          className="w-full py-3.5 px-4 rounded-[12px] bg-[#d61844] hover:bg-[#b81138] text-white font-bold text-[14.5px] cursor-pointer transition-colors disabled:opacity-50"
                        >
                          {submitting && submittingType === "direct"
                            ? "접수 중..."
                            : "상담없이 다이렉트 접수"}
                        </button>
                      </div>
                    </aside>
                  </div>
                </div>

                {/* Mobile sticky bottom CTA only */}
                <div className="lg:hidden px-4 py-3 border-t border-[#efefef] bg-white space-y-2.5 shrink-0">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[11.5px] text-[#767676]">효원 할인가</span>
                    <span className="text-[16px] font-black text-[#d61844] tabular-nums">
                      월 {formatKrw(calcBundle.repQuote.hyowonFee)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSubmitApp("consult")}
                      className="py-3 px-2 rounded-[11px] border-[1.5px] border-[#1f2421] bg-white hover:bg-[#f6f7f6] text-[#1f2421] font-bold text-[12.5px] leading-tight cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {submitting && submittingType === "consult"
                        ? "접수 중..."
                        : "상담받고 신청하기"}
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSubmitApp("direct")}
                      className="py-3 px-2 rounded-[11px] bg-[#d61844] hover:bg-[#b81138] text-white font-bold text-[12.5px] leading-tight cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {submitting && submittingType === "direct"
                        ? "접수 중..."
                        : "상담없이 다이렉트 접수"}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {/* Exit Confirmation Modal (first page hardware/browser back button) */}
      {exitConfirmOpen && (
        <div
          className="fixed inset-0 z-[150] bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white rounded-[18px] w-full max-w-[340px] p-6 text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3 className="text-[17px] font-black text-[#111]">페이지를 나가시겠습니까?</h3>
              <p className="text-[13px] text-[#666] leading-relaxed">
                뒤로 가시면 효원상조 회원전용
                <br />
                LG 가전구독 화면이 닫힙니다.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setExitConfirmOpen(false)}
                className="py-2.5 rounded-[10px] border border-[#d6d9dd] bg-white text-[13.5px] font-bold text-[#222] hover:bg-[#f6f7f8] cursor-pointer"
              >
                계속 둘러보기
              </button>
              <button
                type="button"
                onClick={handleConfirmExit}
                className="py-2.5 rounded-[10px] bg-[#da0f47] hover:bg-[#b80c3b] text-[13.5px] font-bold text-white cursor-pointer"
              >
                나가기
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Quick Consultation Modal (Product Selection During Consultation) */}
      {quickConsultOpen && (
        <div
          className="fixed inset-0 z-[140] bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white rounded-[20px] w-full max-w-[460px] max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#eceff1] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-[#da0f47]" />
                <h3 className="text-[17px] font-black text-[#111]">빠른 상담 신청</h3>
              </div>
              <button
                type="button"
                onClick={closeQuickConsult}
                className="p-1.5 rounded-lg hover:bg-[#f4f5f6] text-[#555] cursor-pointer"
                aria-label="닫기"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {qcDone ? (
              <div className="p-7 text-center space-y-5">
                <div className="w-14 h-14 mx-auto rounded-full bg-[#eaf7f0] flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8 text-[#1a7f4e]" />
                </div>
                <div className="space-y-1.5">
                  <h4 className="text-[19px] font-black text-[#111]">빠른 상담 신청이 접수되었습니다</h4>
                  <p className="text-[13.5px] text-[#5f666c] leading-relaxed break-keep">
                    담당 상담사가 빠른 시일 내 연락드려
                    <br />
                    원하시는 제품 선택과 회원 혜택을 안내해 드리겠습니다.
                  </p>
                </div>
                <div className="rounded-[12px] bg-[#f7f8fa] p-4 text-left text-[12.5px] space-y-1.5">
                  <div className="flex justify-between gap-3">
                    <span className="text-[#767676]">신청자</span>
                    <strong className="text-[#111]">{qcName.trim()}</strong>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[#767676]">연락처</span>
                    <strong className="text-[#111] tabular-nums">{qcPhone.trim()}</strong>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[#767676]">제품 선택</span>
                    <strong className="text-[#da0f47] text-right">
                      {qcWishModel.trim() ? `상담 시 진행 (희망: ${qcWishModel.trim()})` : "상담 시 진행"}
                    </strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeQuickConsult}
                  className="w-full py-3 rounded-[12px] bg-[#1a1c1e] hover:bg-[#333638] text-white text-[14px] font-bold cursor-pointer"
                >
                  확인
                </button>
              </div>
            ) : (
              <>
                <div className="p-6 overflow-y-auto hide-scrollbar space-y-4 text-[13.5px] bg-[#f4f6f8]">
                  <div className="rounded-[12px] bg-[#fff5f7] border border-[#f5d0da] px-4 py-3 text-[12.5px] text-[#7a1d35] leading-relaxed break-keep">
                    제품 선택은 <strong>상담 시 전문 상담사와 함께 진행</strong>됩니다. 베스트 목록 외 LG전자 공식 홈페이지 모델도 편하게 문의해 주세요.
                  </div>

                  <div className="rounded-[14px] bg-white border border-[#dce1e5] p-4 space-y-3.5 shadow-sm">
                    <label className="block space-y-1.5">
                      <span className="text-[12.5px] font-bold text-[#222]">
                        성함 <span className="text-[#da0f47]">*</span>
                      </span>
                      <input
                        value={qcName}
                        onChange={(e) => setQcName(e.target.value)}
                        placeholder="성함을 입력해 주세요"
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#d6d9dd] outline-none focus:border-[#111]"
                      />
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-[12.5px] font-bold text-[#222]">
                        휴대폰 번호 <span className="text-[#da0f47]">*</span>
                      </span>
                      <input
                        value={qcPhone}
                        onChange={(e) => setQcPhone(formatPhoneNumber(e.target.value))}
                        inputMode="numeric"
                        maxLength={13}
                        placeholder="010-1234-5678"
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#d6d9dd] outline-none focus:border-[#111] tabular-nums"
                      />
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-[12.5px] font-bold text-[#222]">
                        관심 품목 / 모델명 <span className="text-[#888] font-medium">(선택)</span>
                      </span>
                      <input
                        value={qcWishModel}
                        onChange={(e) => setQcWishModel(e.target.value)}
                        placeholder="예: 정수기, 냉장고 또는 모델명 (상담 시 선택 가능)"
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#d6d9dd] outline-none focus:border-[#111]"
                      />
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-[12.5px] font-bold text-[#222]">
                        상담 요청 메모 <span className="text-[#888] font-medium">(선택)</span>
                      </span>
                      <textarea
                        value={qcMemo}
                        onChange={(e) => setQcMemo(e.target.value)}
                        rows={2}
                        maxLength={200}
                        placeholder="예: 오후 통화 희망, 기존 가전 수거 여부 문의 등"
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#d6d9dd] outline-none focus:border-[#111] resize-none"
                      />
                    </label>
                  </div>

                  <label className="flex items-start gap-2 text-[12px] text-[#4c544f] cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={qcAgree}
                      onChange={(e) => setQcAgree(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-[#da0f47] shrink-0"
                    />
                    <span>[필수] 빠른 상담 안내를 위한 성명·연락처 수집 및 이용에 동의합니다.</span>
                  </label>
                </div>

                <div className="px-6 py-4 border-t border-[#eceff1] flex items-center gap-2.5 shrink-0 bg-[#fafbfc]">
                  <button
                    type="button"
                    onClick={closeQuickConsult}
                    className="flex-1 py-3 rounded-[12px] border border-[#d6d9dd] bg-white text-[14px] font-bold text-[#333] hover:bg-[#f4f5f6] cursor-pointer"
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    disabled={qcSubmitting}
                    onClick={handleSubmitQuickConsult}
                    className="flex-[1.5] py-3 rounded-[12px] bg-[#da0f47] hover:bg-[#b80c3b] text-white text-[14px] font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {qcSubmitting ? "접수 중..." : "상담 신청하기"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      <DaumPostcodeModal
        open={postcodeTarget === "delivery" || postcodeTarget === "contractor"}
        onClose={closePostcode}
        onSelect={handleSelectPostcode}
      />
    </div>
  );
}
