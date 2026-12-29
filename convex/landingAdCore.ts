// Shared pure analytics core for landing-level ad tracking.
// Safe to import from Convex backend, frontend helpers, and Vitest unit tests.

export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const AD_SESSION_IDLE_MS = 30 * 60 * 1000; // 30 minutes idle timeout

export const ALLOWED_AD_EVENTS = [
  "view",
  "open",
  "start",
  "submit",
  "success",
  "closed",
  "invalid",
  "consentMissing",
  "rateLimit",
  "otherError",
  "terms",
  "catalog",
  "product",
  "faq",
] as const;

export type AdEventName = (typeof ALLOWED_AD_EVENTS)[number];

export const SEQUENTIAL_FUNNEL_STAGES: readonly AdEventName[] = [
  "view",
  "open",
  "start",
  "submit",
  "success",
];

export const NON_SUCCESS_BEHAVIORS: readonly AdEventName[] = [
  "closed",
  "invalid",
  "consentMissing",
  "rateLimit",
  "otherError",
  "terms",
  "catalog",
  "product",
  "faq",
];

export type MediaFilter =
  | "paid_all"
  | "instagram"
  | "facebook"
  | "naver"
  | "daangn"
  | "other"
  | "all";

export type PeriodPreset = "today" | "yesterday" | "7d" | "30d" | "custom";

export type LandingSortKey = "default" | "spend" | "leads" | "cvr" | "cpa";

export type AttributionType =
  | "paid_utm"
  | "paid_mapping"
  | "paid_unidentified"
  | "organic_direct"
  | "external_lead_form"
  | "unknown";

export type DataCollectionStatus =
  | "ready"
  | "zero_data"
  | "no_spend"
  | "not_installed"
  | "partial"
  | "expired"
  | "sync_error"
  | "permission_denied";

export const REGISTERED_PAID_MEDIUMS = new Set([
  "paid_social",
  "paidsocial",
  "cpc",
  "ppc",
  "paid",
  "display",
  "banner",
  "sa",
  "gfa",
  "moment",
  "powerlink",
  "cpm",
  "da",
  "ad",
  "ads",
]);

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function normalizeLandingPath(rawPath?: string | null): string {
  if (!rawPath) return "/";
  const trimmed = String(rawPath).trim();
  if (!trimmed) return "/";
  const noQuery = trimmed.split("?")[0].split("#")[0];
  let clean = noQuery.toLowerCase();
  if (!clean.startsWith("/")) {
    clean = `/${clean}`;
  }
  if (clean.length > 1) {
    clean = clean.replace(/\/+$/, "");
  }
  return clean || "/";
}

/**
 * Resolves a raw visit path (including trailing slashes or partner subpaths like
 * `/lg-special/partner1`) to the canonical normalized landing path if present in `knownPaths`.
 */
export function resolveCanonicalLandingPath(
  rawPath: string | null | undefined,
  knownPaths: ReadonlySet<string>
): string | undefined {
  const norm = normalizeLandingPath(rawPath);
  if (knownPaths.has(norm)) return norm;
  if (norm === "/") return undefined;
  const segments = norm.split("/").filter(Boolean);
  if (segments.length >= 2) {
    const first = `/${segments[0]}`;
    if (knownPaths.has(first)) return first;
  }
  return undefined;
}

/**
 * Maps a `trafficSource` classification (channel + isPaidAd + optional UTM) into
 * the ad analytics platform filter taxonomy so paid ad traffic without UTM tags
 * (e.g. Kakao AdFit via UA, Daangn in-app) is classified consistently with Statistics.
 */
