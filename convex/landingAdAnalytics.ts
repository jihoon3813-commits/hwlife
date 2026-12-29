import { v } from "convex/values";
import { internalMutation, mutation, query, MutationCtx, QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import { requireAnySession, VerifiedSession } from "./adminAuth";
import {
  AD_SESSION_IDLE_MS,
  ALLOWED_AD_EVENTS,
  AdEventName,
  BrowserEventRecord,
  DAY_MS,
  DataCollectionStatus,
  LandingSortKey,
  MediaFilter,
  PeriodPreset,
  buildCsvDocument,
  classifyAdPlatform,
  computeAdMetrics,
  computeSequentialFunnel,
  isBotUserAgent,
  isValidKoreanPhoneDigits,
  kstDayKey,
  kstTimestampLabel,
  mapTrafficChannelToAdPlatform,
  matchesMediaFilter,
  normalizeChannelSubdomain,
  normalizeLandingPath,
  normalizePhoneDigits,
  parseSpendCsv,
  resolveCanonicalLandingPath,
  resolveKstDateRange,
  resolveLandingTrackingCoverage,
  sanitizeUtmTag,
  sortLandingRows,
} from "./landingAdCore";
import { classifyTrafficSource } from "./trafficSource";

const MAX_EVENTS_BATCH = 6000;
const MAX_VISITS_BATCH = 10000;
const MAX_INQUIRIES_BATCH = 3000;
const MAX_SPEND_BATCH = 3000;
const MAX_LANDINGS_BATCH = 200;
const EVENT_RETENTION_DAYS = 180;
const EVENT_ID_PATTERN = /^[a-zA-Z0-9_-]{8,80}$/;
const OPAQUE_REF_PATTERN = /^[a-zA-Z0-9_-]{8,96}$/;

function isAnalyticsEnabledServer(): boolean {
  return process.env.LANDING_AD_ANALYTICS_ENABLED !== "false";
}

async function resolveLandingByPath(
  ctx: QueryCtx | MutationCtx,
  rawPath: string
): Promise<Doc<"landings"> | null> {
  const norm = normalizeLandingPath(rawPath);
  const all = await ctx.db.query("landings").take(MAX_LANDINGS_BATCH);
  return all.find((l) => normalizeLandingPath(l.path) === norm) ?? null;
}

async function getPermittedLandingsForSession(
  ctx: QueryCtx,
  session: VerifiedSession
): Promise<Doc<"landings">[]> {
  const all = await ctx.db.query("landings").take(MAX_LANDINGS_BATCH);
  if (session.role !== "channel") {
    return all;
  }
  if (!session.channelSubdomain) return [];
  const channel = await ctx.db
    .query("channels")
    .withIndex("by_subdomain", (q) => q.eq("subdomain", session.channelSubdomain!))
    .first();
  if (!channel) return [];
  const assignedNorms = new Set(
    (channel.landingPages || (channel.landingPage ? [channel.landingPage] : [])).map((p) =>
      normalizeLandingPath(p)
    )
  );
  return all.filter((l) => l.isActive && assignedNorms.has(normalizeLandingPath(l.path)));
}

function getEffectiveChannelScope(session: VerifiedSession, requestedChannel?: string): {
  allowed: boolean;
  channelSubdomain?: string;
} {
  const reqNorm = normalizeChannelSubdomain(requestedChannel);
  if (session.role === "channel") {
    const ownNorm = normalizeChannelSubdomain(session.channelSubdomain);
    if (!ownNorm) return { allowed: false };
    if (reqNorm && reqNorm !== ownNorm) {
      return { allowed: false };
    }
    return { allowed: true, channelSubdomain: ownNorm };
  }
  return { allowed: true, channelSubdomain: reqNorm };
}

async function matchVerifiedMapping(
  ctx: QueryCtx | MutationCtx,
  input: {
    landingId: Id<"landings">;
    dayKst: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    utmContent?: string;
    platform?: string;
    accountId?: string;
    adId?: string;
  }
): Promise<Doc<"landing_ad_mappings"> | null> {
  const rows = await ctx.db
    .query("landing_ad_mappings")
    .withIndex("by_landingId", (q) => q.eq("landingId", input.landingId))
    .take(200);

  for (const m of rows) {
    if (m.effectiveFrom > input.dayKst) continue;
    if (m.effectiveTo && m.effectiveTo < input.dayKst) continue;
    if (input.adId && m.adId && m.adId === input.adId && (!input.accountId || m.accountId === input.accountId)) {
      return m;
    }
    if (
      m.utmSource &&
      m.utmMedium &&
      m.utmCampaign &&
      input.utmSource?.toLowerCase() === m.utmSource.toLowerCase() &&
      input.utmMedium?.toLowerCase() === m.utmMedium.toLowerCase() &&
      input.utmCampaign === m.utmCampaign &&
      (!m.utmContent || input.utmContent === m.utmContent)
    ) {
      return m;
    }
  }
  return null;
}

function buildLandingsByNormPath(landings: Doc<"landings">[]): Map<string, Doc<"landings">> {
  const map = new Map<string, Doc<"landings">>();
  const prioritized = [...landings].sort((a, b) => {
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
    const aSlash = a.path?.startsWith("/") ? 0 : 1;
    const bSlash = b.path?.startsWith("/") ? 0 : 1;
    return aSlash - bSlash;
  });
  for (const l of prioritized) {
    const norm = normalizeLandingPath(l.path);
    if (!map.has(norm)) {
      map.set(norm, l);
    }
  }
  return map;
}

function classifyVisitForAdFilter(visit: Doc<"visits">) {
  const classified = classifyTrafficSource({
    path: visit.path,
    referrer: visit.referrer,
    userAgent: visit.userAgent,
  });
  const chKey = visit.trafficChannel || classified.channel;
  const isBot = chKey === "bot" || classified.deviceType === "봇";
  const mapped = mapTrafficChannelToAdPlatform({
    channel: chKey,
    isPaidAd: classified.isPaidAd,
    utmSource: visit.utmSource || classified.utmSource,
    utmMedium: visit.utmMedium || classified.utmMedium,
  });
  return { isBot, platform: mapped.platform, isPaid: mapped.isPaid, classified };
}

function resolveVisitLandingId(
  visit: Doc<"visits">,
  landingsByNormPath: Map<string, Doc<"landings">>,
  knownPaths: ReadonlySet<string>
): Id<"landings"> | undefined {
  const canonical = resolveCanonicalLandingPath(visit.path, knownPaths);
  if (canonical) {
    return landingsByNormPath.get(canonical)?._id;
  }
  return undefined;
}

function resolveInquiryLandingId(
  inq: Doc<"inquiries">,
  landingsById: Map<string, Doc<"landings">>,
  landingsByNormPath: Map<string, Doc<"landings">>
): { landingId?: Id<"landings">; isExternalLeadForm: boolean } {
  if (inq.inflow === "daangn" || inq.source === "daangn") {
    return { isExternalLeadForm: true };
  }
  if (inq.landingId && landingsById.has(String(inq.landingId))) {
    return { landingId: inq.landingId, isExternalLeadForm: false };
  }
  // Fallback: inspect explicit "유입경로: /path" marker inside message created by existing forms
  const msg = inq.message || "";
  const match = msg.match(/유입경로:\s*(\/[^\s|]+)/);
  if (match) {
    const found = landingsByNormPath.get(normalizeLandingPath(match[1]));
    if (found) return { landingId: found._id, isExternalLeadForm: false };
  }
  // Explicit legacy mapping for /lg-special inquiries created before landingId field existed
  if (
    inq.trafficChannel === "lg_special" ||
    String(inq.productName || "").includes("[LG특별할인전]")
  ) {
    const lgSpecial = landingsByNormPath.get("/lg-special");
    if (lgSpecial) return { landingId: lgSpecial._id, isExternalLeadForm: false };
  }
  return { isExternalLeadForm: false };
}

function isInvalidOrTestInquiry(inq: Doc<"inquiries">): boolean {
  const status = (inq.status || "").trim();
  if (status === "테스트" || status === "무효" || status === "중복삭제") {
    return true;
  }
  const name = (inq.name || "").trim().toLowerCase();
  if (name === "테스트" || name === "test") return true;
  return false;
}

function classifyInquiryForAdFilter(inq: Doc<"inquiries">) {
  if (inq.inflow === "daangn" || inq.source === "daangn") {
    return { platform: "daangn" as const, isPaid: false, attributionType: "external_lead_form" as const };
  }
  return classifyAdPlatform({
    utmSource: inq.utmSource,
    utmMedium: inq.utmMedium,
    hasVerifiedMapping: Boolean(inq.adTouchId && inq.adAttributionKey?.startsWith("paid_mapping")),
  });
}

function sanitizeBreakdownUnit(raw?: string | null): string {
  const trimmed = (raw || "").trim();
  return trimmed || "미귀속";
}

function resolveSpendBreakdownForQuery(
  rows: Doc<"landing_ad_spend_daily">[],
  mediaFilter: MediaFilter,
  landingId: Id<"landings">,
  channelSubdomain?: string
): {
  attributedRows: Doc<"landing_ad_spend_daily">[];
  unallocatableCount: number;
  unallocatableSpend: number;
  sourceTypes: string[];
  lastUpdatedAt: number | null;
  hasConflict: boolean;
} {
  // Never double-count summary/total rows alongside ad-level rows!
  const filtered = rows.filter((r) => {
    if (r.landingId && r.landingId !== landingId) return false;
    if (channelSubdomain && normalizeChannelSubdomain(r.channelCode) !== channelSubdomain) return false;
    if (mediaFilter !== "all" && mediaFilter !== "paid_all" && r.platform !== mediaFilter) return false;
    if (mediaFilter === "paid_all" && r.platform === "direct") return false;
    return true;
  });

  const unallocatable = filtered.filter((r) => r.allocationStatus === "unallocatable");
  const valid = filtered.filter((r) => r.allocationStatus === "attributed" && r.landingId === landingId);

  // Deduplicate overlapping breakdown levels: prefer "ad" > "adset" > "campaign" > "total" per (platform, accountId, dateKst)
  const levelPriority: Record<string, number> = { ad: 4, adset: 3, campaign: 2, total: 1 };
  const highestByGroup = new Map<string, number>();
  for (const r of valid) {
    const gk = `${r.platform}|${r.accountId}|${r.dateKst}`;
    const p = levelPriority[r.breakdown] || 0;
    if (p > (highestByGroup.get(gk) || 0)) {
      highestByGroup.set(gk, p);
    }
  }
  const attributedRows = valid.filter((r) => {
    const gk = `${r.platform}|${r.accountId}|${r.dateKst}`;
    return (levelPriority[r.breakdown] || 0) === highestByGroup.get(gk);
  });

  const sourceSet = new Set<string>();
  let lastUpdatedAt: number | null = null;
  for (const r of attributedRows) {
    sourceSet.add(r.sourceType);
    if (lastUpdatedAt === null || r.updatedAt > lastUpdatedAt) {
      lastUpdatedAt = r.updatedAt;
    }
  }

  let unallocatableSpend = 0;
  for (const r of unallocatable) {
    if (typeof r.spend === "number") unallocatableSpend += r.spend;
  }

  return {
    attributedRows,
    unallocatableCount: unallocatable.length,
    unallocatableSpend: Math.round(unallocatableSpend),
    sourceTypes: [...sourceSet],
    lastUpdatedAt,
    hasConflict: unallocatable.length > 0,
  };
}

function sumOptionalMetric(
  rows: Doc<"landing_ad_spend_daily">[],
  field: "spend" | "impressions" | "linkClicks" | "lpv"
): number | null {
  let hasValue = false;
  let total = 0;
  for (const r of rows) {
    const val = r[field];
    if (typeof val === "number" && Number.isFinite(val)) {
      hasValue = true;
      total += val;
    }
  }
  return hasValue ? Math.round(total) : null;
}

// ============================================================================
// PUBLIC INGESTION (Strictly allowlisted, no PII, no IP, rate-bounded)
// ============================================================================

export const ingestAdTouch = mutation({
  args: {
    landingPath: v.string(),
    channelId: v.optional(v.string()),
    sessionRef: v.string(),
    browserRef: v.optional(v.string()),
    utmSource: v.optional(v.string()),
    utmMedium: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    utmContent: v.optional(v.string()),
    utmTerm: v.optional(v.string()),
    isPreview: v.optional(v.boolean()),
    userAgentHint: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!isAnalyticsEnabledServer()) {
      return { ok: false, reason: "disabled" as const };
    }
    if (args.isPreview || isBotUserAgent(args.userAgentHint)) {
      return { ok: false, reason: "ignored" as const };
    }
    if (!OPAQUE_REF_PATTERN.test(args.sessionRef)) {
      return { ok: false, reason: "invalid_session" as const };
    }
    if (args.browserRef && !OPAQUE_REF_PATTERN.test(args.browserRef)) {
      return { ok: false, reason: "invalid_browser" as const };
    }

    const landing = await resolveLandingByPath(ctx, args.landingPath);
    if (!landing) {
      return { ok: false, reason: "unknown_landing" as const };
    }

    const now = Date.now();
    const dayKst = kstDayKey(now);
    const normalizedPath = normalizeLandingPath(landing.path);
    const channelId = normalizeChannelSubdomain(args.channelId);
    const utmSource = sanitizeUtmTag(args.utmSource);
    const utmMedium = sanitizeUtmTag(args.utmMedium);
    const utmCampaign = sanitizeUtmTag(args.utmCampaign);
    const utmContent = sanitizeUtmTag(args.utmContent);
    const utmTerm = sanitizeUtmTag(args.utmTerm);

    const hasIncomingTag = Boolean(utmSource || utmMedium || utmCampaign || utmContent);

    // Check most recent touch for this exact (landingId, sessionRef) within 30-minute idle window
    const recent = await ctx.db
      .query("landing_ad_touches")
      .withIndex("by_landingId_and_sessionRef_and_lastActivityAt", (q) =>
        q.eq("landingId", landing._id).eq("sessionRef", args.sessionRef)
      )
      .order("desc")
      .take(5);

    const validRecent = recent.find(
      (t) =>
        t.channelId === channelId &&
        now - t.lastActivityAt <= AD_SESSION_IDLE_MS &&
        t.expiresAt > now
    );

    if (!hasIncomingTag && validRecent) {
      // Direct re-entry within active session on SAME landing+channel: preserve last confirmed paid touch
      await ctx.db.patch(validRecent._id, {
        lastActivityAt: now,
        expiresAt: now + AD_SESSION_IDLE_MS,
      });
      return {
        ok: true,
        touchId: validRecent._id,
        touchKey: validRecent.touchKey,
        attributionType: validRecent.attributionType,
        platform: validRecent.platform,
        isPaid: validRecent.isPaid,
      };
    }

    const mapping = await matchVerifiedMapping(ctx, {
      landingId: landing._id,
      dayKst,
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
    });

    const classified = classifyAdPlatform({
      utmSource,
      utmMedium,
      hasVerifiedMapping: Boolean(mapping),
    });

    const touchKey = `${crypto.randomUUID().replace(/-/g, "")}`;
    const touchId = await ctx.db.insert("landing_ad_touches", {
      touchKey,
      landingId: landing._id,
      normalizedPath,
      channelId,
      sessionRef: args.sessionRef,
      browserRef: args.browserRef,
      platform: classified.platform,
      isPaid: classified.isPaid,
      attributionType: classified.attributionType,
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
      utmTerm,
      adAccountId: mapping?.accountId,
      campaignId: mapping?.campaignId,
      adsetId: mapping?.adsetId,
      adId: mapping?.adId,
      kstDay: dayKst,
      createdAt: now,
      lastActivityAt: now,
      expiresAt: now + AD_SESSION_IDLE_MS,
    });

    return {
      ok: true,
      touchId,
      touchKey,
      attributionType: classified.attributionType,
      platform: classified.platform,
      isPaid: classified.isPaid,
    };
  },
});

