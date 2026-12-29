/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

async function setupFixture() {
  const t = convexTest(schema, modules);
  const now = Date.now();

  const ids = await t.run(async (ctx) => {
    const landingA = await ctx.db.insert("landings", {
      name: "LG 가전구독 특별 할인전",
      path: "/lg-special",
      isActive: true,
    });
    const landingB = await ctx.db.insert("landings", {
      name: "해피효원 스페셜299(1+1)",
      path: "/lgplus",
      isActive: true,
    });
    await ctx.db.insert("channels", {
      accountId: "chA",
      password: "pwA",
      subdomain: "partner-a",
      status: "정상",
      channelName: "파트너A",
      managerName: "담당A",
      managerContact: "010-0000-0001",
      landingPages: ["/lg-special"],
    });
    await ctx.db.insert("channels", {
      accountId: "chB",
      password: "pwB",
      subdomain: "partner-b",
      status: "정상",
      channelName: "파트너B",
      managerName: "담당B",
      managerContact: "010-0000-0002",
      landingPages: ["/lgplus"],
    });
    const adminToken = "admin_test_token_123456";
    const chAToken = "ch_a_test_token_123456";
    await ctx.db.insert("admin_sessions", {
      token: adminToken,
      accountId: "admin",
      role: "admin",
      permissions: ["cost_read", "cost_write"],
      createdAt: now,
      expiresAt: now + 86400000,
    });
    await ctx.db.insert("admin_sessions", {
      token: chAToken,
      accountId: "chA",
      role: "channel",
      channelSubdomain: "partner-a",
      permissions: [],
      createdAt: now,
      expiresAt: now + 86400000,
    });
    return { landingA, landingB, adminToken, chAToken };
  });

  return { t, ...ids };
}

