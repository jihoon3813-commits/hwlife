import { v } from "convex/values";
import { action, internalAction, ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { calcHyowonFee } from "./lgOfficialPricing";

const LGE_BASE = "https://www.lge.co.kr";
const RANKING_PAGE_URL = `${LGE_BASE}/best-ranking/subscribe`;
const RANKING_API_URL = `${LGE_BASE}/mkt/api/bestRanking/retrieveCategoryProductList.lgajax`;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

interface CategoryTab {
  id: string;
  name: string;
  key: string;
  icon: string;
  group: string;
}

const CATEGORY_META_BY_ID: Record<string, { key: string; icon: string; group: string }> = {
  CT50000181: { key: "dishwasher", icon: "🍽️", group: "kitchen" },
  CT50000175: { key: "water", icon: "💧", group: "kitchen" },
  CT50178000: { key: "fridge", icon: "🧊", group: "kitchen" },
  CT50203000: { key: "kimchi", icon: "🥬", group: "kitchen" },
  CT50000180: { key: "induction", icon: "🔥", group: "kitchen" },
  CT50259000: { key: "oven", icon: "♨️", group: "kitchen" },
  CT50390000: { key: "washtower", icon: "🏢", group: "living" },
  CT50136000: { key: "washer", icon: "🧺", group: "living" },
  CT50000178: { key: "dryer", icon: "👕", group: "living" },
  CT50000179: { key: "styler", icon: "👔", group: "living" },
  CT50080000: { key: "aircon", icon: "❄️", group: "air" },
  CT50000177: { key: "airpurifier", icon: "🍃", group: "air" },
  CT50273000: { key: "dehumidifier", icon: "💦", group: "air" },
  CT50238002: { key: "tv", icon: "📺", group: "display" },
  CT50238004: { key: "notebook", icon: "💻", group: "display" },
  CT50150000: { key: "vacuum", icon: "🧹", group: "living" },
  CT50000182: { key: "massage", icon: "💆", group: "health" },
};

const COLOR_HEX_MAP: Record<string, string> = {
  "베이지": "#d9cab3",
  "화이트": "#f4f4f2",
  "크림": "#f1eee6",
  "블랙": "#1f1f1f",
  "그린": "#5f7a6d",
  "실버": "#c4c8cc",
  "그레이": "#8b95a1",
  "브라운": "#6b4e3d",
  "토프": "#9e8f81",
  "샌드": "#c9bca9",
  "네이비": "#2f3e56",
  "핑크": "#e6b8c0",
  "민트": "#9ec0b4",
  "블루": "#5e7ea1",
  "미러": "#353839",
};

function cleanRscStr(val: unknown): string {
  if (typeof val !== "string") return "";
  const s = val.trim();
  if (!s || s === "$undefined" || /^\$[A-Za-z0-9]+$/.test(s)) return "";
  return s;
}

function toFullUrl(raw?: string): string {
  const s = cleanRscStr(raw);
  if (!s) return "";
  if (s.startsWith("http://") || s.startsWith("https://")) return s;
  const normalized = s.replace(/\/{2,}/g, "/");
  return `${LGE_BASE}${normalized.startsWith("/") ? normalized : `/${normalized}`}`;
}

function guessColorHex(colorName: string): string {
  for (const [k, hex] of Object.entries(COLOR_HEX_MAP)) {
    if (colorName.includes(k)) return hex;
  }
  return "#8b95a1";
}

function mapCategoryMeta(categoryId: string, categoryName: string, displayName: string): {
  key: string;
  name: string;
  icon: string;
  group: string;
} {
  if (displayName.includes("워시콤보")) {
    return { key: "washcombo", name: "워시콤보", icon: "🔄", group: "living" };
  }
  if (displayName.includes("스탠바이미")) {
    return { key: "standby", name: "스탠바이미", icon: "📱", group: "display" };
  }
  const preset = CATEGORY_META_BY_ID[categoryId];
  if (preset) {
    const labelMap: Record<string, string> = {
      "세탁 건조기": "워시타워",
      "의류건조기": "건조기",
      "의류관리기": "스타일러",
      "전기레인지": "인덕션",
    };
    return {
      key: preset.key,
      name: labelMap[categoryName] || categoryName,
      icon: preset.icon,
      group: preset.group,
    };
  }
  return {
    key: categoryId.toLowerCase(),
    name: categoryName || "가전",
    icon: "📦",
    group: "living",
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 12000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function extractBalancedJson(source: string, startBraceIndex: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  let started = false;

  for (let i = startBraceIndex; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth++;
      started = true;
    } else if (ch === "}") {
      depth--;
      if (started && depth === 0) {
        return source.slice(startBraceIndex, i + 1);
      }
    }
  }
  return null;
}

function parseRscFromHtml(html: string): string {
  const parts: string[] = [];
  const regex = /self\.__next_f\.push\(\[1,"((?:\\.|[^"\\])*)"\]\)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    try {
      parts.push(JSON.parse(`"${m[1]}"`));
    } catch {
      // skip malformed chunk
    }
  }
  return parts.join("");
}

function normalizeCycleLabel(rawLabel?: string, rawVal?: string): string {
  const lbl = cleanRscStr(rawLabel);
  if (lbl.includes("자가관리") || lbl.includes("방문없음")) return "자가관리";
  const m = lbl.match(/(\d+)\s*개월/);
  if (m) return `${m[1]}개월`;
  if (rawVal === "00" || rawVal === "0") return "자가관리";
  if (rawVal && /^\d+$/.test(rawVal)) return `${Number(rawVal)}개월`;
  return lbl || "-";
}