export const ingestAdEvent = mutation({
  args: {
    eventId: v.string(),
    eventName: v.string(),
    landingPath: v.string(),
    channelId: v.optional(v.string()),
    touchId: v.optional(v.id("landing_ad_touches")),
    sessionRef: v.string(),
    browserRef: v.optional(v.string()),
    isInlineFormOpen: v.optional(v.boolean()),
    isPreview: v.optional(v.boolean()),
    userAgentHint: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!isAnalyticsEnabledServer()) {
      return { ok: false, reason: "disabled" as const };
    }
    if (args.isPreview || isBotUserAgent(args.userAgentHint)) {
      return { ok: false, reason: "ignored" as const };
    }
    if (!EVENT_ID_PATTERN.test(args.eventId)) {
      return { ok: false, reason: "invalid_event_id" as const };
    }
    if (!(ALLOWED_AD_EVENTS as readonly string[]).includes(args.eventName)) {
      return { ok: false, reason: "invalid_event_name" as const };
    }
    if (!OPAQUE_REF_PATTERN.test(args.sessionRef)) {
      return { ok: false, reason: "invalid_session" as const };
    }
    if (args.browserRef && !OPAQUE_REF_PATTERN.test(args.browserRef)) {
      return { ok: false, reason: "invalid_browser" as const };
    }

    // Event ID deduplication
    const dup = await ctx.db
      .query("landing_ad_events")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .first();
    if (dup) {
      return { ok: true, deduplicated: true };
    }

    const landing = await resolveLandingByPath(ctx, args.landingPath);
    if (!landing) {
      return { ok: false, reason: "unknown_landing" as const };
    }

    const now = Date.now();
    const channelId = normalizeChannelSubdomain(args.channelId);
    let touch: Doc<"landing_ad_touches"> | null = null;
    if (args.touchId) {
      const candidate = await ctx.db.get("landing_ad_touches", args.touchId);
      // Enforce same landing & channel boundary! Never leak touch across landings/channels.
      if (candidate && candidate.landingId === landing._id && candidate.channelId === channelId) {
        touch = candidate;
        await ctx.db.patch(candidate._id, {
          lastActivityAt: now,
          expiresAt: now + AD_SESSION_IDLE_MS,
        });
      }
    }

    await ctx.db.insert("landing_ad_events", {
      eventId: args.eventId,
      eventName: args.eventName,
      landingId: landing._id,
      normalizedPath: normalizeLandingPath(landing.path),
      channelId,
      touchId: touch?._id,
      sessionRef: args.sessionRef,
      browserRef: args.browserRef,
      platform: touch?.platform || "direct",
      isPaid: touch?.isPaid || false,
      attributionType: touch?.attributionType || "unknown",
      utmSource: touch?.utmSource,
      utmMedium: touch?.utmMedium,
      utmCampaign: touch?.utmCampaign,
      utmContent: touch?.utmContent,
      adAccountId: touch?.adAccountId,
      campaignId: touch?.campaignId,
      adsetId: touch?.adsetId,
      adId: touch?.adId,
      isInlineFormOpen: args.isInlineFormOpen,
      kstDay: kstDayKey(now),
      serverTime: now,
    });

    return { ok: true, deduplicated: false };
  },
});