export function mapTrafficChannelToAdPlatform(input: {
  channel?: string | null;
  isPaidAd?: boolean;
  utmSource?: string | null;
  utmMedium?: string | null;
}): {
  platform: "instagram" | "facebook" | "naver" | "daangn" | "other" | "direct";
  isPaid: boolean;
  attributionType: AttributionType;
} {
  const ch = (input.channel || "").trim().toLowerCase();
  if (ch === "instagram_ad") {
    return { platform: "instagram", isPaid: true, attributionType: "paid_utm" };
  }
  if (ch === "instagram") {
    return { platform: "instagram", isPaid: false, attributionType: "organic_direct" };
  }
  if (ch === "meta_ad") {
    return { platform: "facebook", isPaid: true, attributionType: "paid_utm" };
  }
  if (ch === "facebook") {
    return { platform: "facebook", isPaid: false, attributionType: "organic_direct" };
  }
  if (ch === "naver_ad") {
    return { platform: "naver", isPaid: true, attributionType: "paid_utm" };
  }
  if (ch.startsWith("naver")) {
    return { platform: "naver", isPaid: false, attributionType: "organic_direct" };
  }
  if (ch === "daangn_ad") {
    return { platform: "daangn", isPaid: true, attributionType: "paid_utm" };
  }
  if (input.isPaidAd) {
    return { platform: "other", isPaid: true, attributionType: "paid_utm" };
  }
  return classifyAdPlatform({
    utmSource: input.utmSource,
    utmMedium: input.utmMedium,
  });
}

export function normalizeChannelSubdomain(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === "본사" || trimmed === "default") return undefined;
  return trimmed.toLowerCase();
}

export function normalizePhoneDigits(raw?: string | null): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("82") && digits.length >= 11) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function isValidKoreanPhoneDigits(digits: string): boolean {
  return /^01[016789]\d{7,8}$/.test(digits);
}

export function kstDayKey(timestampMs: number): string {
  return new Date(timestampMs + KST_OFFSET_MS).toISOString().slice(0, 10);
}

export function kstTimestampLabel(timestampMs: number): string {
  return new Date(timestampMs + KST_OFFSET_MS).toISOString().slice(0, 19).replace("T", " ");
}

export function kstDayStartMs(dateKst: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKst)) {
    throw new Error(`유효하지 않은 KST 날짜 형식입니다: ${dateKst}`);
  }
  const [y, m, d] = dateKst.split("-").map(Number);
  return Date.UTC(y, m - 1, d, 0, 0, 0, 0) - KST_OFFSET_MS;
}

export function addKstDays(dateKst: string, days: number): string {
  const ms = kstDayStartMs(dateKst) + days * DAY_MS;
  return kstDayKey(ms);
}

export interface KstDateRange {
  startDay: string; // YYYY-MM-DD (inclusive)
  endDay: string; // YYYY-MM-DD (inclusive)
  startMs: number; // >= startDay 00:00:00 KST
  endExclusiveMs: number; // < (endDay + 1) 00:00:00 KST
  days: string[];
  includesToday: boolean;
}

export function resolveKstDateRange(
  preset: PeriodPreset,
  customStart?: string,
  customEnd?: string,
  nowMs: number = Date.now()
): KstDateRange {
  const today = kstDayKey(nowMs);
  let startDay = today;
  let endDay = today;

  if (preset === "yesterday") {
    startDay = addKstDays(today, -1);
    endDay = startDay;
  } else if (preset === "7d") {
    startDay = addKstDays(today, -6);
    endDay = today;
  } else if (preset === "30d") {
    startDay = addKstDays(today, -29);
    endDay = today;
  } else if (preset === "custom" && customStart && customEnd) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(customStart) && /^\d{4}-\d{2}-\d{2}$/.test(customEnd)) {
      startDay = customStart <= customEnd ? customStart : customEnd;
      endDay = customStart <= customEnd ? customEnd : customStart;
    }
  }

  // Cap maximum range to 90 days for bounded query safety
  const startMs = kstDayStartMs(startDay);
  const rawEndMs = kstDayStartMs(endDay);
  const daySpan = Math.floor((rawEndMs - startMs) / DAY_MS);
  if (daySpan > 89) {
    startDay = addKstDays(endDay, -89);
  }

  const finalStartMs = kstDayStartMs(startDay);
  const endExclusiveMs = kstDayStartMs(endDay) + DAY_MS;

  const days: string[] = [];
  for (let cursor = startDay; cursor <= endDay; cursor = addKstDays(cursor, 1)) {
    days.push(cursor);
  }

  return {
    startDay,
    endDay,
    startMs: finalStartMs,
    endExclusiveMs,
    days,
    includesToday: endDay >= today && startDay <= today,
  };
}