interface ParsedPdpResult {
  options: Array<{
    months: 60 | 72;
    careCycle: string;
    careType: string;
    normalMonthly: number;
    hyowonMonthly: number;
    isDefault: boolean;
    isPopular: boolean;
    sourceOptionId?: string;
  }>;
  colorName: string;
  colorHex: string;
  cutoutThumbnail: string;
  galleryImages: Array<{
    url: string;
    thumbUrl?: string;
    kind: string;
    alt: string;
    isPrimary: boolean;
    order: number;
  }>;
  galleryClips: Array<{
    index: number;
    url: string;
    poster?: string;
    title?: string;
  }>;
  detailSections: Array<{
    url: string;
    title: string;
    poster?: string;
    kind: "image" | "video";
    text?: string;
    notice?: string;
    order: number;
  }>;
  specifications: Array<{
    category?: string;
    name: string;
    value: string;
  }>;
}

const MAX_DETAIL_SECTIONS = 24;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCharCode(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      const code = parseInt(h, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCharCode(code) : "";
    });
}

function cleanPlainText(htmlFragment: string): string {
  if (!htmlFragment) return "";
  const stripped = htmlFragment
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<article[^>]*class="[^"]*cap-section[^"]*"[\s\S]*?<\/article>/gi, " ")
    .replace(/<div[^>]*class="[^"]*(?:caption-wrap|controller-wrap|ai-tag-data|hidden)[^"]*"[^>]*>[\s\S]*?<\/div>/gi, " ")
    .replace(/<button[\s\S]*?<\/button>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  return decodeHtmlEntities(stripped)
    .replace(/\{\{[^}]+\}\}/g, "")
    .replace(/(?:영상 일시정지|동영상 재생|동영상 멈춤|음소거 해제|슬라이드\s*일시\s*정지|이전\s*다음|자세히\s*보기|더\s*보기|오감\s*체험\s*시작)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function truncateClean(text: string, maxLen: number): string {
  const s = text.trim();
  if (s.length <= maxLen) return s;
  const sliced = s.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function getHtmlAttr(tag: string, name: string): string {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i");
  const m = tag.match(re);
  return m ? decodeHtmlEntities((m[1] ?? m[2] ?? "").trim()) : "";
}

function isJunkDetailMediaUrl(url: string): boolean {
  if (!url || url.length < 10) return true;
  if (/[{}]/.test(url)) return true;
  const lower = url.toLowerCase();
  if (lower.endsWith(".svg") || lower.includes(".svg?")) return true;
  const blocked = [
    "/icon",
    "/ico-",
    "/btn-",
    "/logo",
    "blank.",
    "spacer.",
    "no-img",
    "/gallery/",
    "-450x450",
    "-350x350",
    "-260x260",
    "pdp-bottom-banner",
    "pdp_multi_banner",
    "pdp-subscribe-careship",
    "install_guide",
    "md09535826",
    "common/pdp-",
    "-tab-on",
    "-tab-off",
    "_tab_on",
    "_tab_off",
    "_on.png",
    "_off.png",
    "-on.png",
    "-off.png",
  ];
  return blocked.some((b) => lower.includes(b));
}

function isVideoMediaUrl(url: string): boolean {
  return /\.(?:mp4|webm)(?:\?|$)/i.test(url);
}

function canonicalMediaKey(url: string): string {
  return url.split("?")[0].split("#")[0].toLowerCase();
}

function isLikelyMobileFilename(url: string): boolean {
  const base = url.split("?")[0].split("#")[0].toLowerCase();
  return /(?:_mo|_m|-mo|-m)\.(?:jpg|jpeg|png|webp|gif|mp4|webm)$/.test(base) || base.includes("/mobile/");
}

function extractTitleAndCopyFromBlock(htmlBlock: string): {
  title: string;
  text: string;
  notice: string;
} {
  let title = "";
  const titlePatterns = [
    /<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/i,
    /<p[^>]*class="[^"]*\btit\b[^"]*"[^>]*>([\s\S]*?)<\/p>/i,
    /<div[^>]*class="[^"]*\bhead\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
    /<div[^>]*class="[^"]*\btitle\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
  ];
  for (const pat of titlePatterns) {
    const m = htmlBlock.match(pat);
    if (m) {
      const candidate = cleanPlainText(m[1]).replace(/^해설\s*/, "").trim();
      if (candidate.length >= 2 && candidate.length <= 70 && !candidate.startsWith("*")) {
        title = candidate;
        break;
      }
    }
  }

  let notice = "";
  const fullClean = cleanPlainText(htmlBlock);
  if (fullClean.startsWith("*") || fullClean.startsWith("[유의사항]") || fullClean.startsWith("※")) {
    notice = truncateClean(fullClean, 240);
    return { title: "", text: "", notice };
  }

  let body = "";
  const copyPatterns = [
    /<div[^>]*class="[^"]*\b(?:category|desc|description|text-wrap|detail-info|copy)\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
    /<p[^>]*class="[^"]*\b(?:sub|desc|txt|text)\b[^"]*"[^>]*>([\s\S]*?)<\/p>/i,
  ];
  for (const pat of copyPatterns) {
    const m = htmlBlock.match(pat);
    if (m) {
      const candidate = cleanPlainText(m[1]).replace(/^해설\s*/, "").trim();
      if (candidate.length >= 6 && candidate !== title && !candidate.startsWith("*")) {
        body = truncateClean(candidate, 240);
        break;
      }
    }
  }

  if (!body && fullClean) {
    let rem = fullClean;
    if (title) rem = rem.replace(title, "").trim();
    const starIdx = rem.indexOf("*");
    if (starIdx > 10) {
      notice = truncateClean(rem.slice(starIdx), 220);
      rem = rem.slice(0, starIdx).trim();
    }
    if (rem.length >= 8 && !rem.startsWith("*")) {
      body = truncateClean(rem, 240);
    }
  }

  return { title, text: body, notice };
}