// ============================================================================
// ADMIN / CHANNEL AUTHENTICATED QUERIES (Batch summary, Detail, CSV export)
// ============================================================================

export const getBatchLandingSummary = query({
  args: {
    sessionToken: v.string(),
    period: v.string(), // "today" | "yesterday" | "7d" | "30d" | "custom"
    customStart: v.optional(v.string()),
    customEnd: v.optional(v.string()),
    mediaFilter: v.string(), // "paid_all" | "instagram" | "facebook" | "naver" | "daangn" | "other" | "all"
    channelSubdomain: v.optional(v.string()),
    sortKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const enabled = isAnalyticsEnabledServer();
    const session = await requireAnySession(ctx, args.sessionToken);
    const channelScope = getEffectiveChannelScope(session, args.channelSubdomain);
    if (!channelScope.allowed) {
      throw new Error("접근 권한이 없는 채널입니다.");
    }

    const now = Date.now();
    const range = resolveKstDateRange(
      (args.period as PeriodPreset) || "today",
      args.customStart,
      args.customEnd,
      now
    );
    const mediaFilter = (args.mediaFilter as MediaFilter) || "paid_all";
    const sortKey = (args.sortKey as LandingSortKey) || "default";

    const permittedLandings = await getPermittedLandingsForSession(ctx, session);
    const landingsById = new Map<string, Doc<"landings">>();
    for (const l of permittedLandings) {
      landingsById.set(String(l._id), l);
    }
    const landingsByNormPath = buildLandingsByNormPath(permittedLandings);
    const knownLandingPaths = new Set<string>(landingsByNormPath.keys());

    if (!enabled) {
      return {
        enabled: false,
        asOfKst: kstTimestampLabel(now),
        range: {
          startDay: range.startDay,
          endDay: range.endDay,
          includesToday: range.includesToday,
        },
        role: session.role,
        canReadCost: session.canReadCost,
        canWriteCost: session.canWriteCost,
        partial: false,
        items: [],
      };
    }

    // Batch read bounded events, inquiries, and spend ONCE for all permitted landings (ZERO N+1!)
    const events = await ctx.db
      .query("landing_ad_events")
      .withIndex("by_serverTime", (q) =>
        q.gte("serverTime", range.startMs).lt("serverTime", range.endExclusiveMs)
      )
      .take(MAX_EVENTS_BATCH + 1);
    const eventsPartial = events.length > MAX_EVENTS_BATCH;
    const boundedEvents = eventsPartial ? events.slice(0, MAX_EVENTS_BATCH) : events;

    const inquiries = await ctx.db
      .query("inquiries")
      .withIndex("by_createdAt", (q) =>
        q.gte("createdAt", range.startMs).lt("createdAt", range.endExclusiveMs)
      )
      .take(MAX_INQUIRIES_BATCH + 1);
    const inquiriesPartial = inquiries.length > MAX_INQUIRIES_BATCH;
    const boundedInquiries = inquiriesPartial ? inquiries.slice(0, MAX_INQUIRIES_BATCH) : inquiries;

    const spendRows: Doc<"landing_ad_spend_daily">[] = session.canReadCost
      ? await ctx.db
          .query("landing_ad_spend_daily")
          .withIndex("by_dateKst", (q) =>
            q.gte("dateKst", range.startDay).lte("dateKst", range.endDay)
          )
          .take(MAX_SPEND_BATCH + 1)
      : [];
    const spendPartial = spendRows.length > MAX_SPEND_BATCH;
    const boundedSpend = spendPartial ? spendRows.slice(0, MAX_SPEND_BATCH) : spendRows;

    // Read bounded `visits` (same table Statistics uses) so landing cards stay in sync with Statistics.
    // Bots are excluded and raw IPs/userAgents are NEVER returned.
    const rawVisits = await ctx.db
      .query("visits")
      .withIndex("by_timestamp", (q) =>
        q.gte("timestamp", range.startMs).lt("timestamp", range.endExclusiveMs)
      )
      .take(MAX_VISITS_BATCH + 1);
    const visitsPartial = rawVisits.length > MAX_VISITS_BATCH;
    const boundedVisits = visitsPartial ? rawVisits.slice(0, MAX_VISITS_BATCH) : rawVisits;

    const globalPartial = eventsPartial || inquiriesPartial || spendPartial || visitsPartial;

    // Aggregate non-bot visits by landingId (IPs strictly hashed/kept inside local Set only)
    const visitStatsByLanding = new Map<string, { ips: Set<string>; pv: number; lastAt: number | null }>();
    for (const visit of boundedVisits) {
      if (
        channelScope.channelSubdomain &&
        normalizeChannelSubdomain(visit.channelId) !== channelScope.channelSubdomain
      ) {
        continue;
      }
      const { isBot, platform, isPaid } = classifyVisitForAdFilter(visit);
      if (isBot) continue;
      if (!matchesMediaFilter(mediaFilter, { platform, isPaid })) continue;
      const landingId = resolveVisitLandingId(visit, landingsByNormPath, knownLandingPaths);
      if (!landingId) continue;
      const lid = String(landingId);
      if (!landingsById.has(lid)) continue;
      let acc = visitStatsByLanding.get(lid);
      if (!acc) {
        acc = { ips: new Set(), pv: 0, lastAt: null };
        visitStatsByLanding.set(lid, acc);
      }
      acc.ips.add(visit.ip);
      acc.pv += 1;
      if (acc.lastAt === null || visit.timestamp > acc.lastAt) {
        acc.lastAt = visit.timestamp;
      }
    }

    // Group events by landingId
    const eventsByLanding = new Map<string, Doc<"landing_ad_events">[]>();
    for (const ev of boundedEvents) {
      const lid = String(ev.landingId);
      if (!landingsById.has(lid)) continue;
      if (
        channelScope.channelSubdomain &&
        normalizeChannelSubdomain(ev.channelId) !== channelScope.channelSubdomain
      ) {
        continue;
      }
      if (!matchesMediaFilter(mediaFilter, { platform: ev.platform, isPaid: ev.isPaid })) {
        continue;
      }
      const list = eventsByLanding.get(lid) ?? [];
      list.push(ev);
      eventsByLanding.set(lid, list);
    }

    // Group inquiries by landingId (separate unattributed & external lead forms!)
    const inquiriesByLanding = new Map<string, Doc<"inquiries">[]>();
    let externalLeadFormCount = 0;
    let unattributedInquiryCount = 0;
    const paidInquiryPhonesAll = new Set<string>();

    for (const inq of boundedInquiries) {
      if (isInvalidOrTestInquiry(inq)) continue;
      if (
        channelScope.channelSubdomain &&
        normalizeChannelSubdomain(inq.channelId) !== channelScope.channelSubdomain
      ) {
        continue;
      }
      const { landingId, isExternalLeadForm } = resolveInquiryLandingId(
        inq,
        landingsById,
        landingsByNormPath
      );
      if (isExternalLeadForm) {
        externalLeadFormCount += 1;
        continue;
      }
      if (!landingId) {
        unattributedInquiryCount += 1;
        continue;
      }
      const attr = classifyInquiryForAdFilter(inq);
      if (!matchesMediaFilter(mediaFilter, { platform: attr.platform, isPaid: attr.isPaid })) {
        continue;
      }
      const lid = String(landingId);
      const list = inquiriesByLanding.get(lid) ?? [];
      list.push(inq);
      inquiriesByLanding.set(lid, list);
      const phoneDigits = normalizePhoneDigits(inq.phone);
      if (isValidKoreanPhoneDigits(phoneDigits)) {
        paidInquiryPhonesAll.add(phoneDigits);
      }
    }

    // Group spend by landingId (only when canReadCost)
    const spendByLanding = new Map<string, Doc<"landing_ad_spend_daily">[]>();
    for (const row of boundedSpend) {
      if (!row.landingId) continue;
      const lid = String(row.landingId);
      if (!landingsById.has(lid)) continue;
      const list = spendByLanding.get(lid) ?? [];
      list.push(row);
      spendByLanding.set(lid, list);
    }

    const items = permittedLandings.map((landing) => {
      const lid = String(landing._id);
      const coverage = resolveLandingTrackingCoverage(landing.path);
      const lEvents = eventsByLanding.get(lid) || [];
      const lInquiries = inquiriesByLanding.get(lid) || [];
      const browserSet = new Set<string>();
      const sessionSet = new Set<string>();
      let lastEventAt: number | null = null;

      for (const ev of lEvents) {
        if (ev.eventName === "view") {
          browserSet.add(ev.browserRef || `s:${ev.sessionRef}`);
          sessionSet.add(ev.sessionRef);
        }
        if (lastEventAt === null || ev.serverTime > lastEventAt) {
          lastEventAt = ev.serverTime;
        }
      }

      const visitStats = visitStatsByLanding.get(lid);
      const visitUv = visitStats ? visitStats.ips.size : 0;
      const visitPv = visitStats ? visitStats.pv : 0;
      if (visitStats?.lastAt !== null && visitStats?.lastAt !== undefined) {
        if (lastEventAt === null || visitStats.lastAt > lastEventAt) {
          lastEventAt = visitStats.lastAt;
        }
      }
      const effectiveBrowsers = visitUv > 0 ? visitUv : browserSet.size;

      const phoneSet = new Set<string>();
      let invalidPhoneLeads = 0;
      for (const inq of lInquiries) {
        const digits = normalizePhoneDigits(inq.phone);
        if (isValidKoreanPhoneDigits(digits)) {
          phoneSet.add(digits);
        } else {
          invalidPhoneLeads += 1;
        }
      }

      const spendInfo = session.canReadCost
        ? resolveSpendBreakdownForQuery(
            spendByLanding.get(lid) || [],
            mediaFilter,
            landing._id,
            channelScope.channelSubdomain
          )
        : null;

      const spendVal = session.canReadCost && spendInfo ? sumOptionalMetric(spendInfo.attributedRows, "spend") : null;
      const impressions = spendInfo ? sumOptionalMetric(spendInfo.attributedRows, "impressions") : null;
      const linkClicks = spendInfo ? sumOptionalMetric(spendInfo.attributedRows, "linkClicks") : null;
      const lpv = spendInfo ? sumOptionalMetric(spendInfo.attributedRows, "lpv") : null;

      const metrics = computeAdMetrics({
        spend: mediaFilter === "all" ? null : spendVal, // Do not compute mixed paid/organic CPA
        impressions,
        linkClicks,
        lpv,
        browsers: effectiveBrowsers,
        leads: lInquiries.length,
        uniqueApplicants: phoneSet.size,
        costAllowed: session.canReadCost && mediaFilter !== "all",
      });

      let status: DataCollectionStatus = "ready";
      if (globalPartial) {
        status = "partial";
      } else if (
        coverage.trackingStatus === "not_installed" &&
        lEvents.length === 0 &&
        visitPv === 0 &&
        lInquiries.length === 0
      ) {
        status = "not_installed";
      } else if (session.canReadCost && mediaFilter !== "all" && spendVal === null && !spendInfo?.hasConflict) {
        status = "no_spend";
      } else if (
        lEvents.length === 0 &&
        visitPv === 0 &&
        lInquiries.length === 0 &&
        (spendVal === null || spendVal === 0)
      ) {
        status = "zero_data";
      }

      const base = {
        landingId: landing._id,
        name: landing.name,
        path: landing.path,
        normalizedPath: normalizeLandingPath(landing.path),
        isActive: landing.isActive,
        status,
        coverage,
        browsers: metrics.browsers,
        visitUv,
        visitPv,
        eventBrowsers: browserSet.size,
        sessions: sessionSet.size,
        leads: metrics.leads,
        uniqueApplicants: metrics.uniqueApplicants,
        invalidPhoneLeads,
        cvr: metrics.cvr,
        cvrOver100: metrics.cvrOver100,
        lastEventAtKst: lastEventAt ? kstTimestampLabel(lastEventAt) : null,
        hasMixedScope: mediaFilter === "all",
      };

      // Strictly omit cost and cost-derived fields when caller lacks cost permission!
      if (!session.canReadCost) {
        return {
          ...base,
          costRestricted: true as const,
          spend: null,
          cpa: null,
          costSource: null,
          costUpdatedAtKst: null,
          hasAllocationConflict: false,
        };
      }

      const costSourceLabel = spendInfo?.sourceTypes.length
        ? spendInfo.sourceTypes
            .map((s) => (s === "api" ? "매체 API" : s === "csv" ? "CSV 입력" : "수동 입력"))
            .join("·")
        : null;

      return {
        ...base,
        costRestricted: false as const,
        spend: metrics.spend,
        cpa: metrics.cpa,
        costSource: costSourceLabel,
        costUpdatedAtKst: spendInfo?.lastUpdatedAt ? kstTimestampLabel(spendInfo.lastUpdatedAt) : null,
        hasAllocationConflict: Boolean(spendInfo?.hasConflict),
      };
    });

    const sorted = sortLandingRows(items, sortKey);

    return {
      enabled: true,
      asOfKst: kstTimestampLabel(now),
      range: {
        startDay: range.startDay,
        endDay: range.endDay,
        includesToday: range.includesToday,
      },
      mediaFilter,
      role: session.role,
      canReadCost: session.canReadCost,
      canWriteCost: session.canWriteCost,
      partial: globalPartial,
      externalLeadFormCount,
      unattributedInquiryCount,
      dedupedUniqueApplicantsAll: paidInquiryPhonesAll.size,
      items: sorted,
    };
  },
});