export function classifyAdPlatform(input: {
  utmSource?: string | null;
  utmMedium?: string | null;
  hasVerifiedMapping?: boolean;
  isExternalLeadForm?: boolean;
}): {
  platform: "instagram" | "facebook" | "naver" | "daangn" | "other" | "direct";
  isPaid: boolean;
  attributionType: AttributionType;
} {
  if (input.isExternalLeadForm) {
    return { platform: "daangn", isPaid: false, attributionType: "external_lead_form" };
  }

  const s = (input.utmSource || "").trim().toLowerCase();
  const m = (input.utmMedium || "").trim().toLowerCase();
  const isPaidMedium = REGISTERED_PAID_MEDIUMS.has(m);

  let platform: "instagram" | "facebook" | "naver" | "daangn" | "other" | "direct" = "direct";
  if (["instagram", "insta", "ig", "인스타", "인스타그램"].includes(s)) {
    platform = "instagram";
  } else if (["facebook", "fb", "meta", "페이스북", "메타"].includes(s)) {
    platform = "facebook";
  } else if (["naver", "naver_sa", "naver_gfa", "powerlink", "네이버"].includes(s)) {
    platform = "naver";
  } else if (["daangn", "karrot", "daangn_ad", "당근", "당근마켓"].includes(s)) {
    platform = "daangn";
  } else if (s) {
    platform = "other";
  }

  if (input.hasVerifiedMapping) {
    return {
      platform: platform === "direct" ? "other" : platform,
      isPaid: true,
      attributionType: "paid_mapping",
    };
  }

  if (s && isPaidMedium) {
    return { platform, isPaid: true, attributionType: "paid_utm" };
  }

  if (platform === "direct" && !m) {
    return { platform: "direct", isPaid: false, attributionType: "organic_direct" };
  }

  if (s || m) {
    return { platform, isPaid: false, attributionType: "organic_direct" };
  }

  return { platform: "direct", isPaid: false, attributionType: "unknown" };
}

export function matchesMediaFilter(
  filter: MediaFilter,
  item: { platform?: string; isPaid?: boolean }
): boolean {
  if (filter === "all") return true;
  if (filter === "paid_all") return Boolean(item.isPaid);
  return Boolean(item.isPaid) && item.platform === filter;
}

export function sanitizeUtmTag(raw?: string | null, maxLen = 80): string | undefined {
  if (!raw) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed.length > maxLen) return undefined;
  // Block PII-like tokens, email, phone, URLs, control chars
  if (/[<>@\x00-\x1f\x7f]/.test(trimmed)) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return undefined;
  if (/01\d[-.\s]?\d{3,4}[-.\s]?\d{4}/.test(trimmed)) return undefined;
  return trimmed;
}

export function isBotUserAgent(ua?: string | null): boolean {
  if (!ua) return false;
  return /bot|crawler|spider|slurp|yeti|daumoa|bingbot|googlebot|kakaotalk-scrap|facebookexternalhit|facebot|twitterbot|slackbot|discordbot|telegrambot|whatsapp|petalbot|semrushbot|ahrefsbot|mj12bot|bytespider|headlesschrome|lighthouse|pingdom|uptimerobot/i.test(
    ua
  );
}

export interface ComputedAdMetrics {
  spend: number | null;
  impressions: number | null;
  linkClicks: number | null;
  lpv: number | null;
  browsers: number;
  leads: number;
  uniqueApplicants: number;
  ctr: number | null; // %
  cpc: number | null; // KRW rounded
  costPerVisit: number | null; // KRW rounded
  cvr: number | null; // % (uncapped!)
  cvrOver100: boolean;
  cpa: number | null; // KRW rounded
}

