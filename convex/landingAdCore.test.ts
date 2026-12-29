import { describe, expect, test } from "vitest";
import {
  buildCsvDocument,
  buildSafeAdUrl,
  classifyAdPlatform,
  computeAdMetrics,
  computeSequentialFunnel,
  escapeCsvCell,
  kstDayKey,
  mapTrafficChannelToAdPlatform,
  normalizeLandingPath,
  parseSpendCsv,
  resolveCanonicalLandingPath,
  resolveKstDateRange,
  resolveLandingTrackingCoverage,
  sortLandingRows,
} from "./landingAdCore";

describe("landingAdCore", () => {
  test("normalizes trailing slashes without prefix confusion", () => {
    expect(normalizeLandingPath("/lg-special")).toBe("/lg-special");
    expect(normalizeLandingPath("/lg-special/")).toBe("/lg-special");
    expect(normalizeLandingPath("/LG-SPECIAL/?utm_source=instagram#top")).toBe("/lg-special");
    expect(normalizeLandingPath("/")).toBe("/");
    expect(normalizeLandingPath("/lg-special-2")).not.toBe(normalizeLandingPath("/lg-special"));
  });

  test("resolves KST boundaries precisely (12/29 00:00 included, 1/3 00:00 excluded)", () => {
    const startMs = Date.parse("2026-12-29T00:00:00+09:00");
    const endBoundaryMs = Date.parse("2027-01-03T00:00:00+09:00");
    const range = resolveKstDateRange("custom", "2026-12-29", "2027-01-02", startMs);

    expect(range.startMs).toBe(startMs);
    expect(range.endExclusiveMs).toBe(endBoundaryMs);
    expect(kstDayKey(startMs)).toBe("2026-12-29");
    expect(kstDayKey(endBoundaryMs - 1)).toBe("2027-01-02");
    expect(kstDayKey(endBoundaryMs)).toBe("2027-01-03");
    expect(startMs >= range.startMs && startMs < range.endExclusiveMs).toBe(true);
    expect(endBoundaryMs >= range.startMs && endBoundaryMs < range.endExclusiveMs).toBe(false);
  });

  test("computes spec verification example (#07 section & checklist #18)", () => {
    // 12/29 morning example: spend 2369, imp 119, clicks 7, lpv 7, browsers 10, leads 0, unique 0
    const m1 = computeAdMetrics({
      spend: 2369,
      impressions: 119,
      linkClicks: 7,
      lpv: 7,
      browsers: 10,
      leads: 0,
      uniqueApplicants: 0,
    });
    expect(m1.ctr).toBe(5.88);
    expect(m1.cpc).toBe(338);
    expect(m1.cvr).toBe(0);
    expect(m1.cpa).toBeNull();

    // Checklist #18: spend 8600, browsers 74, leads 5, unique 4
    const m2 = computeAdMetrics({
      spend: 8600,
      impressions: 1050,
      linkClicks: 90,
      lpv: 78,
      browsers: 74,
      leads: 5,
      uniqueApplicants: 4,
    });
    expect(m2.cvr).toBe(5.41);
    expect(m2.cpa).toBe(2150);

    // CVR > 100% is NOT capped; flagged for review
    const over = computeAdMetrics({
      spend: 1000,
      impressions: 10,
      linkClicks: 5,
      lpv: 5,
      browsers: 2,
      leads: 3,
      uniqueApplicants: 3,
    });
    expect(over.cvr).toBe(150);
    expect(over.cvrOver100).toBe(true);
  });

  test("computes strict sequential funnel (checklist #10 & #25)", () => {
    const map = new Map<string, Array<{ eventName: any; serverTime: number }>>();
    // 10 browsers: 3 reach open, 0 start/submit/success; 2 close; 3 view terms
    for (let i = 0; i < 10; i++) {
      const evs: Array<{ eventName: any; serverTime: number }> = [{ eventName: "view", serverTime: 100 }];
      if (i < 3) evs.push({ eventName: "open", serverTime: 200 });
      if (i < 2) evs.push({ eventName: "closed", serverTime: 300 });
      if (i < 3) evs.push({ eventName: "terms", serverTime: 150 });
      map.set(`b${i}`, evs);
    }
    // Add 1 browser that skipped open/start/submit and fired success directly: must NOT backfill!
    map.set("skipper", [
      { eventName: "view", serverTime: 100 },
      { eventName: "success", serverTime: 500 },
      { eventName: "closed", serverTime: 400 }, // excluded from nonSuccessBehaviors because success reached
    ]);

    const res = computeSequentialFunnel(map);
    const byStage = Object.fromEntries(res.stages.map((s) => [s.stage, s]));
    expect(byStage.view.count).toBe(11);
    expect(byStage.open.count).toBe(3);
    expect(byStage.open.dropCount).toBe(8);
    expect(byStage.start.count).toBe(0);
    expect(byStage.start.dropCount).toBe(3);
    expect(byStage.start.dropRate).toBe(100);
    expect(byStage.submit.dropRate).toBeNull(); // denominator 0 -> null ('—')
    expect(byStage.success.count).toBe(0); // NOT backfilled!
    expect(byStage.success.skippedRawCount).toBe(1);
    expect(res.nonSuccessBehaviors.closed).toBe(2); // skipper excluded because reached success
    expect(res.nonSuccessBehaviors.terms).toBe(3);
  });

  test("exact checklist #10 values: 10 -> 3 -> 0 -> 0 -> 0", () => {
    const map = new Map<string, Array<{ eventName: any; serverTime: number }>>();
    for (let i = 0; i < 10; i++) {
      const evs: Array<{ eventName: any; serverTime: number }> = [{ eventName: "view", serverTime: 1 }];
      if (i < 3) evs.push({ eventName: "open", serverTime: 2 });
      map.set(`b${i}`, evs);
    }
    const res = computeSequentialFunnel(map);
    expect(res.stages.map((s) => s.count)).toEqual([10, 3, 0, 0, 0]);
    expect(res.stages[1].dropCount).toBe(7);
    expect(res.stages[1].dropRate).toBe(70);
    expect(res.stages[2].dropCount).toBe(3);
    expect(res.stages[2].dropRate).toBe(100);
    expect(res.stages[3].dropRate).toBeNull();
    expect(res.stages[4].dropRate).toBeNull();
  });

  test("builds safe ad URLs preserving business query & hash and deduplicating UTM (checklist #06)", () => {
    const ok = buildSafeAdUrl({
      baseOrigin: "https://hyowon-life.com",
      landingPath: "/lg-special/",
      channelSubdomain: "partner1",
      existingQuery: "ref=abc&utm_source=old&utm_campaign=dup",
      existingHash: "#products",
      utmSource: "instagram",
      utmMedium: "paid_social",
      utmCampaign: "lg_special_5d",
      utmContent: "home",
      allowedOrigins: ["https://hyowon-life.com"],
    });
    expect(ok.ok).toBe(true);
    const parsed = new URL(ok.url!);
    expect(parsed.pathname).toBe("/lg-special/partner1");
    expect(parsed.searchParams.get("ref")).toBe("abc");
    expect(parsed.searchParams.getAll("utm_source")).toEqual(["instagram"]);
    expect(parsed.searchParams.getAll("utm_campaign")).toEqual(["lg_special_5d"]);
    expect(parsed.hash).toBe("#products");

    // Blocks external domain, PII, and auth tokens
    expect(
      buildSafeAdUrl({
        baseOrigin: "https://hyowon-life.com",
        landingPath: "https://evil.example/phish",
        utmSource: "instagram",
        utmMedium: "paid_social",
        utmCampaign: "camp",
      }).ok
    ).toBe(false);
    expect(
      buildSafeAdUrl({
        baseOrigin: "https://hyowon-life.com",
        landingPath: "/lg-special",
        existingQuery: "phone=01012345678",
        utmSource: "instagram",
        utmMedium: "paid_social",
        utmCampaign: "camp",
      }).ok
    ).toBe(false);
    expect(
      buildSafeAdUrl({
        baseOrigin: "https://hyowon-life.com",
        landingPath: "/lg-special",
        existingQuery: "adminToken=secret",
        utmSource: "instagram",
        utmMedium: "paid_social",
        utmCampaign: "camp",
      }).ok
    ).toBe(false);
  });

  test("neutralizes CSV formula injection and distinguishes blank vs 0 in spend CSV", () => {
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("@cmd")).toBe("'@cmd");
    const doc = buildCsvDocument(["a", "b"], [["=evil", "normal"]]);
    expect(doc.startsWith("\uFEFF")).toBe(true);
    expect(doc).toContain("'=evil");

    const csv = [
      "date_kst,platform,account_id,campaign_id,adset_id,ad_id,landing_path,channel_code,utm_source,utm_medium,utm_campaign,utm_content,currency,spend,impressions,link_clicks,lpv",
      "2026-12-29,instagram,1838659110520087,c1,s1,a1,/lg-special/,,instagram,paid_social,lg_special_5d,home,KRW,0,100,,7",
      "2026-12-29,instagram,1838659110520087,c1,s1,a2,/lg-special/,,instagram,paid_social,lg_special_5d,kitchen,KRW,4100,200,10,8",
    ].join("\n");
    const parsed = parseSpendCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows[0].accountId).toBe("1838659110520087"); // string preserved
    expect(parsed.rows[0].spend).toBe(0); // explicit 0
    expect(parsed.rows[0].linkClicks).toBeUndefined(); // blank = unprovided
    expect(parsed.rows[1].spend).toBe(4100);

    // Cross-landing conflict detection
    const conflictCsv = [
      "date_kst,platform,account_id,campaign_id,adset_id,ad_id,landing_path,channel_code,currency,spend",
      "2026-12-29,instagram,acc,c1,s1,shared_ad,/lg-special/,,KRW,5000",
      "2026-12-29,instagram,acc,c1,s1,shared_ad,/lgplus/,,KRW,5000",
    ].join("\n");
    const conflictParsed = parseSpendCsv(conflictCsv);
    expect(conflictParsed.conflictKeys.length).toBe(1);
    expect(conflictParsed.rows[0].allocationConflict).toBe(true);
    expect(conflictParsed.rows[1].allocationConflict).toBe(true);
  });

  test("sorts CPA ascending with null values strictly at the end", () => {
    const rows = [
      { id: "n1", spend: 1000, leads: 0, cvr: 0, cpa: null },
      { id: "high", spend: 5000, leads: 1, cvr: 1, cpa: 5000 },
      { id: "low", spend: 2000, leads: 2, cvr: 5, cpa: 1000 },
      { id: "n2", spend: null, leads: 1, cvr: 2, cpa: null },
    ];
    const sorted = sortLandingRows(rows, "cpa");
    expect(sorted.map((r) => r.id)).toEqual(["low", "high", "n1", "n2"]);
  });

  test("classifies paid vs organic vs external lead form and reports coverage matrix", () => {
    expect(
      classifyAdPlatform({ utmSource: "instagram", utmMedium: "paid_social" })
    ).toMatchObject({ platform: "instagram", isPaid: true, attributionType: "paid_utm" });
    expect(
      classifyAdPlatform({ utmSource: "instagram", utmMedium: "profile" })
    ).toMatchObject({ platform: "instagram", isPaid: false, attributionType: "organic_direct" });
    expect(classifyAdPlatform({ isExternalLeadForm: true })).toMatchObject({
      isPaid: false,
      attributionType: "external_lead_form",
    });

    expect(resolveLandingTrackingCoverage("/lg-special").trackingStatus).toBe("full");
    expect(resolveLandingTrackingCoverage("/premium/").trackingStatus).toBe("not_installed");
    expect(resolveLandingTrackingCoverage("/custom-new").trackingStatus).toBe("not_installed");
  });

  test("resolves canonical landing paths and maps UA-based paid channels consistently", () => {
    const known = new Set(["/", "/lg-special", "/package60", "/special", "/special299"]);
    expect(resolveCanonicalLandingPath("/lg-special/", known)).toBe("/lg-special");
    expect(resolveCanonicalLandingPath("/lg-special/partner-a", known)).toBe("/lg-special");
    expect(resolveCanonicalLandingPath("/lg-special/utm_source?utm_source=instagram", known)).toBe("/lg-special");
    expect(resolveCanonicalLandingPath("/special299/p1", known)).toBe("/special299");
    expect(resolveCanonicalLandingPath("/admin/stats", known)).toBeUndefined();

    expect(
      mapTrafficChannelToAdPlatform({ channel: "kakao_ad", isPaidAd: true })
    ).toMatchObject({ platform: "other", isPaid: true });
    expect(
      mapTrafficChannelToAdPlatform({ channel: "instagram_ad", isPaidAd: true })
    ).toMatchObject({ platform: "instagram", isPaid: true });
    expect(
      mapTrafficChannelToAdPlatform({ channel: "daangn_ad", isPaidAd: true })
    ).toMatchObject({ platform: "daangn", isPaid: true });
    expect(
      mapTrafficChannelToAdPlatform({ channel: "direct_pc", isPaidAd: false })
    ).toMatchObject({ platform: "direct", isPaid: false });
  });
});