interface ExtractedMediaToken {
  url: string;
  kind: "image" | "video";
  poster?: string;
  alt?: string;
}

function extractOrderedMediaTokens(blockHtml: string): ExtractedMediaToken[] {
  const cleanedHtml = blockHtml
    .replace(/<article[^>]*class="[^"]*cap-section[^"]*"[\s\S]*?<\/article>/gi, "")
    .replace(/<div[^>]*class="[^"]*ai-tag-data[^"]*"[^>]*>[\s\S]*?<\/div>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  const tokens: ExtractedMediaToken[] = [];
  const tagRe = /<(img|video|div)\b[^>]*>/gi;
  let m: RegExpExecArray | null;

  while ((m = tagRe.exec(cleanedHtml)) !== null) {
    const tagName = m[1].toLowerCase();
    const tag = m[0];
    const cls = getHtmlAttr(tag, "class").toLowerCase();
    const style = getHtmlAttr(tag, "style").toLowerCase();

    if (cls.includes("mo-only") || style.includes("display:none") || style.includes("display: none")) {
      continue;
    }

    if (tagName === "video") {
      const pcSrc = getHtmlAttr(tag, "data-pc-src") || getHtmlAttr(tag, "src") || getHtmlAttr(tag, "data-src");
      const url = toFullUrl(pcSrc);
      if (!url || isJunkDetailMediaUrl(url) || !isVideoMediaUrl(url)) continue;
      const posterRaw = getHtmlAttr(tag, "poster");
      const poster = posterRaw ? toFullUrl(posterRaw) : undefined;
      tokens.push({
        url,
        kind: "video",
        poster: poster && !isJunkDetailMediaUrl(poster) ? poster : undefined,
      });
      continue;
    }

    if (tagName === "img") {
      const pcSrc = getHtmlAttr(tag, "data-pc-src") || getHtmlAttr(tag, "src") || getHtmlAttr(tag, "data-src");
      const url = toFullUrl(pcSrc);
      if (!url || isJunkDetailMediaUrl(url) || isVideoMediaUrl(url)) continue;
      tokens.push({
        url,
        kind: "image",
        alt: cleanPlainText(getHtmlAttr(tag, "alt")),
      });
      continue;
    }

    if (tagName === "div") {
      let raw = getHtmlAttr(tag, "data-pc-src");
      if (!raw && cls.includes("bg-wrap")) {
        const bgMatch = style.match(/background-image\s*:\s*url\(\s*['"]?([^'")]+)['"]?\s*\)/i);
        if (bgMatch) raw = bgMatch[1];
      }
      const url = toFullUrl(raw);
      if (!url || isJunkDetailMediaUrl(url) || isVideoMediaUrl(url)) continue;
      tokens.push({ url, kind: "image" });
    }
  }

  // Pair preceding still poster image with immediately following video so blurred animation frames are not duplicated
  const merged: ExtractedMediaToken[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const cur = tokens[i];
    const next = tokens[i + 1];
    if (cur.kind === "image" && next && next.kind === "video") {
      merged.push({
        url: next.url,
        kind: "video",
        poster: next.poster || cur.url,
        alt: cur.alt,
      });
      i++;
      continue;
    }
    if (cur.kind === "video" && next && next.kind === "image") {
      const curStem = canonicalMediaKey(cur.url).replace(/\.(?:mp4|webm)$/, "");
      const nextStem = canonicalMediaKey(next.url).replace(/(?:_thumb|_poster)?\.(?:jpg|jpeg|png|webp|gif)$/, "");
      if (curStem === nextStem) {
        merged.push({
          url: cur.url,
          kind: "video",
          poster: cur.poster || next.url,
          alt: next.alt,
        });
        i++;
        continue;
      }
    }
    merged.push(cur);
  }

  // If a non-mobile URL exists in the block, drop explicit _mo duplicates
  const hasPcTwin = new Set(
    merged.filter((t) => !isLikelyMobileFilename(t.url)).map((t) => canonicalMediaKey(t.url))
  );
  return merged.filter((t) => {
    if (!isLikelyMobileFilename(t.url)) return true;
    const pcCandidate = canonicalMediaKey(t.url).replace(/(?:_mo|_m|-mo|-m)(\.[a-z0-9]+)$/, "_pc$1");
    return !hasPcTwin.has(pcCandidate) && !hasPcTwin.has(canonicalMediaKey(t.url).replace(/(?:_mo|_m|-mo|-m)(\.[a-z0-9]+)$/, "$1"));
  });
}

function isBoilerplateComponent(compHtml: string): boolean {
  const lower = compHtml.toLowerCase();
  if (
    lower.includes("pdp-bottom-banner") ||
    lower.includes("pdp_multi_banner") ||
    lower.includes("pdp-subscribe-careship") ||
    lower.includes("ico-bottom-banner") ||
    lower.includes("install_guide") ||
    lower.includes("md09535826")
  ) {
    return true;
  }
  const stopHeadings = [
    "구매 시 유의사항",
    "고객지원센터 바로가기",
    "구독하면 무엇이 좋을까요?",
    "설치 불가장소 안내",
    "설치 추가비용 안내",
    "설치가이드",
    "한눈에 비교하기",
  ];
  return stopHeadings.some((h) => compHtml.includes(h));
}

function extractDetailSectionsFromRsc(
  rsc: string,
  productName: string
): ParsedPdpResult["detailSections"] {
  const iwStart = rsc.indexOf('<div class="iw_component"');
  if (iwStart < 0) return [];

  const tail = rsc.slice(iwStart);
  const nextChunkMatch = tail.match(/\n[0-9a-f]{1,3}:(?:T[0-9a-f]+,|\[|\{)/);
  const overviewHtml = nextChunkMatch ? tail.slice(0, nextChunkMatch.index) : tail;

  const comps = overviewHtml.split(/<div class="iw_component"[^>]*>/i).slice(1);
  if (comps.length === 0) return [];

  const sections: ParsedPdpResult["detailSections"] = [];
  const seenUrls = new Set<string>();
  let pending: { title: string; text: string } | null = null;

  const pushSection = (
    token: ExtractedMediaToken,
    info: { title: string; text: string; notice: string },
    allowPending: boolean
  ) => {
    if (sections.length >= MAX_DETAIL_SECTIONS) return;
    const key = canonicalMediaKey(token.url);
    if (seenUrls.has(key)) return;
    seenUrls.add(key);

    const cleanAlt =
      token.alt &&
      token.alt.length <= 42 &&
      /[가-힣]/.test(token.alt)
        ? token.alt
        : "";
    const usedTitle =
      info.title ||
      (allowPending ? pending?.title : "") ||
      cleanAlt ||
      `제품 상세 안내 ${sections.length + 1}`;
    const usedText = info.text || (allowPending ? pending?.text : "") || "";

    sections.push({
      url: token.url,
      title: truncateClean(usedTitle, 70),
      poster: token.poster,
      kind: token.kind,
      text: usedText ? truncateClean(usedText, 240) : undefined,
      notice: info.notice ? truncateClean(info.notice, 240) : undefined,
      order: sections.length,
    });
  };

  for (const comp of comps) {
    if (sections.length >= MAX_DETAIL_SECTIONS) break;

    if (
      comp.includes("pdp-subscribe-careship") ||
      comp.includes("구매 시 유의사항") ||
      comp.includes("고객지원센터 바로가기") ||
      comp.includes("구독하면 무엇이 좋을까요?")
    ) {
      break;
    }

    if (isBoilerplateComponent(comp)) {
      pending = null;
      continue;
    }

    // 1. KRC0018 (main + sub highlight grid) -> split per card to keep each card's own title & paired video/poster
    if (comp.includes("KRC0018")) {
      const cards = comp.split(/<div class="square\b/i).slice(1);
      for (const card of cards) {
        const tokens = extractOrderedMediaTokens(card);
        if (tokens.length === 0) continue;
        const info = extractTitleAndCopyFromBlock(card);
        pushSection(tokens[0], info, false);
      }
      pending = null;
      continue;
    }

    // 2. KRC1100 Hero cover banner
    if (comp.includes("cover-area")) {
      const coverStart = comp.indexOf('class="cover-area"');
      const fromCover = coverStart >= 0 ? comp.slice(Math.max(0, coverStart - 20)) : comp;
      const coverEnd = fromCover.indexOf("</section>");
      const coverHtml = coverEnd > 0 ? fromCover.slice(0, coverEnd + 10) : fromCover;
      const tokens = extractOrderedMediaTokens(coverHtml);
      if (tokens.length > 0) {
        const info = extractTitleAndCopyFromBlock(coverHtml);
        pushSection(
          tokens[0],
          {
            title: info.title || productName,
            text: info.text,
            notice: info.notice,
          },
          false
        );
      }
      pending = null;
      continue;
    }

    const mediaTokens = extractOrderedMediaTokens(comp);

    // 3. Text-only block (usually KRC0025 intro heading or trailing * disclaimer)
    if (mediaTokens.length === 0) {
      const info = extractTitleAndCopyFromBlock(comp);
      if (info.notice && sections.length > 0 && !sections[sections.length - 1].notice) {
        sections[sections.length - 1].notice = info.notice;
      } else if (info.title && !info.title.includes("선택의 이유를 한눈에")) {
        pending = { title: info.title, text: info.text };
      } else if (info.title && info.title.includes("선택의 이유를 한눈에") && sections.length > 0 && !sections[0].text && info.text) {
        sections[0].text = info.text;
      }
      continue;
    }

    // 4. Multi-card KRC1100 / KRC0020 / KRC0032 / KRC0035 / KRC0004
    const subChunks =
      comp.includes("KRC1100") && mediaTokens.length > 3
        ? comp.split(/<(?:li|div)\b[^>]*class="[^"]*(?:card-item|usp-card|item-box|slide)[^"]*"[^>]*>/i).slice(1)
        : comp.includes("KRC0020") && mediaTokens.length > 1
          ? comp.split(/<div\b[^>]*class="[^"]*(?:carousel-box|ui_carousel_slide)[^"]*"[^>]*>/i).slice(1)
          : [];

    if (subChunks.length > 0) {
      let consumedPending = false;
      for (const sc of subChunks) {
        if (sections.length >= MAX_DETAIL_SECTIONS) break;
        const scTokens = extractOrderedMediaTokens(sc);
        if (scTokens.length === 0) continue;
        const scInfo = extractTitleAndCopyFromBlock(sc);
        pushSection(scTokens[0], scInfo, !consumedPending);
        consumedPending = true;
      }
      pending = null;
      continue;
    }

    const compInfo = extractTitleAndCopyFromBlock(comp);
    let consumedPending = false;
    for (const tok of mediaTokens.slice(0, 4)) {
      if (sections.length >= MAX_DETAIL_SECTIONS) break;
      pushSection(tok, consumedPending ? { title: "", text: "", notice: "" } : compInfo, !consumedPending);
      consumedPending = true;
    }
    pending = null;
  }

  return sections;
}

function extractMediaFromRsc(
  rsc: string,
  productName: string,
  colorName: string
): {
  cutoutThumbnail: string;
  galleryImages: ParsedPdpResult["galleryImages"];
  galleryClips: ParsedPdpResult["galleryClips"];
} {
  const mediaMarker = /\{"id":"([A-Za-z0-9_-]+-media-(\d+))","type":"(IMAGE|VIDEO_FILE)"/g;
  const parsedMap = new Map<number, any>();
  let match: RegExpExecArray | null;

  while ((match = mediaMarker.exec(rsc)) !== null) {
    const idx = Number(match[2]);
    if (parsedMap.has(idx)) continue;
    const rawObj = extractBalancedJson(rsc, match.index);
    if (!rawObj) continue;
    try {
      const obj = JSON.parse(rawObj);
      parsedMap.set(idx, obj);
    } catch {
      // ignore malformed item
    }
  }

  const ordered = Array.from(parsedMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, obj]) => obj);

  const galleryImages: ParsedPdpResult["galleryImages"] = [];
  const galleryClips: ParsedPdpResult["galleryClips"] = [];
  let cutoutThumbnail = "";

  for (const item of ordered) {
    const type = String(item.type || "");
    const url = toFullUrl(item.url);
    const thumbUrl = toFullUrl(item.thumbnailUrl) || undefined;
    const alt = cleanRscStr(item.alt) || `${productName} ${colorName} ${galleryImages.length + 1}`;
    const order = galleryImages.length;

    if (type === "VIDEO_FILE" && url) {
      const poster = thumbUrl || "";
      if (poster) {
        galleryImages.push({
          url: poster,
          thumbUrl: poster,
          kind: "poster",
          alt,
          isPrimary: false,
          order,
        });
        galleryClips.push({
          index: order,
          url,
          poster,
          title: cleanRscStr(item.videoText) || alt,
        });
      }
      continue;
    }

    if (type === "IMAGE" && url) {
      const isInterior =
        item.isInterior === true || /interior|scene/i.test(url);
      if (!isInterior && !cutoutThumbnail) {
        cutoutThumbnail = url;
      }
      galleryImages.push({
        url,
        thumbUrl,
        kind: isInterior ? "interior" : "photo",
        alt,
        isPrimary: !isInterior && galleryImages.every((g) => !g.isPrimary),
        order,
      });
    }
  }

  // Fallback regex if structured media objects were absent
  if (galleryImages.length === 0) {
    const fallbackRe = /\/kr\/images\/[^"'\\\s]*\/gallery\/(?!small|large-m)[^"'\\\s]+\.(?:jpg|jpeg|png|webp)/gi;
    const seenUrls = new Set<string>();
    let fm: RegExpExecArray | null;
    while ((fm = fallbackRe.exec(rsc)) !== null) {
      const u = toFullUrl(fm[0]);
      if (!u || seenUrls.has(u)) continue;
      seenUrls.add(u);
      const isInterior = /interior|scene|_mo\./i.test(u);
      if (!isInterior && !cutoutThumbnail) cutoutThumbnail = u;
      galleryImages.push({
        url: u,
        kind: isInterior ? "interior" : "photo",
        alt: `${productName} ${colorName} ${galleryImages.length + 1}`,
        isPrimary: galleryImages.length === 0,
        order: galleryImages.length,
      });
      if (galleryImages.length >= 20) break;
    }
  }

  return { cutoutThumbnail, galleryImages, galleryClips };
}

function extractSpecsFromRsc(rsc: string): ParsedPdpResult["specifications"] {
  const specs: ParsedPdpResult["specifications"] = [];
  const seen = new Set<string>();
  const groupRe = /\{"title":"([^"]{1,30})","items":\[/g;
  let gm: RegExpExecArray | null;

  while ((gm = groupRe.exec(rsc)) !== null) {
    const category = cleanRscStr(gm[1]);
    if (!category || category === "고지정보") continue;
    const rawGroup = extractBalancedJson(rsc, gm.index);
    if (!rawGroup) continue;
    try {
      const grp = JSON.parse(rawGroup);
      if (!Array.isArray(grp.items)) continue;
      for (const it of grp.items) {
        const name = cleanRscStr(it?.name);
        const value = cleanRscStr(it?.value);
        if (!name || !value || value.includes("<table") || value.includes("<div") || value.length > 140) {
          continue;
        }
        const key = `${category}|${name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        specs.push({ category, name, value });
        if (specs.length >= 24) return specs;
      }
    } catch {
      // skip
    }
  }
  return specs;
}

function parseSubscriptionPdpHtml(
  html: string,
  productName: string
): ParsedPdpResult | null {
  const rsc = parseRscFromHtml(html);
  if (!rsc) return null;

  const prefIdx = rsc.indexOf('"prefetchedData":{"options":');
  if (prefIdx < 0) return null;

  const jsonStart = rsc.indexOf("{", prefIdx + '"prefetchedData":'.length);
  const jsonStr = jsonStart >= 0 ? extractBalancedJson(rsc, jsonStart) : null;
  if (!jsonStr) return null;

  let prefetched: any;
  try {
    prefetched = JSON.parse(jsonStr);
  } catch {
    return null;
  }

  const optsMeta = prefetched?.options || {};
  const priceMap: Record<string, any> = prefetched?.priceMap || {};
  const terms: any[] = Array.isArray(optsMeta.contractTerms) ? optsMeta.contractTerms : [];
  const cycles: any[] = Array.isArray(optsMeta.careServiceCycles) ? optsMeta.careServiceCycles : [];
  const types: any[] = Array.isArray(optsMeta.careServiceTypes) ? optsMeta.careServiceTypes : [];

  const termMap = new Map(terms.map((t) => [String(t.value), t]));
  const cycleMap = new Map(cycles.map((c) => [String(c.value), c]));
  const typeMap = new Map(types.map((t) => [String(t.value), t]));

  const currentSelection = String(prefetched?.currentSelection || "");
  const parsedOptions: ParsedPdpResult["options"] = [];

  for (const [key, info] of Object.entries(priceMap)) {
    if (!info || typeof info !== "object") continue;
    const parts = key.split("_");
    const termVal = parts[0];
    if (termVal !== "60" && termVal !== "72") continue; // 5년·6년만 수집 (4년·3년 제외)

    const months: 60 | 72 = termVal === "60" ? 60 : 72;
    const cycleVal = parts[1] ?? "";
    const typeVal = parts[2] ?? "";

    // 핵심: 반드시 정상 월 구독료 originalPrice 사용! (promo monthlyPrice 제외)
    const rawOriginal = Number(info.originalPrice);
    if (!Number.isSafeInteger(rawOriginal) || rawOriginal <= 0) continue;

    const termObj = termMap.get(termVal);
    const cycleObj = cycleMap.get(cycleVal);
    const typeObj = typeMap.get(typeVal);

    const careCycle = normalizeCycleLabel(cycleObj?.label, cycleVal);
    const accent = cleanRscStr(typeObj?.accentLabel);
    const shortLbl = cleanRscStr(typeObj?.label);
    const careType = accent || (shortLbl.length <= 16 ? shortLbl : "");

    // 기간·주기·유형 인기는 해당 상위 선택에 종속
    const isPopular =
      termObj?.popular === true && cycleObj?.popular === true && (!typeObj || typeObj.popular === true);

    parsedOptions.push({
      months,
      careCycle,
      careType,
      normalMonthly: rawOriginal,
      hyowonMonthly: calcHyowonFee(rawOriginal),
      isDefault: key === currentSelection,
      isPopular,
      sourceOptionId: info.rtModelSeq ? String(info.rtModelSeq) : key,
    });
  }

  if (parsedOptions.length === 0) return null;

  // Deduplicate exact (months, careCycle, careType)
  const seenKey = new Set<string>();
  const uniqueOptions = parsedOptions.filter((o) => {
    const k = `${o.months}|${o.careCycle}|${o.careType}`;
    if (seenKey.has(k)) return false;
    seenKey.add(k);
    return true;
  });

  uniqueOptions.sort((a, b) => b.months - a.months || a.normalMonthly - b.normalMonthly);
  if (!uniqueOptions.some((o) => o.isDefault)) {
    const best = uniqueOptions.find((o) => o.months === 72) || uniqueOptions[0];
    best.isDefault = true;
  }

  // Extract selected color
  let colorName = "기본";
  const colorMatches = [
    ...rsc.matchAll(
      /"label":"([^"]{1,30})","colorCode":"[^"]*","imageUrl":[^,]*,"valueName":"([^"]{1,30})","selected":true/g
    ),
  ];
  if (colorMatches.length > 0) {
    colorName = cleanRscStr(colorMatches[0][2]) || cleanRscStr(colorMatches[0][1]) || "기본";
  }

  const { cutoutThumbnail, galleryImages, galleryClips } = extractMediaFromRsc(
    rsc,
    productName,
    colorName
  );
  const specifications = extractSpecsFromRsc(rsc);
  const detailSections = extractDetailSectionsFromRsc(rsc, productName);

  return {
    options: uniqueOptions,
    colorName,
    colorHex: guessColorHex(colorName),
    cutoutThumbnail,
    galleryImages,
    galleryClips,
    detailSections,
    specifications,
  };
}

async function discoverSubscribeTabs(): Promise<CategoryTab[]> {
  const res = await fetchWithTimeout(RANKING_PAGE_URL, {
    headers: { "User-Agent": UA },
  });
  if (!res.ok) {
    throw new Error(`LG 랭킹 페이지 조회 실패 (HTTP ${res.status})`);
  }
  const html = await res.text();
  const holderIdx = html.indexOf("subscribeCategoryHolder");
  if (holderIdx < 0) return [];
  const endIdx = html.indexOf("<!-- 베스트 랭킹", holderIdx + 20);
  const section = html.slice(holderIdx, endIdx > 0 ? endIdx : holderIdx + 30000);

  const tabs: CategoryTab[] = [];
  const seen = new Set<string>();
  const re = /data-categoryid="([^"]+)"\s+data-categoryname="([^"]+)"/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(section)) !== null) {
    const id = m[1].trim();
    const name = m[2].trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const meta = mapCategoryMeta(id, name, name);
    tabs.push({ id, name, key: meta.key, icon: meta.icon, group: meta.group });
  }
  return tabs;
}

async function fetchRankingList(categoryId: string): Promise<any[]> {
  const res = await fetchWithTimeout(RANKING_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "User-Agent": UA,
      Referer: RANKING_PAGE_URL,
      "X-Requested-With": "XMLHttpRequest",
    },
    body: new URLSearchParams({
      rankingType: "subscribe",
      categoryId,
    }).toString(),
  });
  if (!res.ok) return [];
  const json = await res.json();
  return Array.isArray(json?.data?.[0]?.subscribeRankingList)
    ? json.data[0].subscribeRankingList
    : [];
}

async function runCoreOfficialSync(
  ctx: ActionCtx,
  params: {
    triggerType: "manual" | "scheduled" | "retry";
    triggeredBy: string;
    scopeLabel: string;
    categoryKey?: string;
    maxItems?: number;
  }
) {
  const { runId } = await ctx.runMutation(internal.lgOfficialCatalog.internalStartSyncRun, {
    targetType: "products",
    scopeLabel: params.scopeLabel,
    triggerType: params.triggerType,
    triggeredBy: params.triggeredBy,
  });

  const failedItems: Array<{ key: string; reason: string }> = [];
  let discoveredCount = 0;
  let createdCount = 0;
  let updatedCount = 0;
  let excludedCount = 0;
  let skippedNoOption = 0;

  try {
    const allTabs = await discoverSubscribeTabs();
    const targetTabs =
      params.categoryKey && params.categoryKey !== "all"
        ? allTabs.filter((t) => t.key === params.categoryKey || t.id === params.categoryKey)
        : allTabs;

    const dedupMap = new Map<
      string,
      {
        raw: any;
        rankAll?: number;
        rankCat?: number;
        tabId: string;
        tabName: string;
      }
    >();

    if (!params.categoryKey || params.categoryKey === "all") {
      const allList = await fetchRankingList("");
      allList.forEach((raw, idx) => {
        const skuKey = String(raw.modelName || raw.modelId || "").trim().toUpperCase();
        if (!skuKey) return;
        dedupMap.set(skuKey, {
          raw,
          rankAll: idx + 1,
          tabId: String(raw.categoryId || ""),
          tabName: String(raw.categoryName || ""),
        });
      });
    }

    for (const tab of targetTabs) {
      const list = await fetchRankingList(tab.id);
      list.forEach((raw, idx) => {
        const skuKey = String(raw.modelName || raw.modelId || "").trim().toUpperCase();
        if (!skuKey) return;
        const prev = dedupMap.get(skuKey);
        if (prev) {
          if (!prev.rankCat) prev.rankCat = idx + 1;
        } else {
          dedupMap.set(skuKey, {
            raw,
            rankCat: idx + 1,
            tabId: tab.id,
            tabName: tab.name,
          });
        }
      });
    }

    const candidates = Array.from(dedupMap.values());
    discoveredCount = candidates.length;

    if (discoveredCount === 0) {
      await ctx.runMutation(internal.lgOfficialCatalog.internalFinishSyncRun, {
        runId,
        status: "held",
        discoveredCount: 0,
        createdCount: 0,
        updatedCount: 0,
        excludedCount: 0,
        failedCount: 0,
        summary: "공홈 랭킹 응답 0건 — 게시 보류 및 기존 정상본 보존",
      });
      return {
        status: "held",
        discoveredCount: 0,
        createdCount: 0,
        updatedCount: 0,
        excludedCount: 0,
        failedCount: 0,
        summary: "공홈 랭킹 응답 0건 — 게시 보류 및 기존 정상본 보존",
      };
    }

    const limit = params.maxItems ? Math.min(candidates.length, params.maxItems) : candidates.length;
    const queue = candidates.slice(0, limit);

    const CONCURRENCY = 5;
    const batchBuffer: any[] = [];
    const ensureCats = targetTabs.map((t) => ({
      key: t.key,
      name: t.name,
      icon: t.icon,
      group: t.group,
      officialRankTab: t.name,
    }));

    const flushBatch = async (withCats: boolean) => {
      if (batchBuffer.length === 0) return;
      const chunk = batchBuffer.splice(0, batchBuffer.length);
      const res = await ctx.runMutation(internal.lgOfficialCatalog.internalUpsertSyncedBatch, {
        items: chunk,
        ensureCategories: withCats ? ensureCats : undefined,
      });
      createdCount += res.createdCount;
      updatedCount += res.updatedCount;
      excludedCount += res.excludedCount;
      skippedNoOption += res.skippedNoOption;
    };

    let flushedCats = false;
    for (let i = 0; i < queue.length; i += CONCURRENCY) {
      const slice = queue.slice(i, i + CONCURRENCY);
      const settled = await Promise.all(
        slice.map(async (entry) => {
          const { raw, rankAll, rankCat, tabId, tabName } = entry;
          const sku = String(raw.modelName || "").trim().toUpperCase();
          const modelId = String(raw.modelId || "").trim();
          const path = String(raw.modelUrlPath || "").trim();
          if (!sku || !path) {
            return { ok: false as const, key: sku || modelId, reason: "모델 URL 누락" };
          }
          const fullUrl = path.startsWith("http") ? path : `${LGE_BASE}${path}`;
          const baseUrl = fullUrl.split("?")[0].split("#")[0];
          try {
            const pdpRes = await fetchWithTimeout(
              fullUrl,
              { headers: { "User-Agent": UA } },
              12000
            );
            if (!pdpRes.ok) {
              return { ok: false as const, key: sku, reason: `PDP HTTP ${pdpRes.status}` };
            }
            const html = await pdpRes.text();
            const parsed = parseSubscriptionPdpHtml(html, String(raw.modelDisplayName || sku));
            if (!parsed || parsed.options.length === 0) {
              return { ok: false as const, key: sku, reason: "5·6년 정상 월 구독료 조합 없음" };
            }

            const catMeta = mapCategoryMeta(
              String(raw.categoryId || tabId),
              String(raw.categoryName || tabName),
              String(raw.modelDisplayName || "")
            );
            const rankingCutoutImg = toFullUrl(raw.largeImageAddr);
            // 목록/카테고리 대표 썸네일은 항상 연출컷이 아닌 정면 누끼/제품 썸네일 우선!
            const primaryCutoutImg = rankingCutoutImg || parsed.cutoutThumbnail || parsed.galleryImages[0]?.url || "";

            const releaseYearMatch = String(raw.modelReleaseDate || "").match(/^(\d{4})/);
            const metaParts = [raw.subCategoryName, raw.keywdNmA, raw.keywdNmB]
              .map((x) => (x ? String(x).trim() : ""))
              .filter(Boolean);

            return {
              ok: true as const,
              item: {
                productGroupId: modelId || sku,
                sku,
                name: String(raw.modelDisplayName || sku).trim(),
                categoryKey: catMeta.key,
                categoryName: catMeta.name,
                meta: metaParts.length > 0 ? metaParts.join(" · ") : undefined,
                releaseYear: releaseYearMatch ? Number(releaseYearMatch[1]) : undefined,
                colorName: parsed.colorName,
                colorHex: parsed.colorHex,
                image: primaryCutoutImg,
                galleryImages:
                  parsed.galleryImages.length > 0
                    ? parsed.galleryImages
                    : primaryCutoutImg
                      ? [
                          {
                            url: primaryCutoutImg,
                            kind: "photo",
                            alt: String(raw.modelDisplayName || sku),
                            isPrimary: true,
                            order: 0,
                          },
                        ]
                      : [],
                galleryClips: parsed.galleryClips,
                detailSections: parsed.detailSections,
                specifications: parsed.specifications,
                officialUrl: fullUrl,
                reviewUrl: `${baseUrl}#tab-panel-review`,
                overviewUrl: `${baseUrl}#tab-panel-overview`,
                officialRankAll: rankAll,
                officialRankCategory: rankCat,
                isDotcomOnly: raw.lgecomOnlyFlag === "Y",
                options: parsed.options,
              },
            };
          } catch (err: any) {
            return { ok: false as const, key: sku, reason: err?.message || "수집 오류" };
          }
        })
      );

      for (const r of settled) {
        if (r.ok) {
          batchBuffer.push(r.item);
        } else {
          failedItems.push({ key: r.key, reason: r.reason });
        }
      }

      if (batchBuffer.length >= 15) {
        await flushBatch(!flushedCats);
        flushedCats = true;
      }
    }

    await flushBatch(!flushedCats);

    const status =
      failedItems.length === 0 ? "completed" : createdCount + updatedCount > 0 ? "partial" : "failed";
    const summary = `공홈 실시간 수집 완료: 발견 ${discoveredCount}개 · 신규 ${createdCount} · 갱신 ${updatedCount} · 제외유지 ${excludedCount} · 옵션미지원/실패 ${failedItems.length + skippedNoOption}`;

    await ctx.runMutation(internal.lgOfficialCatalog.internalFinishSyncRun, {
      runId,
      status,
      discoveredCount,
      createdCount,
      updatedCount,
      excludedCount,
      failedCount: failedItems.length + skippedNoOption,
      summary,
      failedItems,
    });

    return {
      status,
      discoveredCount,
      createdCount,
      updatedCount,
      excludedCount,
      failedCount: failedItems.length + skippedNoOption,
      summary,
    };
  } catch (err: any) {
    const msg = err?.message || "공홈 실시간 동기화 실패";
    await ctx.runMutation(internal.lgOfficialCatalog.internalFinishSyncRun, {
      runId,
      status: "failed",
      discoveredCount,
      createdCount,
      updatedCount,
      excludedCount,
      failedCount: failedItems.length + 1,
      summary: msg,
      errorMessage: msg,
      failedItems,
    });
    throw err;
  }
}

export const syncFromOfficialSite = action({
  args: {
    adminToken: v.string(),
    categoryKey: v.optional(v.string()),
    scopeLabel: v.optional(v.string()),
    maxItems: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const session = await ctx.runQuery(internal.lgOfficialCatalog.internalVerifyAdmin, {
      adminToken: args.adminToken,
    });
    return await runCoreOfficialSync(ctx, {
      triggerType: "manual",
      triggeredBy: session.accountId,
      scopeLabel:
        args.scopeLabel ||
        (args.categoryKey && args.categoryKey !== "all"
          ? `공홈 실시간 동기화 (${args.categoryKey})`
          : "공홈 전체 베스트랭킹 실시간 동기화"),
      categoryKey: args.categoryKey,
      maxItems: args.maxItems,
    });
  },
});

export const internalRunOfficialProductSync = internalAction({
  args: {},
  handler: async (ctx) => {
    await runCoreOfficialSync(ctx, {
      triggerType: "scheduled",
      triggeredBy: "system:cron",
      scopeLabel: "일일 공홈 베스트랭킹 자동 동기화 (03:00 KST)",
    });
    return null;
  },
});