describe("landingAdAnalytics convex integration", () => {
  test("enforces channel isolation and strips cost metrics server-side (checklist #04)", async () => {
    const { t, landingA, landingB, adminToken, chAToken } = await setupFixture();
    const todayKst = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

    await t.mutation(api.landingAdAnalytics.upsertManualSpend, {
      sessionToken: adminToken,
      dateKst: todayKst,
      platform: "instagram",
      accountId: "1838659110520087",
      adId: "ad_home",
      landingId: landingA,
      channelCode: "partner-a",
      utmCampaign: "lg_special_5d",
      utmContent: "home",
      currency: "KRW",
      spend: 8600,
      impressions: 1050,
      linkClicks: 90,
      lpv: 78,
    });

    // Admin sees both landings and spend
    const adminSummary = await t.query(api.landingAdAnalytics.getBatchLandingSummary, {
      sessionToken: adminToken,
      period: "today",
      mediaFilter: "paid_all",
    });
    expect(adminSummary.items.length).toBe(2);
    expect(adminSummary.canReadCost).toBe(true);
    const adminItemA = adminSummary.items.find((x) => x.landingId === landingA)!;
    expect(adminItemA.spend).toBe(8600);

    // Channel A sees ONLY landingA, cost fields stripped strictly to null & costRestricted=true
    const chSummary = await t.query(api.landingAdAnalytics.getBatchLandingSummary, {
      sessionToken: chAToken,
      period: "today",
      mediaFilter: "paid_all",
    });
    expect(chSummary.items.length).toBe(1);
    expect(chSummary.items[0].landingId).toBe(landingA);
    expect(chSummary.canReadCost).toBe(false);
    expect(chSummary.items[0].costRestricted).toBe(true);
    expect(chSummary.items[0].spend).toBeNull();
    expect(chSummary.items[0].cpa).toBeNull();

    // Channel A requesting landingB detail MUST fail
    await expect(
      t.query(api.landingAdAnalytics.getLandingDetail, {
        sessionToken: chAToken,
        landingId: landingB,
        period: "today",
        mediaFilter: "paid_all",
      })
    ).rejects.toThrow();

    // Channel A requesting partner-b directly MUST fail
    await expect(
      t.query(api.landingAdAnalytics.getBatchLandingSummary, {
        sessionToken: chAToken,
        period: "today",
        mediaFilter: "paid_all",
        channelSubdomain: "partner-b",
      })
    ).rejects.toThrow();

    // Channel A CSV export MUST exclude cost columns
    const chCsv = await t.query(api.landingAdAnalytics.exportLandingCsv, {
      sessionToken: chAToken,
      landingId: landingA,
      period: "today",
      mediaFilter: "paid_all",
    });
    expect(chCsv.csv).not.toContain("비용(원)");
    expect(chCsv.csv).not.toContain("상담당비용");
  });

  test("deduplicates unique applicants across creatives and isolates unattributed/external forms (checklist #12 & #13)", async () => {
    const { t, landingA, adminToken } = await setupFixture();
    const now = Date.now();

    await t.run(async (ctx) => {
      // Same phone submits via creative A and creative B -> 2 leads, 1 unique each, 1 unique overall
      await ctx.db.insert("inquiries", {
        name: "홍길동",
        phone: "010-1111-2222",
        productName: "[LG특별할인전] 정수기",
        status: "대기",
        createdAt: now,
        source: "lg_only_subscription",
        inflow: "landing",
        landingId: landingA,
        utmSource: "instagram",
        utmMedium: "paid_social",
        utmCampaign: "lg_special_5d",
        utmContent: "home",
      });
      await ctx.db.insert("inquiries", {
        name: "홍길동",
        phone: "01011112222",
        productName: "[LG특별할인전] 워시타워",
        status: "대기",
        createdAt: now + 1000,
        source: "lg_only_subscription",
        inflow: "landing",
        landingId: landingA,
        utmSource: "instagram",
        utmMedium: "paid_social",
        utmCampaign: "lg_special_5d",
        utmContent: "wash",
      });
      // Unattributed lead (no UTM) -> excluded from paid_all
      await ctx.db.insert("inquiries", {
        name: "김미귀속",
        phone: "010-3333-4444",
        productName: "일반 상담",
        status: "대기",
        createdAt: now + 2000,
        inflow: "landing",
      });
      // External lead form (daangn) -> excluded from paid_all
      await ctx.db.insert("inquiries", {
        name: "박당근",
        phone: "010-5555-6666",
        productName: "당근 리드폼",
        status: "대기",
        createdAt: now + 3000,
        source: "daangn",
        inflow: "daangn",
      });
    });

    const detail = await t.query(api.landingAdAnalytics.getLandingDetail, {
      sessionToken: adminToken,
      landingId: landingA,
      period: "today",
      mediaFilter: "paid_all",
    });
    expect(detail.summary.leads).toBe(2);
    expect(detail.summary.uniqueApplicants).toBe(1);
    expect(detail.externalLeadForms).toBe(1);

    const homeRow = detail.breakdownRows.find((r) => r.utmContent === "home")!;
    const washRow = detail.breakdownRows.find((r) => r.utmContent === "wash")!;
    expect(homeRow.uniqueApplicants).toBe(1);
    expect(washRow.uniqueApplicants).toBe(1);
  });

  test("idempotent requestKey prevents duplicate CRM leads on retry (checklist #11)", async () => {
    const { t } = await setupFixture();
    const id1 = await t.mutation(api.inquiries.create, {
      name: "재시도테스트",
      phone: "010-9999-8888",
      productName: "[LG특별할인전] LG 가전구독 특별 할인전",
      source: "lg_only_subscription",
      inflow: "landing",
      landingPath: "/lg-special",
      requestKey: "REQ_test_idempotency_001",
    });
    const id2 = await t.mutation(api.inquiries.create, {
      name: "재시도테스트",
      phone: "010-9999-8888",
      productName: "[LG특별할인전] LG 가전구독 특별 할인전",
      source: "lg_only_subscription",
      inflow: "landing",
      landingPath: "/lg-special",
      requestKey: "REQ_test_idempotency_001",
    });
    expect(id2).toBe(id1);

    const rows = await t.run(async (ctx) => ctx.db.query("inquiries").collect());
    expect(rows.length).toBe(1);
  });

  test("spend CSV upsert updates without double-counting and isolates cross-landing conflicts (checklist #16 & #17)", async () => {
    const { t, landingA, adminToken } = await setupFixture();
    const csv1 = [
      "date_kst,platform,account_id,campaign_id,adset_id,ad_id,landing_path,channel_code,utm_source,utm_medium,utm_campaign,utm_content,currency,spend,impressions,link_clicks,lpv",
      "2026-12-29,instagram,1838659110520087,c1,s1,ad1,/lg-special/,,instagram,paid_social,lg_special_5d,home,KRW,4100,500,48,42",
    ].join("\n");
    const csv2 = [
      "date_kst,platform,account_id,campaign_id,adset_id,ad_id,landing_path,channel_code,utm_source,utm_medium,utm_campaign,utm_content,currency,spend,impressions,link_clicks,lpv",
      "2026-12-29,instagram,1838659110520087,c1,s1,ad1,/lg-special/,,instagram,paid_social,lg_special_5d,home,KRW,4500,520,50,44",
    ].join("\n");

    const r1 = await t.mutation(api.landingAdAnalytics.commitSpendCsvImport, {
      sessionToken: adminToken,
      csvText: csv1,
    });
    expect(r1.inserted).toBe(1);

    const r2 = await t.mutation(api.landingAdAnalytics.commitSpendCsvImport, {
      sessionToken: adminToken,
      csvText: csv2,
    });
    expect(r2.updated).toBe(1);

    // Same ad assigned to different landing -> unallocatable!
    const conflictCsv = [
      "date_kst,platform,account_id,campaign_id,adset_id,ad_id,landing_path,channel_code,currency,spend",
      "2026-12-29,instagram,1838659110520087,c1,s1,ad1,/lgplus/,,KRW,4500",
    ].join("\n");
    const r3 = await t.mutation(api.landingAdAnalytics.commitSpendCsvImport, {
      sessionToken: adminToken,
      csvText: conflictCsv,
    });
    expect(r3.unallocatable).toBe(1);

    const detail = await t.query(api.landingAdAnalytics.getLandingDetail, {
      sessionToken: adminToken,
      landingId: landingA,
      period: "custom",
      customStart: "2026-12-29",
      customEnd: "2026-12-29",
      mediaFilter: "paid_all",
    });
    expect(detail.summary.spend).toBeNull(); // conflicting ad excluded from double counting
  });

  test("analytics tables never store PII and deduplicate event IDs (checklist #21)", async () => {
    const { t } = await setupFixture();
    const touch = await t.mutation(api.landingAdAnalytics.ingestAdTouch, {
      landingPath: "/lg-special/",
      sessionRef: "s_session_abc123",
      browserRef: "b_browser_xyz789",
      utmSource: "instagram",
      utmMedium: "paid_social",
      utmCampaign: "lg_special_5d",
      utmContent: "home",
    });
    expect(touch.ok).toBe(true);

    const e1 = await t.mutation(api.landingAdAnalytics.ingestAdEvent, {
      eventId: "ev_view_dedup_0001",
      eventName: "view",
      landingPath: "/lg-special/",
      touchId: touch.touchId,
      sessionRef: "s_session_abc123",
      browserRef: "b_browser_xyz789",
    });
    const e2 = await t.mutation(api.landingAdAnalytics.ingestAdEvent, {
      eventId: "ev_view_dedup_0001",
      eventName: "view",
      landingPath: "/lg-special/",
      touchId: touch.touchId,
      sessionRef: "s_session_abc123",
      browserRef: "b_browser_xyz789",
    });
    expect(e1.ok).toBe(true);
    expect(e2.deduplicated).toBe(true);

    const storedEvents = await t.run(async (ctx) => ctx.db.query("landing_ad_events").collect());
    expect(storedEvents.length).toBe(1);
    const json = JSON.stringify(storedEvents[0]);
    expect(json).not.toContain("phone");
    expect(json).not.toContain("name");
    expect(json).not.toContain("ip");
  });

  test("landing path history closes previous owner on path reuse", async () => {
    const { t, landingA, landingB } = await setupFixture();
    await t.mutation(api.landings.update, { id: landingA, path: "/lg-special-old" });
    await t.mutation(api.landings.update, { id: landingB, path: "/lg-special" });

    const history = await t.run(async (ctx) =>
      ctx.db.query("landing_path_history").collect()
    );
    const activeForNew = history.filter((h) => h.normalizedPath === "/lg-special" && h.effectiveTo === undefined);
    expect(activeForNew.length).toBe(1);
    expect(activeForNew[0].landingId).toBe(landingB);
  });

  test("syncs non-bot visit UV/PV exactly with stats.getDashboardStats without leaking IPs", async () => {
    const { t, landingA, landingB, adminToken, chAToken } = await setupFixture();
    const now = Date.now();

    await t.run(async (ctx) => {
      // 1. Direct visit on /lg-special (IP 1)
      await ctx.db.insert("visits", {
        ip: "1.1.1.1",
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        path: "/lg-special",
        timestamp: now,
        trafficChannel: "direct_pc",
      });
      // 2. Same IP repeats with trailing slash -> UV still 1, PV 2
      await ctx.db.insert("visits", {
        ip: "1.1.1.1",
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        path: "/lg-special/",
        timestamp: now + 1000,
        trafficChannel: "direct_pc",
      });
      // 3. Instagram paid visit on partner-a subpath (IP 2) -> rolled up to /lg-special
      await ctx.db.insert("visits", {
        ip: "2.2.2.2",
        userAgent: "Mozilla/5.0 Instagram",
        path: "/lg-special/partner-a?utm_source=instagram&utm_medium=paid_social",
        channelId: "partner-a",
        timestamp: now + 2000,
        trafficChannel: "instagram_ad",
        utmSource: "instagram",
        utmMedium: "paid_social",
      });
      // 4. Bot visit on /lg-special -> MUST be excluded from both Statistics and Landing summary
      await ctx.db.insert("visits", {
        ip: "9.9.9.9",
        userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
        path: "/lg-special",
        timestamp: now + 3000,
      });
      // 5. Kakao AdFit visit (no UTM!) on /lgplus (IP 3) -> counted in paid_all & all
      await ctx.db.insert("visits", {
        ip: "3.3.3.3",
        userAgent: "Mozilla/5.0 AdFitSDK",
        path: "/lgplus",
        channelId: "partner-b",
        timestamp: now + 4000,
        trafficChannel: "kakao_ad",
      });
    });

    const dashStats = await t.query(api.stats.getDashboardStats, { period: "today" });
    expect(dashStats.botVisitsCount).toBe(1);
    expect(dashStats.summary.pv).toBe(4);
    expect(dashStats.summary.uv).toBe(3);

    const dashA = dashStats.landingStats.find((l) => l.path === "/lg-special")!;
    const dashB = dashStats.landingStats.find((l) => l.path === "/lgplus")!;
    expect(dashA.uv).toBe(2);
    expect(dashA.pv).toBe(3);
    expect(dashB.uv).toBe(1);
    expect(dashB.pv).toBe(1);

    // Admin mediaFilter='all' matches Statistics EXACTLY
    const summaryAll = await t.query(api.landingAdAnalytics.getBatchLandingSummary, {
      sessionToken: adminToken,
      period: "today",
      mediaFilter: "all",
    });
    const itemAAll = summaryAll.items.find((x) => x.landingId === landingA)!;
    const itemBAll = summaryAll.items.find((x) => x.landingId === landingB)!;
    expect(itemAAll.browsers).toBe(dashA.uv);
    expect(itemAAll.visitUv).toBe(dashA.uv);
    expect(itemAAll.visitPv).toBe(dashA.pv);
    expect(itemBAll.browsers).toBe(dashB.uv);
    expect(itemBAll.visitUv).toBe(dashB.uv);
    expect(itemBAll.visitPv).toBe(dashB.pv);

    // Ensure raw IPs never leak
    const serialized = JSON.stringify(summaryAll);
    expect(serialized).not.toContain("1.1.1.1");
    expect(serialized).not.toContain("2.2.2.2");
    expect(serialized).not.toContain("3.3.3.3");

    // Paid filter includes instagram_ad (landingA) and UA-based kakao_ad (landingB)
    const summaryPaid = await t.query(api.landingAdAnalytics.getBatchLandingSummary, {
      sessionToken: adminToken,
      period: "today",
      mediaFilter: "paid_all",
    });
    expect(summaryPaid.items.find((x) => x.landingId === landingA)!.visitUv).toBe(1);
    expect(summaryPaid.items.find((x) => x.landingId === landingB)!.visitUv).toBe(1);

    // Detail matches too
    const detailA = await t.query(api.landingAdAnalytics.getLandingDetail, {
      sessionToken: adminToken,
      landingId: landingA,
      period: "today",
      mediaFilter: "all",
    });
    expect(detailA.visitUv).toBe(2);
    expect(detailA.visitPv).toBe(3);
    expect(detailA.summary.browsers).toBe(2);
    expect(JSON.stringify(detailA)).not.toContain("1.1.1.1");

    // Channel A sees only partner-a visits on landingA
    const chASummary = await t.query(api.landingAdAnalytics.getBatchLandingSummary, {
      sessionToken: chAToken,
      period: "today",
      mediaFilter: "all",
    });
    expect(chASummary.items.length).toBe(1);
    expect(chASummary.items[0].visitUv).toBe(1);
    expect(chASummary.items[0].visitPv).toBe(1);
  });
});