export function computeAdMetrics(input: {
  spend: number | null;
  impressions: number | null;
  linkClicks: number | null;
  lpv: number | null;
  browsers: number;
  leads: number;
  uniqueApplicants: number;
  costAllowed?: boolean;
}): ComputedAdMetrics {
  const costAllowed = input.costAllowed !== false;
  const spend = costAllowed && input.spend !== null && Number.isFinite(input.spend) ? Math.round(input.spend) : null;
  const impressions =
    input.impressions !== null && Number.isFinite(input.impressions) ? Math.round(input.impressions) : null;
  const linkClicks =
    input.linkClicks !== null && Number.isFinite(input.linkClicks) ? Math.round(input.linkClicks) : null;
  const lpv = input.lpv !== null && Number.isFinite(input.lpv) ? Math.round(input.lpv) : null;

  const ctr =
    impressions !== null && impressions > 0 && linkClicks !== null
      ? round2((linkClicks / impressions) * 100)
      : null;

  const cpc =
    costAllowed && spend !== null && linkClicks !== null && linkClicks > 0
      ? Math.round(spend / linkClicks)
      : null;

  const costPerVisit =
    costAllowed && spend !== null && input.browsers > 0
      ? Math.round(spend / input.browsers)
      : null;

  const cvr = input.browsers > 0 ? round2((input.uniqueApplicants / input.browsers) * 100) : null;

  const cpa =
    costAllowed && spend !== null && input.uniqueApplicants > 0
      ? Math.round(spend / input.uniqueApplicants)
      : null;

  return {
    spend,
    impressions,
    linkClicks,
    lpv,
    browsers: input.browsers,
    leads: input.leads,
    uniqueApplicants: input.uniqueApplicants,
    ctr,
    cpc,
    costPerVisit,
    cvr,
    cvrOver100: cvr !== null && cvr > 100,
    cpa,
  };
}

export interface FunnelStageRow {
  stage: AdEventName;
  label: string;
  count: number;
  dropCount: number | null;
  dropRate: number | null; // %
  stepConversionRate: number | null; // %
  skippedRawCount: number;
}

export const FUNNEL_STAGE_LABELS: Record<AdEventName, string> = {
  view: "방문",
  open: "신청창 열기",
  start: "입력 시작",
  submit: "제출 시도",
  success: "성공 화면",
  closed: "창 닫기",
  invalid: "입력 오류",
  consentMissing: "동의 누락",
  rateLimit: "재시도 제한",
  otherError: "기타 오류",
  terms: "조건 노출",
  catalog: "상품 영역 도달",
  product: "상품 클릭",
  faq: "FAQ 열기",
};

export interface BrowserEventRecord {
  eventName: AdEventName;
  serverTime: number;
}

export interface SequentialFunnelResult {
  stages: FunnelStageRow[];
  largestDropStage: {
    fromLabel: string;
    toLabel: string;
    dropCount: number;
    dropRate: number | null;
  } | null;
  nonSuccessBehaviors: Record<string, number>;
  nonSuccessBrowserCount: number;
  totalBrowsers: number;
  successBrowsers: number;
}

/**
 * Computes strict sequential funnel counts per browser/journey:
 * - Each step is counted only if the browser reached ALL prior stages in order.
 * - Never backfills missing prior stages from later events.
 * - Skipped/out-of-order raw counts are returned separately.
 * - Non-success behaviors are counted exclusively on browsers without a `success` event,
 *   and may overlap across categories.
 */