export const getLandingDetail = query({
  args: {
    sessionToken: v.string(),
    landingId: v.id("landings"),
    period: v.string(),
    customStart: v.optional(v.string()),
    customEnd: v.optional(v.string()),
    mediaFilter: v.string(),
    channelSubdomain: v.optional(v.string()),
    funnelFilter: v.optional(
      v.object({
        platform: v.optional(v.string()),
        utmCampaign: v.optional(v.string()),
        adsetId: v.optional(v.string()),
        utmContent: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const session = await requireAnySession(ctx, args.sessionToken);
    const channelScope = getEffectiveChannelScope(session, args.channelSubdomain);
    if (!channelScope.allowed) {
      throw new Error("접근 권한이 없는 채널입니다.");
    }

    const permitted = await getPermittedLandingsForSession(ctx, session);
    const landing = permitted.find((l) => l._id === args.landingId);
    if (!landing) {
      throw new Error("해당 랜딩페이지에 대한 조회 권한이 없습니다.");
    }

    const now = Date.now();
    const range = resolveKstDateRange(
      (args.period as PeriodPreset) || "today",
      args.customStart,
      args.customEnd,
      now
    );
    const mediaFilter = (args.mediaFilter as MediaFilter) || "paid_all";
    const coverage = resolveLandingTrackingCoverage(landing.path);

    const events = await ctx.db
      .query("landing_ad_events")
      .withIndex("by_landingId_and_serverTime", (q) =>
        q
          .eq("landingId", landing._id)
          .gte("serverTime", range.startMs)
          .lt("serverTime", range.endExclusiveMs)
      )
      .take(MAX_EVENTS_BATCH + 1);
    const eventsPartial = events.length > MAX_EVENTS_BATCH;
    const boundedEvents = eventsPartial ? events.slice(0, MAX_EVENTS_BATCH) : events;

    const allInquiries = await ctx.db
      .query("inquiries")
      .withIndex("by_createdAt", (q) =>
        q.gte("createdAt", range.startMs).lt("createdAt", range.endExclusiveMs)
      )
      .take(MAX_INQUIRIES_BATCH + 1);
    const inquiriesPartial = allInquiries.length > MAX_INQUIRIES_BATCH;
    const boundedInquiries = inquiriesPartial ? allInquiries.slice(0, MAX_INQUIRIES_BATCH) : allInquiries;

    const landingsById = new Map<string, Doc<"landings">>([[String(landing._id), landing]]);
    const landingsByNormPath = new Map<string, Doc<"landings">>([
      [normalizeLandingPath(landing.path), landing],
    ]);
    const knownLandingPaths = new Set<string>(landingsByNormPath.keys());

    const rawVisits = await ctx.db
      .query("visits")
      .withIndex("by_timestamp", (q) =>
        q.gte("timestamp", range.startMs).lt("timestamp", range.endExclusiveMs)
      )
      .take(MAX_VISITS_BATCH + 1);
    const visitsPartial = rawVisits.length > MAX_VISITS_BATCH;
    const boundedVisits = visitsPartial ? rawVisits.slice(0, MAX_VISITS_BATCH) : rawVisits;

    const visitIpsAll = new Set<string>();
    const filteredVisits: Doc<"visits">[] = [];
    for (const visit of boundedVisits) {
      if (
        channelScope.channelSubdomain &&
        normalizeChannelSubdomain(visit.channelId) !== channelScope.channelSubdomain
      ) {
        continue;
      }
      const { isBot, platform, isPaid } = classifyVisitForAdFilter(visit);
      if (isBot) continue;
      if (!matchesMediaFilter(mediaFilter, { platform, isPaid })) continue;
      const resolvedLid = resolveVisitLandingId(visit, landingsByNormPath, knownLandingPaths);
      if (resolvedLid !== landing._id) continue;
      visitIpsAll.add(visit.ip);
      filteredVisits.push(visit);
    }

    const filteredEvents = boundedEvents.filter((ev) => {
      if (
        channelScope.channelSubdomain &&
        normalizeChannelSubdomain(ev.channelId) !== channelScope.channelSubdomain
      ) {
        return false;
      }
      return matchesMediaFilter(mediaFilter, { platform: ev.platform, isPaid: ev.isPaid });
    });

    const filteredInquiries: Doc<"inquiries">[] = [];
    let unattributedForLanding = 0;
    let externalLeadForms = 0;
    for (const inq of boundedInquiries) {
      if (isInvalidOrTestInquiry(inq)) continue;
      if (
        channelScope.channelSubdomain &&
        normalizeChannelSubdomain(inq.channelId) !== channelScope.channelSubdomain
      ) {
        continue;
      }
      const resolved = resolveInquiryLandingId(inq, landingsById, landingsByNormPath);
      if (resolved.isExternalLeadForm) {
        externalLeadForms += 1;
        continue;
      }
      if (resolved.landingId !== landing._id) continue;
      const attr = classifyInquiryForAdFilter(inq);
      if (!matchesMediaFilter(mediaFilter, { platform: attr.platform, isPaid: attr.isPaid })) {
        if (mediaFilter !== "all") unattributedForLanding += 1;
        continue;
      }
      filteredInquiries.push(inq);
    }

    const rawSpendRows = session.canReadCost
      ? await ctx.db
          .query("landing_ad_spend_daily")
          .withIndex("by_landingId_and_dateKst", (q) =>
            q
              .eq("landingId", landing._id)
              .gte("dateKst", range.startDay)
              .lte("dateKst", range.endDay)
          )
          .take(MAX_SPEND_BATCH + 1)
      : [];
    const spendPartial = rawSpendRows.length > MAX_SPEND_BATCH;
    const boundedSpend = spendPartial ? rawSpendRows.slice(0, MAX_SPEND_BATCH) : rawSpendRows;

    const spendInfo = session.canReadCost
      ? resolveSpendBreakdownForQuery(
          boundedSpend,
          mediaFilter,
          landing._id,
          channelScope.channelSubdomain
        )
      : null;

    // Optional funnel narrowing from clicked breakdown row
    const ff = args.funnelFilter;
    const matchesFunnelFilter = (item: {
      platform?: string;
      utmCampaign?: string;
      adsetId?: string;
      utmContent?: string;
    }) => {
      if (!ff) return true;
      if (ff.platform && (item.platform || "미귀속") !== ff.platform) return false;
      if (ff.utmCampaign && sanitizeBreakdownUnit(item.utmCampaign) !== ff.utmCampaign) return false;
      if (ff.adsetId && sanitizeBreakdownUnit(item.adsetId) !== ff.adsetId) return false;
      if (ff.utmContent && sanitizeBreakdownUnit(item.utmContent) !== ff.utmContent) return false;
      return true;
    };

    const eventsForFunnel = filteredEvents.filter(matchesFunnelFilter);
    const eventsByBrowser = new Map<string, BrowserEventRecord[]>();
    const allViewBrowsers = new Set<string>();
    const allSessions = new Set<string>();
    let hasInlineFormOpen = false;
    let lastEventAt: number | null = null;

    for (const ev of filteredEvents) {
      if (ev.eventName === "view") {
        allViewBrowsers.add(ev.browserRef || `s:${ev.sessionRef}`);
        allSessions.add(ev.sessionRef);
      }
      if (ev.isInlineFormOpen) hasInlineFormOpen = true;
      if (lastEventAt === null || ev.serverTime > lastEventAt) lastEventAt = ev.serverTime;
    }
    for (const visit of filteredVisits) {
      if (lastEventAt === null || visit.timestamp > lastEventAt) lastEventAt = visit.timestamp;
    }
    const detailVisitUv = visitIpsAll.size;
    const detailVisitPv = filteredVisits.length;
    const detailEffectiveBrowsers = detailVisitUv > 0 ? detailVisitUv : allViewBrowsers.size;

    for (const ev of eventsForFunnel) {
      const bKey = ev.browserRef || `s:${ev.sessionRef}`;
      const list = eventsByBrowser.get(bKey) ?? [];
      list.push({ eventName: ev.eventName as AdEventName, serverTime: ev.serverTime });
      eventsByBrowser.set(bKey, list);
    }

    const funnel = computeSequentialFunnel(eventsByBrowser, { inlineFormOpen: hasInlineFormOpen });

    // Summary metrics
    const allPhones = new Set<string>();
    let invalidPhoneLeads = 0;
    for (const inq of filteredInquiries) {
      const d = normalizePhoneDigits(inq.phone);
      if (isValidKoreanPhoneDigits(d)) allPhones.add(d);
      else invalidPhoneLeads += 1;
    }

    const summarySpend =
      session.canReadCost && mediaFilter !== "all" && spendInfo
        ? sumOptionalMetric(spendInfo.attributedRows, "spend")
        : null;
    const summaryImpressions = spendInfo ? sumOptionalMetric(spendInfo.attributedRows, "impressions") : null;
    const summaryClicks = spendInfo ? sumOptionalMetric(spendInfo.attributedRows, "linkClicks") : null;
    const summaryLpv = spendInfo ? sumOptionalMetric(spendInfo.attributedRows, "lpv") : null;

    const summaryMetrics = computeAdMetrics({
      spend: summarySpend,
      impressions: summaryImpressions,
      linkClicks: summaryClicks,
      lpv: summaryLpv,
      browsers: detailEffectiveBrowsers,
      leads: filteredInquiries.length,
      uniqueApplicants: allPhones.size,
      costAllowed: session.canReadCost && mediaFilter !== "all",
    });

    // Breakdown rows: platform → campaign → adset → ad (utmContent / adId)
    interface BreakdownAcc {
      platform: string;
      utmCampaign: string;
      adsetId: string;
      utmContent: string;
      isUnattributed: boolean;
      browsers: Set<string>;
      opens: Set<string>;
      leads: number;
      phones: Set<string>;
      spend: number | null;
      impressions: number | null;
      linkClicks: number | null;
      lpv: number | null;
    }
    const breakdownMap = new Map<string, BreakdownAcc>();
    const getAcc = (
      platformRaw: string | undefined,
      campaignRaw: string | undefined,
      adsetRaw: string | undefined,
      contentRaw: string | undefined
    ) => {
      const platform = platformRaw || "미귀속";
      const utmCampaign = sanitizeBreakdownUnit(campaignRaw);
      const adsetId = sanitizeBreakdownUnit(adsetRaw);
      const utmContent = sanitizeBreakdownUnit(contentRaw);
      const key = `${platform}|${utmCampaign}|${adsetId}|${utmContent}`;
      let acc = breakdownMap.get(key);
      if (!acc) {
        acc = {
          platform,
          utmCampaign,
          adsetId,
          utmContent,
          isUnattributed: utmCampaign === "미귀속" || utmContent === "미귀속",
          browsers: new Set(),
          opens: new Set(),
          leads: 0,
          phones: new Set(),
          spend: null,
          impressions: null,
          linkClicks: null,
          lpv: null,
        };
        breakdownMap.set(key, acc);
      }
      return acc;
    };

    for (const ev of filteredEvents) {
      const acc = getAcc(ev.platform, ev.utmCampaign, ev.adsetId, ev.utmContent || ev.adId);
      const bk = ev.browserRef || `s:${ev.sessionRef}`;
      if (ev.eventName === "view") acc.browsers.add(bk);
      if (ev.eventName === "open") acc.opens.add(bk);
    }

    for (const inq of filteredInquiries) {
      const attr = classifyInquiryForAdFilter(inq);
      const acc = getAcc(attr.platform, inq.utmCampaign, undefined, inq.utmContent);
      acc.leads += 1;
      const d = normalizePhoneDigits(inq.phone);
      if (isValidKoreanPhoneDigits(d)) acc.phones.add(d);
    }

    if (session.canReadCost && spendInfo) {
      for (const row of spendInfo.attributedRows) {
        const acc = getAcc(row.platform, row.utmCampaign || row.campaignId, row.adsetId, row.utmContent || row.adId);
        if (typeof row.spend === "number") acc.spend = (acc.spend ?? 0) + row.spend;
        if (typeof row.impressions === "number") acc.impressions = (acc.impressions ?? 0) + row.impressions;
        if (typeof row.linkClicks === "number") acc.linkClicks = (acc.linkClicks ?? 0) + row.linkClicks;
        if (typeof row.lpv === "number") acc.lpv = (acc.lpv ?? 0) + row.lpv;
      }
    }

    const breakdownRows = [...breakdownMap.values()].map((acc) => {
      const m = computeAdMetrics({
        spend: session.canReadCost && mediaFilter !== "all" ? acc.spend : null,
        impressions: acc.impressions,
        linkClicks: acc.linkClicks,
        lpv: acc.lpv,
        browsers: acc.browsers.size,
        leads: acc.leads,
        uniqueApplicants: acc.phones.size,
        costAllowed: session.canReadCost && mediaFilter !== "all",
      });
      return {
        platform: acc.platform,
        utmCampaign: acc.utmCampaign,
        adsetId: acc.adsetId,
        utmContent: acc.utmContent,
        isUnattributed: acc.isUnattributed,
        opens: acc.opens.size,
        browsers: m.browsers,
        leads: m.leads,
        uniqueApplicants: m.uniqueApplicants,
        linkClicks: m.linkClicks,
        impressions: m.impressions,
        lpv: m.lpv,
        cvr: m.cvr,
        cvrOver100: m.cvrOver100,
        spend: session.canReadCost ? m.spend : null,
        cpa: session.canReadCost ? m.cpa : null,
        cpc: session.canReadCost ? m.cpc : null,
      };
    });

    // Daily trend (KST)
    const dailyTrend = range.days.map((day) => {
      const dBrowsers = new Set<string>();
      for (const ev of filteredEvents) {
        if (ev.kstDay === day && ev.eventName === "view") {
          dBrowsers.add(ev.browserRef || `s:${ev.sessionRef}`);
        }
      }
      const dVisitIps = new Set<string>();
      let dVisitPv = 0;
      for (const visit of filteredVisits) {
        if (kstDayKey(visit.timestamp) === day) {
          dVisitIps.add(visit.ip);
          dVisitPv += 1;
        }
      }
      const dPhones = new Set<string>();
      let dLeads = 0;
      for (const inq of filteredInquiries) {
        if (kstDayKey(inq.createdAt) === day) {
          dLeads += 1;
          const p = normalizePhoneDigits(inq.phone);
          if (isValidKoreanPhoneDigits(p)) dPhones.add(p);
        }
      }
      let dSpend: number | null = null;
      if (session.canReadCost && mediaFilter !== "all" && spendInfo) {
        const daySpendRows = spendInfo.attributedRows.filter((r) => r.dateKst === day);
        dSpend = sumOptionalMetric(daySpendRows, "spend");
      }
      const dUv = dVisitIps.size;
      return {
        dateKst: day,
        isProvisional: day === kstDayKey(now),
        browsers: dUv > 0 ? dUv : dBrowsers.size,
        visitUv: dUv,
        visitPv: dVisitPv,
        leads: dLeads,
        uniqueApplicants: dPhones.size,
        spend: session.canReadCost ? dSpend : null,
      };
    });

    // CRM vs Screen Success reconciliation
    const screenSuccessCount = funnel.stages.find((s) => s.stage === "success")?.count ?? 0;
    const screenSuccessMismatch = screenSuccessCount !== filteredInquiries.length && !args.funnelFilter;

    return {
      asOfKst: kstTimestampLabel(now),
      range: {
        startDay: range.startDay,
        endDay: range.endDay,
        includesToday: range.includesToday,
      },
      mediaFilter,
      landing: {
        landingId: landing._id,
        name: landing.name,
        path: landing.path,
        normalizedPath: normalizeLandingPath(landing.path),
        isActive: landing.isActive,
      },
      coverage,
      canReadCost: session.canReadCost,
      canWriteCost: session.canWriteCost,
      partial: eventsPartial || inquiriesPartial || spendPartial || visitsPartial,
      lastEventAtKst: lastEventAt ? kstTimestampLabel(lastEventAt) : null,
      costUpdatedAtKst:
        session.canReadCost && spendInfo?.lastUpdatedAt
          ? kstTimestampLabel(spendInfo.lastUpdatedAt)
          : null,
      costSource:
        session.canReadCost && spendInfo?.sourceTypes.length
          ? spendInfo.sourceTypes
              .map((s) => (s === "api" ? "매체 API" : s === "csv" ? "CSV 입력" : "수동 입력"))
              .join("·")
          : null,
      unallocatableCount: session.canReadCost ? spendInfo?.unallocatableCount || 0 : 0,
      unallocatableSpend: session.canReadCost ? spendInfo?.unallocatableSpend || 0 : 0,
      sessions: allSessions.size,
      visitUv: detailVisitUv,
      visitPv: detailVisitPv,
      eventBrowsers: allViewBrowsers.size,
      summary: summaryMetrics,
      dailyTrend,
      breakdownRows,
      funnel,
      crmReconciliation: {
        screenSuccessCount,
        crmLeads: filteredInquiries.length,
        uniqueApplicants: allPhones.size,
        invalidPhoneLeads,
        mismatch: screenSuccessMismatch,
        mismatchNotice: screenSuccessMismatch
          ? "화면 성공 이벤트와 CRM 실제 접수 건수가 다릅니다. 광고 차단·쿠키 제한·조회 시차(자정 전후)·이벤트 누락 가능성이 있으며 양쪽 수치를 모두 보존합니다."
          : null,
      },
      unattributedForLanding,
      externalLeadForms,
      isSmallSample: allViewBrowsers.size < 30 || allPhones.size < 5,
    };
  },
});

export const exportLandingCsv = query({
  args: {
    sessionToken: v.string(),
    landingId: v.id("landings"),
    period: v.string(),
    customStart: v.optional(v.string()),
    customEnd: v.optional(v.string()),
    mediaFilter: v.string(),
    channelSubdomain: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Reuse strict server auth & cost stripping
    const session = await requireAnySession(ctx, args.sessionToken);
    const channelScope = getEffectiveChannelScope(session, args.channelSubdomain);
    if (!channelScope.allowed) {
      throw new Error("접근 권한이 없는 채널입니다.");
    }
    const permitted = await getPermittedLandingsForSession(ctx, session);
    const landing = permitted.find((l) => l._id === args.landingId);
    if (!landing) {
      throw new Error("해당 랜딩페이지 CSV 내보내기 권한이 없습니다.");
    }

    const range = resolveKstDateRange(
      (args.period as PeriodPreset) || "today",
      args.customStart,
      args.customEnd
    );
    const mediaFilter = (args.mediaFilter as MediaFilter) || "paid_all";

    const events = await ctx.db
      .query("landing_ad_events")
      .withIndex("by_landingId_and_serverTime", (q) =>
        q
          .eq("landingId", landing._id)
          .gte("serverTime", range.startMs)
          .lt("serverTime", range.endExclusiveMs)
      )
      .take(MAX_EVENTS_BATCH);
    const inquiries = await ctx.db
      .query("inquiries")
      .withIndex("by_createdAt", (q) =>
        q.gte("createdAt", range.startMs).lt("createdAt", range.endExclusiveMs)
      )
      .take(MAX_INQUIRIES_BATCH);

    const landingsById = new Map<string, Doc<"landings">>([[String(landing._id), landing]]);
    const landingsByNormPath = new Map<string, Doc<"landings">>([
      [normalizeLandingPath(landing.path), landing],
    ]);

    const agg = new Map<
      string,
      {
        platform: string;
        campaign: string;
        adset: string;
        creative: string;
        browsers: Set<string>;
        opens: Set<string>;
        leads: number;
        phones: Set<string>;
        spend: number | null;
        clicks: number | null;
      }
    >();
    const getRow = (p: string, c: string, s: string, cr: string) => {
      const key = `${p}|${c}|${s}|${cr}`;
      let row = agg.get(key);
      if (!row) {
        row = {
          platform: p,
          campaign: c,
          adset: s,
          creative: cr,
          browsers: new Set(),
          opens: new Set(),
          leads: 0,
          phones: new Set(),
          spend: null,
          clicks: null,
        };
        agg.set(key, row);
      }
      return row;
    };

    for (const ev of events) {
      if (
        channelScope.channelSubdomain &&
        normalizeChannelSubdomain(ev.channelId) !== channelScope.channelSubdomain
      ) {
        continue;
      }
      if (!matchesMediaFilter(mediaFilter, { platform: ev.platform, isPaid: ev.isPaid })) continue;
      const r = getRow(
        ev.platform || "미귀속",
        sanitizeBreakdownUnit(ev.utmCampaign),
        sanitizeBreakdownUnit(ev.adsetId),
        sanitizeBreakdownUnit(ev.utmContent || ev.adId)
      );
      const bk = ev.browserRef || `s:${ev.sessionRef}`;
      if (ev.eventName === "view") r.browsers.add(bk);
      if (ev.eventName === "open") r.opens.add(bk);
    }

    for (const inq of inquiries) {
      if (isInvalidOrTestInquiry(inq)) continue;
      if (
        channelScope.channelSubdomain &&
        normalizeChannelSubdomain(inq.channelId) !== channelScope.channelSubdomain
      ) {
        continue;
      }
      const res = resolveInquiryLandingId(inq, landingsById, landingsByNormPath);
      if (res.isExternalLeadForm || res.landingId !== landing._id) continue;
      const attr = classifyInquiryForAdFilter(inq);
      if (!matchesMediaFilter(mediaFilter, { platform: attr.platform, isPaid: attr.isPaid })) continue;
      const r = getRow(
        attr.platform || "미귀속",
        sanitizeBreakdownUnit(inq.utmCampaign),
        "미귀속",
        sanitizeBreakdownUnit(inq.utmContent)
      );
      r.leads += 1;
      const p = normalizePhoneDigits(inq.phone);
      if (isValidKoreanPhoneDigits(p)) r.phones.add(p);
    }

    if (session.canReadCost) {
      const spendRows = await ctx.db
        .query("landing_ad_spend_daily")
        .withIndex("by_landingId_and_dateKst", (q) =>
          q
            .eq("landingId", landing._id)
            .gte("dateKst", range.startDay)
            .lte("dateKst", range.endDay)
        )
        .take(MAX_SPEND_BATCH);
      const spInfo = resolveSpendBreakdownForQuery(
        spendRows,
        mediaFilter,
        landing._id,
        channelScope.channelSubdomain
      );
      for (const s of spInfo.attributedRows) {
        const r = getRow(
          s.platform || "미귀속",
          sanitizeBreakdownUnit(s.utmCampaign || s.campaignId),
          sanitizeBreakdownUnit(s.adsetId),
          sanitizeBreakdownUnit(s.utmContent || s.adId)
        );
        if (typeof s.spend === "number") r.spend = (r.spend ?? 0) + s.spend;
        if (typeof s.linkClicks === "number") r.clicks = (r.clicks ?? 0) + s.linkClicks;
      }
    }

    const headers = session.canReadCost
      ? ["매체", "캠페인", "광고세트", "소재", "비용(원)", "링크클릭", "방문브라우저", "신청창열기", "상담접수", "순신청", "전환율(%)", "상담당비용(원)"]
      : ["매체", "캠페인", "광고세트", "소재", "링크클릭", "방문브라우저", "신청창열기", "상담접수", "순신청", "전환율(%)"];

    const csvRows = [...agg.values()].map((r) => {
      const m = computeAdMetrics({
        spend: session.canReadCost && mediaFilter !== "all" ? r.spend : null,
        impressions: null,
        linkClicks: r.clicks,
        lpv: null,
        browsers: r.browsers.size,
        leads: r.leads,
        uniqueApplicants: r.phones.size,
        costAllowed: session.canReadCost && mediaFilter !== "all",
      });
      return session.canReadCost
        ? [
            r.platform,
            r.campaign,
            r.adset,
            r.creative,
            m.spend ?? "",
            m.linkClicks ?? "",
            m.browsers,
            r.opens.size,
            m.leads,
            m.uniqueApplicants,
            m.cvr ?? "",
            m.cpa ?? "",
          ]
        : [
            r.platform,
            r.campaign,
            r.adset,
            r.creative,
            m.linkClicks ?? "",
            m.browsers,
            r.opens.size,
            m.leads,
            m.uniqueApplicants,
            m.cvr ?? "",
          ];
    });

    const filename = `landing_ad_summary_${normalizeLandingPath(landing.path).replace(/[^a-z0-9]/gi, "_")}_${range.startDay}_${range.endDay}.csv`;
    return {
      filename,
      csv: buildCsvDocument(headers, csvRows),
      rowCount: csvRows.length,
    };
  },
});

// ============================================================================
// SPEND INPUT, CSV IMPORT (DRY-RUN + COMMIT), AND AD MAPPING (ADMIN / cost_write)
// ============================================================================

export const previewSpendCsvImport = query({
  args: {
    sessionToken: v.string(),
    csvText: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await requireAnySession(ctx, args.sessionToken);
    if (!session.canWriteCost) {
      throw new Error("광고비 입력 권한이 없습니다.");
    }
    if (args.csvText.length > 500_000) {
      throw new Error("CSV 크기가 허용 한도(500KB)를 초과했습니다.");
    }
    const parsed = parseSpendCsv(args.csvText);
    const allLandings = await ctx.db.query("landings").take(MAX_LANDINGS_BATCH);
    const landingsByPath = new Map<string, Doc<"landings">>();
    for (const l of allLandings) {
      landingsByPath.set(normalizeLandingPath(l.path), l);
    }

    let updateCount = 0;
    let insertCount = 0;
    let conflictCount = 0;
    const previewRows = [];

    for (const row of parsed.rows) {
      const existing = await ctx.db
        .query("landing_ad_spend_daily")
        .withIndex("by_dedupeKey", (q) => q.eq("dedupeKey", row.dedupeKey))
        .first();
      const matchedLanding = row.normalizedPath ? landingsByPath.get(row.normalizedPath) : undefined;
      const conflictWithExisting =
        existing &&
        matchedLanding &&
        existing.landingId &&
        existing.landingId !== matchedLanding._id;
      const isConflict = Boolean(row.allocationConflict || conflictWithExisting);
      if (isConflict) conflictCount += 1;
      if (existing) updateCount += 1;
      else insertCount += 1;
      previewRows.push({
        ...row,
        matchedLandingName: matchedLanding?.name || null,
        willUpdate: Boolean(existing),
        allocationConflict: isConflict,
      });
    }

    return {
      totalRows: parsed.rows.length,
      insertCount,
      updateCount,
      conflictCount,
      errors: parsed.errors,
      duplicateKeys: parsed.duplicateKeys,
      conflictKeys: parsed.conflictKeys,
      previewRows: previewRows.slice(0, 50),
    };
  },
});

export const commitSpendCsvImport = mutation({
  args: {
    sessionToken: v.string(),
    csvText: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await requireAnySession(ctx, args.sessionToken);
    if (!session.canWriteCost) {
      throw new Error("광고비 입력 권한이 없습니다.");
    }
    if (args.csvText.length > 500_000) {
      throw new Error("CSV 크기가 허용 한도(500KB)를 초과했습니다.");
    }
    const parsed = parseSpendCsv(args.csvText);
    if (parsed.errors.length > 0) {
      throw new Error(`CSV 검증 오류: ${parsed.errors[0]}`);
    }

    const allLandings = await ctx.db.query("landings").take(MAX_LANDINGS_BATCH);
    const landingsByPath = new Map<string, Doc<"landings">>();
    for (const l of allLandings) {
      landingsByPath.set(normalizeLandingPath(l.path), l);
    }

    const now = Date.now();
    let inserted = 0;
    let updated = 0;
    let unallocatable = 0;

    // Collapse duplicate keys within the same CSV so last row wins deterministically
    const collapsed = new Map<string, (typeof parsed.rows)[number]>();
    for (const row of parsed.rows) {
      collapsed.set(row.dedupeKey, row);
    }

    for (const row of collapsed.values()) {
      const matchedLanding = row.normalizedPath ? landingsByPath.get(row.normalizedPath) : undefined;
      const existing = await ctx.db
        .query("landing_ad_spend_daily")
        .withIndex("by_dedupeKey", (q) => q.eq("dedupeKey", row.dedupeKey))
        .first();

      const crossLandingConflict =
        Boolean(row.allocationConflict) ||
        Boolean(existing && existing.landingId && matchedLanding && existing.landingId !== matchedLanding._id);

      const allocationStatus = crossLandingConflict
        ? "unallocatable"
        : matchedLanding
          ? "attributed"
          : "unattributed";
      if (allocationStatus === "unallocatable") unallocatable += 1;

      if (existing) {
        // Keep API precedence while storing manual revision history
        const preserveApi = existing.sourceType === "api";
        const history = [
          ...(existing.revisionHistory || []).slice(-19),
          {
            updatedAt: now,
            updatedBy: session.accountId,
            sourceType: "csv",
            spend: row.spend,
            impressions: row.impressions,
            linkClicks: row.linkClicks,
            lpv: row.lpv,
            note: preserveApi ? "API 우선 유지 (CSV 원본 보존)" : "CSV 갱신",
          },
        ];
        await ctx.db.patch(existing._id, {
          ...(preserveApi
            ? { revisionHistory: history }
            : {
                spend: row.spend,
                impressions: row.impressions,
                linkClicks: row.linkClicks,
                lpv: row.lpv,
                currency: row.currency,
                sourceType: "csv",
                allocationStatus,
                landingId: crossLandingConflict ? undefined : matchedLanding?._id ?? existing.landingId,
                landingPath: row.landingPath ?? existing.landingPath,
                normalizedPath: row.normalizedPath ?? existing.normalizedPath,
                channelCode: row.channelCode ?? existing.channelCode,
                utmSource: row.utmSource ?? existing.utmSource,
                utmMedium: row.utmMedium ?? existing.utmMedium,
                utmCampaign: row.utmCampaign ?? existing.utmCampaign,
                utmContent: row.utmContent ?? existing.utmContent,
                updatedAt: now,
                updatedBy: session.accountId,
                revisionHistory: history,
              }),
        });
        updated += 1;
      } else {
        await ctx.db.insert("landing_ad_spend_daily", {
          dedupeKey: row.dedupeKey,
          dateKst: row.dateKst,
          breakdown: row.breakdown,
          platform: row.platform,
          accountId: row.accountId,
          campaignId: row.campaignId,
          adsetId: row.adsetId,
          adId: row.adId,
          landingPath: row.landingPath,
          normalizedPath: row.normalizedPath,
          channelCode: row.channelCode,
          landingId: crossLandingConflict ? undefined : matchedLanding?._id,
          utmSource: row.utmSource,
          utmMedium: row.utmMedium,
          utmCampaign: row.utmCampaign,
          utmContent: row.utmContent,
          currency: row.currency,
          spend: row.spend,
          impressions: row.impressions,
          linkClicks: row.linkClicks,
          lpv: row.lpv,
          sourceType: "csv",
          allocationStatus,
          updatedAt: now,
          updatedBy: session.accountId,
          revisionHistory: [
            {
              updatedAt: now,
              updatedBy: session.accountId,
              sourceType: "csv",
              spend: row.spend,
              impressions: row.impressions,
              linkClicks: row.linkClicks,
              lpv: row.lpv,
              note: "CSV 최초 등록",
            },
          ],
        });
        inserted += 1;
      }
    }

    return { ok: true, inserted, updated, unallocatable };
  },
});

export const upsertManualSpend = mutation({
  args: {
    sessionToken: v.string(),
    dateKst: v.string(),
    platform: v.string(),
    accountId: v.string(),
    campaignId: v.optional(v.string()),
    adsetId: v.optional(v.string()),
    adId: v.optional(v.string()),
    landingId: v.id("landings"),
    channelCode: v.optional(v.string()),
    utmCampaign: v.optional(v.string()),
    utmContent: v.optional(v.string()),
    currency: v.string(),
    spend: v.optional(v.number()),
    impressions: v.optional(v.number()),
    linkClicks: v.optional(v.number()),
    lpv: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const session = await requireAnySession(ctx, args.sessionToken);
    if (!session.canWriteCost) {
      throw new Error("광고비 입력 권한이 없습니다.");
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.dateKst)) {
      throw new Error("날짜 형식이 올바르지 않습니다. (YYYY-MM-DD)");
    }
    const landing = await ctx.db.get("landings", args.landingId);
    if (!landing) throw new Error("랜딩페이지를 찾을 수 없습니다.");

    const platform = args.platform.trim().toLowerCase();
    const accountId = args.accountId.trim();
    const breakdown = args.adId ? "ad" : args.adsetId ? "adset" : args.campaignId ? "campaign" : "total";
    const unitId = args.adId || args.adsetId || args.campaignId || "ALL";
    const dedupeKey = `${platform}|${accountId}|${unitId}|${args.dateKst}|${breakdown}`;
    const now = Date.now();

    const existing = await ctx.db
      .query("landing_ad_spend_daily")
      .withIndex("by_dedupeKey", (q) => q.eq("dedupeKey", dedupeKey))
      .first();

    const isConflict = Boolean(existing && existing.landingId && existing.landingId !== landing._id);
    const allocationStatus = isConflict ? "unallocatable" : "attributed";

    if (existing) {
      const history = [
        ...(existing.revisionHistory || []).slice(-19),
        {
          updatedAt: now,
          updatedBy: session.accountId,
          sourceType: "manual",
          spend: args.spend,
          impressions: args.impressions,
          linkClicks: args.linkClicks,
          lpv: args.lpv,
          note: "수동 수정",
        },
      ];
      await ctx.db.patch(existing._id, {
        spend: args.spend,
        impressions: args.impressions,
        linkClicks: args.linkClicks,
        lpv: args.lpv,
        currency: args.currency.toUpperCase(),
        allocationStatus,
        landingId: isConflict ? undefined : landing._id,
        landingPath: landing.path,
        normalizedPath: normalizeLandingPath(landing.path),
        channelCode: normalizeChannelSubdomain(args.channelCode),
        utmCampaign: sanitizeUtmTag(args.utmCampaign),
        utmContent: sanitizeUtmTag(args.utmContent),
        sourceType: "manual",
        updatedAt: now,
        updatedBy: session.accountId,
        revisionHistory: history,
      });
      return { id: existing._id, updated: true, allocationStatus };
    }

    const id = await ctx.db.insert("landing_ad_spend_daily", {
      dedupeKey,
      dateKst: args.dateKst,
      breakdown,
      platform,
      accountId,
      campaignId: args.campaignId?.trim() || undefined,
      adsetId: args.adsetId?.trim() || undefined,
      adId: args.adId?.trim() || undefined,
      landingPath: landing.path,
      normalizedPath: normalizeLandingPath(landing.path),
      channelCode: normalizeChannelSubdomain(args.channelCode),
      landingId: landing._id,
      utmSource: platform,
      utmMedium: "paid_social",
      utmCampaign: sanitizeUtmTag(args.utmCampaign),
      utmContent: sanitizeUtmTag(args.utmContent),
      currency: args.currency.toUpperCase(),
      spend: args.spend,
      impressions: args.impressions,
      linkClicks: args.linkClicks,
      lpv: args.lpv,
      sourceType: "manual",
      allocationStatus: "attributed",
      updatedAt: now,
      updatedBy: session.accountId,
      revisionHistory: [
        {
          updatedAt: now,
          updatedBy: session.accountId,
          sourceType: "manual",
          spend: args.spend,
          impressions: args.impressions,
          linkClicks: args.linkClicks,
          lpv: args.lpv,
          note: "수동 등록",
        },
      ],
    });
    return { id, updated: false, allocationStatus: "attributed" };
  },
});

export const getCampaign5dComparison = query({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await requireAnySession(ctx, args.sessionToken);
    if (session.role !== "admin") {
      throw new Error("총괄관리자 전용 대조 조회입니다.");
    }
    const legacyReport = await ctx.runQuery(internal.lgSpecial.campaignReport, {});
    const lgSpecial = await resolveLandingByPath(ctx, "/lg-special");
    if (!lgSpecial) {
      return { legacyReport, newSummary: null, note: "/lg-special 랜딩 레코드를 찾지 못했습니다." };
    }

    const fromMs = Date.parse("2026-12-29T00:00:00+09:00");
    const untilMs = Date.parse("2027-01-03T00:00:00+09:00");

    const newEvents = await ctx.db
      .query("landing_ad_events")
      .withIndex("by_landingId_and_serverTime", (q) =>
        q.eq("landingId", lgSpecial._id).gte("serverTime", fromMs).lt("serverTime", untilMs)
      )
      .take(MAX_EVENTS_BATCH);
    const viewBrowsers = new Set<string>();
    for (const e of newEvents) {
      if (e.eventName === "view" && e.utmCampaign === "lg_special_5d" && e.platform === "instagram" && e.isPaid) {
        viewBrowsers.add(e.browserRef || `s:${e.sessionRef}`);
      }
    }
    const newInquiries = await ctx.db
      .query("inquiries")
      .withIndex("by_createdAt", (q) => q.gte("createdAt", fromMs).lt("createdAt", untilMs))
      .take(MAX_INQUIRIES_BATCH);
    const matchedInq = newInquiries.filter(
      (r) =>
        !isInvalidOrTestInquiry(r) &&
        r.trafficChannel === "lg_special" &&
        r.utmCampaign === "lg_special_5d" &&
        r.utmMedium === "paid_social" &&
        r.utmSource === "instagram"
    );
    const uniquePhones = new Set(matchedInq.map((r) => normalizePhoneDigits(r.phone)).filter(isValidKoreanPhoneDigits));

    return {
      legacyReport,
      newSummary: {
        windowKst: "2026-12-29 00:00 ~ 2027-01-03 00:00 미만",
        browsers: viewBrowsers.size,
        leads: matchedInq.length,
        uniqueApplicants: uniquePhones.size,
      },
      note: "기존 5일 캠페인 보고서(lg_special_funnel: 2026-12-29 06:00 시작, 5종 소재 한정, 7일 후 자동 삭제)와 신규 공통 모듈은 서로 이중 합산하지 않고 별도 출처로 대조합니다.",
    };
  },
});

// Retention cleanup (does NOT touch lg_special_funnel!)
export const cleanupExpiredAdEvents = internalMutation({
  args: { retentionDays: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const days = Math.max(30, args.retentionDays || EVENT_RETENTION_DAYS);
    const cutoff = Date.now() - days * DAY_MS;
    const oldBatch = await ctx.db
      .query("landing_ad_events")
      .withIndex("by_serverTime", (q) => q.lt("serverTime", cutoff))
      .take(200);
    for (const row of oldBatch) {
      await ctx.db.delete(row._id);
    }
    return { deleted: oldBatch.length, hasMore: oldBatch.length === 200 };
  },
});