export function computeSequentialFunnel(
  eventsByBrowser: Map<string, BrowserEventRecord[]>,
  options?: { inlineFormOpen?: boolean }
): SequentialFunnelResult {
  const stageCounts: Record<string, number> = {};
  const skippedCounts: Record<string, number> = {};
  for (const s of SEQUENTIAL_FUNNEL_STAGES) {
    stageCounts[s] = 0;
    skippedCounts[s] = 0;
  }

  const nonSuccessBehaviors: Record<string, number> = {};
  for (const b of NON_SUCCESS_BEHAVIORS) {
    nonSuccessBehaviors[b] = 0;
  }

  let successBrowsers = 0;
  let nonSuccessBrowserCount = 0;

  for (const [, events] of eventsByBrowser.entries()) {
    const sorted = [...events].sort((a, b) => a.serverTime - b.serverTime);
    const seenAll = new Set(sorted.map((e) => e.eventName));

    // Strict sequential match: advance index when eventName matches next required stage
    let seqIdx = 0;
    for (const ev of sorted) {
      if (seqIdx < SEQUENTIAL_FUNNEL_STAGES.length && ev.eventName === SEQUENTIAL_FUNNEL_STAGES[seqIdx]) {
        seqIdx += 1;
      }
    }

    for (let i = 0; i < SEQUENTIAL_FUNNEL_STAGES.length; i++) {
      const st = SEQUENTIAL_FUNNEL_STAGES[i];
      if (i < seqIdx) {
        stageCounts[st] += 1;
      } else if (seenAll.has(st)) {
        skippedCounts[st] += 1;
      }
    }

    const reachedSuccess = seenAll.has("success");
    if (reachedSuccess) {
      successBrowsers += 1;
    } else {
      nonSuccessBrowserCount += 1;
      for (const b of NON_SUCCESS_BEHAVIORS) {
        if (seenAll.has(b)) {
          nonSuccessBehaviors[b] += 1;
        }
      }
    }
  }

  const stages: FunnelStageRow[] = SEQUENTIAL_FUNNEL_STAGES.map((stage, idx) => {
    const count = stageCounts[stage];
    const prev = idx > 0 ? stageCounts[SEQUENTIAL_FUNNEL_STAGES[idx - 1]] : null;
    const dropCount = prev !== null ? prev - count : null;
    const dropRate = prev !== null && prev > 0 && dropCount !== null ? round2((dropCount / prev) * 100) : null;
    const stepConversionRate = prev !== null && prev > 0 ? round2((count / prev) * 100) : null;
    const label =
      stage === "open" && options?.inlineFormOpen ? "폼 노출" : FUNNEL_STAGE_LABELS[stage];
    return {
      stage,
      label,
      count,
      dropCount,
      dropRate,
      stepConversionRate,
      skippedRawCount: skippedCounts[stage],
    };
  });

  let largestDropStage: SequentialFunnelResult["largestDropStage"] = null;
  for (let i = 1; i < stages.length; i++) {
    const st = stages[i];
    if (st.dropCount !== null && st.dropCount > 0) {
      if (!largestDropStage || st.dropCount > largestDropStage.dropCount) {
        largestDropStage = {
          fromLabel: stages[i - 1].label,
          toLabel: st.label,
          dropCount: st.dropCount,
          dropRate: st.dropRate,
        };
      }
    }
  }

  return {
    stages,
    largestDropStage,
    nonSuccessBehaviors,
    nonSuccessBrowserCount,
    totalBrowsers: eventsByBrowser.size,
    successBrowsers,
  };
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  // Neutralize CSV formula injection (Excel / Sheets)
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    s = `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildCsvDocument(headers: string[], rows: unknown[][]): string {
  const bom = "\uFEFF";
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  return bom + lines.join("\r\n");
}

export interface ParsedSpendRow {
  rowIndex: number;
  dateKst: string;
  platform: string;
  accountId: string;
  campaignId?: string;
  adsetId?: string;
  adId?: string;
  landingPath?: string;
  normalizedPath?: string;
  channelCode?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  currency: string;
  spend?: number;
  impressions?: number;
  linkClicks?: number;
  lpv?: number;
  breakdown: "ad" | "adset" | "campaign" | "total";
  dedupeKey: string;
  allocationConflict?: boolean;
  error?: string;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

function parseOptionalNonNegNumber(raw: string | undefined): { value?: number; error?: string } {
  if (raw === undefined || raw === "") return { value: undefined }; // Blank = unprovided
  const cleaned = raw.replace(/,/g, "").trim();
  if (cleaned === "") return { value: undefined };
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) {
    return { error: `숫자 형식 오류: "${raw}"` };
  }
  return { value: num };
}

export function parseSpendCsv(csvText: string): {
  rows: ParsedSpendRow[];
  errors: string[];
  duplicateKeys: string[];
  conflictKeys: string[];
} {
  const normalized = csvText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      rows: [],
      errors: ["헤더와 최소 1개 이상의 데이터 행이 필요합니다."],
      duplicateKeys: [],
      conflictKeys: [],
    };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const colIdx = (name: string) => headers.indexOf(name.toLowerCase());

  const requiredCols = ["date_kst", "platform", "account_id", "currency"];
  const missingCols = requiredCols.filter((c) => colIdx(c) === -1);
  if (missingCols.length > 0) {
    return {
      rows: [],
      errors: [`필수 컬럼 누락: ${missingCols.join(", ")}`],
      duplicateKeys: [],
      conflictKeys: [],
    };
  }

  const getCell = (cells: string[], name: string): string => {
    const idx = colIdx(name);
    return idx >= 0 && idx < cells.length ? cells[idx].trim() : "";
  };

  const rows: ParsedSpendRow[] = [];
  const errors: string[] = [];
  const seenKeyMap = new Map<string, ParsedSpendRow>();
  const duplicateKeys: string[] = [];
  const conflictTargetMap = new Map<string, Set<string>>();

  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const dateKst = getCell(cells, "date_kst");
    const platform = getCell(cells, "platform").toLowerCase();
    const accountId = getCell(cells, "account_id");
    const campaignId = getCell(cells, "campaign_id") || undefined;
    const adsetId = getCell(cells, "adset_id") || undefined;
    const adId = getCell(cells, "ad_id") || undefined;
    const landingPath = getCell(cells, "landing_path") || undefined;
    const normalizedPath = landingPath ? normalizeLandingPath(landingPath) : undefined;
    const channelCode = normalizeChannelSubdomain(getCell(cells, "channel_code")) || undefined;
    const utmSource = getCell(cells, "utm_source") || undefined;
    const utmMedium = getCell(cells, "utm_medium") || undefined;
    const utmCampaign = getCell(cells, "utm_campaign") || undefined;
    const utmContent = getCell(cells, "utm_content") || undefined;
    const currency = (getCell(cells, "currency") || "KRW").toUpperCase();

    const rowErrors: string[] = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKst)) {
      rowErrors.push(`날짜 형식 오류 (${dateKst})`);
    }
    if (!platform) rowErrors.push("매체(platform) 누락");
    if (!accountId) rowErrors.push("광고계정(account_id) 누락");
    if (!/^[A-Z]{3}$/.test(currency)) {
      rowErrors.push(`통화 코드 오류 (${currency})`);
    }

    const spendRes = parseOptionalNonNegNumber(getCell(cells, "spend"));
    const impRes = parseOptionalNonNegNumber(getCell(cells, "impressions"));
    const clkRes = parseOptionalNonNegNumber(getCell(cells, "link_clicks"));
    const lpvRes = parseOptionalNonNegNumber(getCell(cells, "lpv"));

    for (const r of [spendRes, impRes, clkRes, lpvRes]) {
      if (r.error) rowErrors.push(r.error);
    }

    const breakdown: ParsedSpendRow["breakdown"] = adId
      ? "ad"
      : adsetId
        ? "adset"
        : campaignId
          ? "campaign"
          : "total";

    const unitId = adId || adsetId || campaignId || "ALL";
    const dedupeKey = `${platform}|${accountId}|${unitId}|${dateKst}|${breakdown}`;

    if (seenKeyMap.has(dedupeKey)) {
      duplicateKeys.push(dedupeKey);
    }

    if (normalizedPath) {
      const targetSet = conflictTargetMap.get(dedupeKey) ?? new Set<string>();
      targetSet.add(`${normalizedPath}|${channelCode || ""}`);
      conflictTargetMap.set(dedupeKey, targetSet);
    }

    const parsed: ParsedSpendRow = {
      rowIndex: i + 1,
      dateKst,
      platform,
      accountId,
      campaignId,
      adsetId,
      adId,
      landingPath,
      normalizedPath,
      channelCode,
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
      currency,
      spend: spendRes.value,
      impressions: impRes.value,
      linkClicks: clkRes.value,
      lpv: lpvRes.value,
      breakdown,
      dedupeKey,
      error: rowErrors.length > 0 ? rowErrors.join("; ") : undefined,
    };

    if (parsed.error) {
      errors.push(`${parsed.rowIndex}행: ${parsed.error}`);
    }
    seenKeyMap.set(dedupeKey, parsed);
    rows.push(parsed);
  }

  const conflictKeys: string[] = [];
  for (const [key, targets] of conflictTargetMap.entries()) {
    if (targets.size > 1) {
      conflictKeys.push(key);
    }
  }
  const conflictSet = new Set(conflictKeys);
  for (const row of rows) {
    if (conflictSet.has(row.dedupeKey)) {
      row.allocationConflict = true;
    }
  }

  return { rows, errors, duplicateKeys: [...new Set(duplicateKeys)], conflictKeys };
}

export interface BuildAdUrlInput {
  baseOrigin: string;
  landingPath: string;
  channelSubdomain?: string;
  existingQuery?: string;
  existingHash?: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent?: string;
  utmTerm?: string;
  allowedOrigins?: string[];
}

export interface BuildAdUrlResult {
  ok: boolean;
  url?: string;
  error?: string;
}

const FORBIDDEN_PARAM_NAMES = /^(name|phone|tel|email|mobile|token|auth|session|password|pw|secret|adminToken|key)$/i;

export function buildSafeAdUrl(input: BuildAdUrlInput): BuildAdUrlResult {
  try {
    const parsedOrigin = new URL(input.baseOrigin);
    if (!["https:", "http:"].includes(parsedOrigin.protocol)) {
      return { ok: false, error: "허용되지 않는 프로토콜입니다." };
    }

    const allowed = input.allowedOrigins && input.allowedOrigins.length > 0
      ? input.allowedOrigins.map((o) => new URL(o).origin)
      : [parsedOrigin.origin];

    if (!allowed.includes(parsedOrigin.origin)) {
      return { ok: false, error: "허용되지 않는 외부 도메인입니다." };
    }

    // Reject absolute URL passed as landingPath
    if (/^[a-z][a-z0-9+.-]*:/i.test(input.landingPath.trim()) || input.landingPath.trim().startsWith("//")) {
      return { ok: false, error: "임의 외부 도메인 경로는 허용되지 않습니다." };
    }

    let finalPath = input.landingPath.trim() || "/";
    if (!finalPath.startsWith("/")) finalPath = `/${finalPath}`;

    // Preserve channel routing format consistent with LandingManagement.getCustomUrl
    const cleanSub = normalizeChannelSubdomain(input.channelSubdomain);
    if (cleanSub) {
      if (finalPath === "/") {
        finalPath = `/${cleanSub}`;
      } else {
        const base = finalPath.endsWith("/") ? finalPath : `${finalPath}/`;
        if (!base.toLowerCase().endsWith(`/${cleanSub}/`)) {
          finalPath = `${base}${cleanSub}`;
        } else {
          finalPath = base.replace(/\/+$/, "");
        }
      }
    }

    const url = new URL(finalPath, parsedOrigin.origin);

    // Double check origin wasn't altered
    if (!allowed.includes(url.origin)) {
      return { ok: false, error: "허용되지 않는 도메인으로 변경되었습니다." };
    }

    // Preserve existing business query params while deduplicating UTM params
    if (input.existingQuery) {
      const qs = input.existingQuery.replace(/^\?/, "");
      const existing = new URLSearchParams(qs);
      for (const [k, v] of existing.entries()) {
        if (/^utm_/i.test(k)) continue;
        if (FORBIDDEN_PARAM_NAMES.test(k)) {
          return { ok: false, error: `개인정보 또는 인증 파라미터(${k})는 포함할 수 없습니다.` };
        }
        url.searchParams.set(k, v);
      }
    }

    const utmFields: Array<[string, string | undefined, boolean]> = [
      ["utm_source", input.utmSource, true],
      ["utm_medium", input.utmMedium, true],
      ["utm_campaign", input.utmCampaign, true],
      ["utm_content", input.utmContent, false],
      ["utm_term", input.utmTerm, false],
    ];

    for (const [key, rawVal, required] of utmFields) {
      const val = (rawVal || "").trim();
      if (!val) {
        if (required) return { ok: false, error: `${key} 값을 입력해 주세요.` };
        continue;
      }
      if (!/^[a-zA-Z0-9._-]+$/.test(val) || val.length > 64) {
        return {
          ok: false,
          error: `${key}에는 영문, 숫자, 밑줄(_), 하이픈(-), 점(.)만 입력할 수 있습니다.`,
        };
      }
      if (/01\d{8,9}/.test(val) || /@/.test(val)) {
        return { ok: false, error: "개인정보로 보이는 값은 UTM에 넣을 수 없습니다." };
      }
      // Always delete first to guarantee a single occurrence
      url.searchParams.delete(key);
      url.searchParams.set(key, val);
    }

    // Preserve hash if supplied
    if (input.existingHash) {
      const h = input.existingHash.trim();
      if (h) {
        if (/token|auth|session|01\d{8,9}|@/i.test(h)) {
          return { ok: false, error: "해시에 민감 정보나 개인정보를 넣을 수 없습니다." };
        }
        url.hash = h.startsWith("#") ? h : `#${h}`;
      }
    }

    return { ok: true, url: url.toString() };
  } catch {
    return { ok: false, error: "올바른 URL 형식이 아닙니다." };
  }
}

export interface LandingCoverageInfo {
  normalizedPath: string;
  channelMode: string;
  inquiryStore: string;
  trackingStatus: "full" | "partial" | "not_installed" | "external";
  trackingLabel: string;
  unsupportedReason?: string;
}

export function resolveLandingTrackingCoverage(rawPath: string): LandingCoverageInfo {
  const norm = normalizeLandingPath(rawPath);
  if (norm === "/lg-special") {
    return {
      normalizedPath: norm,
      channelMode: "경로/쿼리 채널 지원",
      inquiryStore: "inquiries (source=lg_only_subscription)",
      trackingStatus: "full",
      trackingLabel: "추적 적용됨",
    };
  }
  if (norm === "/premium") {
    return {
      normalizedPath: norm,
      channelMode: "독립 정적 HTML",
      inquiryStore: "외부 프리미엄몰 이동",
      trackingStatus: "not_installed",
      trackingLabel: "설치 필요",
      unsupportedReason: "독립 정적 HTML 페이지로 프리미엄몰 외부 접수 페이지로 이동합니다. 공통 수집 스크립트 연동 필요.",
    };
  }
  if (norm === "/lg-only") {
    return {
      normalizedPath: norm,
      channelMode: "경로/쿼리 채널 지원",
      inquiryStore: "inquiries (source=lg_only_subscription) · lg_only_applications",
      trackingStatus: "partial",
      trackingLabel: "방문·접수 연동",
      unsupportedReason: "세부 모달 단계(open/start/submit) 이벤트 훅은 추가 설치 필요.",
    };
  }
  if (norm === "/lg-members") {
    return {
      normalizedPath: norm,
      channelMode: "경로/쿼리 채널 지원",
      inquiryStore: "inquiries (source=lg_official_member) · lg_official_applications",
      trackingStatus: "partial",
      trackingLabel: "방문·접수 연동",
      unsupportedReason: "세부 모달 단계(open/start/submit) 이벤트 훅은 추가 설치 필요.",
    };
  }
  const reactLandings = new Set([
    "/",
    "/living",
    "/living2",
    "/special",
    "/special2",
    "/kcc",
    "/triplecare",
    "/package60",
    "/special299",
    "/special_new",
    "/special60",
    "/package_up",
    "/lgplus",
    "/care",
    "/care10",
    "/care_new",
    "/lg_new",
    "/lg_new2",
  ]);
  if (reactLandings.has(norm)) {
    return {
      normalizedPath: norm,
      channelMode: "경로/쿼리 채널 지원",
      inquiryStore: "inquiries",
      trackingStatus: "partial",
      trackingLabel: "방문·접수 연동",
      unsupportedReason: "기존 visits/inquiries 귀속은 동작 중이며, 공통 순차 퍼널 이벤트는 단계별 설치 예정입니다.",
    };
  }
  return {
    normalizedPath: norm,
    channelMode: "신규/커스텀 경로",
    inquiryStore: "inquiries (확인 필요)",
    trackingStatus: "not_installed",
    trackingLabel: "설치 필요",
    unsupportedReason: "신규·복제 또는 외부 랜딩으로 공통 이벤트 수집 코드 연결을 확인해 주세요.",
  };
}

export function sortLandingRows<T extends { spend: number | null; leads: number; cvr: number | null; cpa: number | null }>(
  rows: T[],
  sortKey: LandingSortKey
): T[] {
  if (sortKey === "default") return rows;
  return [...rows].sort((a, b) => {
    if (sortKey === "spend") {
      if (a.spend === null && b.spend === null) return 0;
      if (a.spend === null) return 1;
      if (b.spend === null) return -1;
      return b.spend - a.spend;
    }
    if (sortKey === "leads") {
      return b.leads - a.leads;
    }
    if (sortKey === "cvr") {
      if (a.cvr === null && b.cvr === null) return 0;
      if (a.cvr === null) return 1;
      if (b.cvr === null) return -1;
      return b.cvr - a.cvr;
    }
    if (sortKey === "cpa") {
      // Ascending CPA: uncomputable (null) MUST go strictly to the END
      if (a.cpa === null && b.cpa === null) return 0;
      if (a.cpa === null) return 1;
      if (b.cpa === null) return -1;
      return a.cpa - b.cpa;
    }
    return 0;
  });
}
