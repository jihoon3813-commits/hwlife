import { describe, expect, it } from "vitest";
import {
  DEFAULT_SPECIAL_RATES_SEED,
  adjustToPreviousBusinessDay,
  calculateItemCommission,
  calculateSettlementTotals,
  classifyInquirySettlementProduct,
  computeSettlementSchedule,
  extractLgSubscriptionPricing,
} from "./settlementCore";

describe("settlementCore - 한국 영업일 보정 및 3개 상품 정산 일정", () => {
  it("스페셜299: 7월 배송완료 건은 익월 8/15(광복절·토) → 직전 영업일 8/14(금) 지급", () => {
    const sch = computeSettlementSchedule("special299", 2026, 7, 1);
    expect(sch.periodStart).toBe("2026-07-01");
    expect(sch.periodEnd).toBe("2026-07-31");
    expect(sch.originalPayDate).toBe("2026-08-15");
    expect(sch.scheduledPayDate).toBe("2026-08-14");
    expect(sch.holidayAdjustedNote).toContain("직전 영업일");
  });

  it("리빙144(신한카드): 월 2회 (1~15일 접수 → 당월 말일, 16~말일 접수 → 익월 15일)", () => {
    // 2026-05-31 is Sunday -> adjusted to 2026-05-29 (Friday)
    const r1 = computeSettlementSchedule("living144", 2026, 5, 1);
    expect(r1.periodStart).toBe("2026-05-01");
    expect(r1.periodEnd).toBe("2026-05-15");
    expect(r1.originalPayDate).toBe("2026-05-31");
    expect(r1.scheduledPayDate).toBe("2026-05-29");

    // 2026-06-15 is Monday -> no adjustment
    const r2 = computeSettlementSchedule("living144", 2026, 5, 2);
    expect(r2.periodStart).toBe("2026-05-16");
    expect(r2.periodEnd).toBe("2026-05-31");
    expect(r2.scheduledPayDate).toBe("2026-06-15");
    expect(r2.holidayAdjustedNote).toBeUndefined();
  });

  it("LG가전구독: 매월 1일~말일 설치완료 → 익월 20일 지급 (주말이면 직전 영업일)", () => {
    // 2026-09-20 is Sunday -> 2026-09-18 (Friday)
    const sch = computeSettlementSchedule("lg_subscribe", 2026, 8, 1);
    expect(sch.periodStart).toBe("2026-08-01");
    expect(sch.periodEnd).toBe("2026-08-31");
    expect(sch.originalPayDate).toBe("2026-09-20");
    expect(sch.scheduledPayDate).toBe("2026-09-18");
  });

  it("추석 연휴에 걸린 지급일은 연휴 직전 평일로 보정", () => {
    // 2026-09-25 추석 -> 24일 추석연휴 -> 23일 수요일
    const adj = adjustToPreviousBusinessDay("2026-09-25");
    expect(adj.wasAdjusted).toBe(true);
    expect(adj.adjustedDate).toBe("2026-09-23");
  });
});

describe("settlementCore - 상품별 수당 및 부가세 계산", () => {
  it("스페셜299 일반 가전은 구좌당 480,000원, 매트리스 특수상품은 2구좌 전용 1,960,000원", () => {
    const general = calculateItemCommission({
      productType: "special299",
      applianceText: "LG 오브제 냉장고 870L",
      productName: "스페셜299 더블",
      accountCount: 2,
      baseUnitAmount: 480000,
      specialRates: DEFAULT_SPECIAL_RATES_SEED,
    });
    expect(general.settlementAmount).toBe(960000);
    expect(general.accountCount).toBe(2);

    const mattress = calculateItemCommission({
      productType: "special299",
      applianceText: "시몬스 프리미엄 매트리스 K",
      productName: "스페셜299",
      accountCount: 1,
      baseUnitAmount: 480000,
      specialRates: DEFAULT_SPECIAL_RATES_SEED,
    });
    expect(mattress.settlementAmount).toBe(1960000);
    expect(mattress.accountCount).toBe(2);
  });

  it("리빙144(신한카드): 기본 1,950,000원 + 결합제품별 커스텀 단가 적용", () => {
    const customRules = [
      {
        ruleName: "바디프랜드 안마의자",
        matchKeyword: "바디프랜드",
        calcMode: "fixed_total" as const,
        amount: 2150000,
        isActive: true,
      },
    ];
    const base = calculateItemCommission({
      productType: "living144",
      applianceText: "삼성 비스포크 에어드레서",
      productName: "리빙144(신한카드)",
      accountCount: 1,
      baseUnitAmount: 1950000,
      specialRates: customRules,
    });
    expect(base.settlementAmount).toBe(1950000);

    const custom = calculateItemCommission({
      productType: "living144",
      applianceText: "바디프랜드 팔콘S",
      productName: "리빙144(신한카드)",
      accountCount: 1,
      baseUnitAmount: 1950000,
      specialRates: customRules,
    });
    expect(custom.settlementAmount).toBe(2150000);
  });

  it("LG가전구독: 원청 총 구독료 9%, 하위 파트너 총 구독료 5.5% 계산", () => {
    const pricing = extractLgSubscriptionPricing({
      subscriptionPeriod: "6년",
      lgOfficialSummary: { months: 72, hyowonMonthly: 45000, contractTotal: 3240000 },
    });
    expect(pricing.totalSubscriptionFee).toBe(3240000);

    const upstream = calculateItemCommission({
      productType: "lg_subscribe",
      applianceText: "LG 퓨리케어 정수기",
      productName: "LG가전구독",
      accountCount: 1,
      totalSubscriptionFee: pricing.totalSubscriptionFee,
      baseRatePercent: 9,
      specialRates: [],
    });
    expect(upstream.settlementAmount).toBe(291600);

    const partner = calculateItemCommission({
      productType: "lg_subscribe",
      applianceText: "LG 퓨리케어 정수기",
      productName: "LG가전구독",
      accountCount: 1,
      totalSubscriptionFee: pricing.totalSubscriptionFee,
      baseRatePercent: 5.5,
      specialRates: [],
    });
    expect(partner.settlementAmount).toBe(178200);
  });

  it("부가세 포함 공급가액/부가세 분해 및 원천징수 계산", () => {
    const res = calculateSettlementTotals([1100000], true, 3.3);
    expect(res.totalAmount).toBe(1100000);
    expect(res.totalSupplyAmount).toBe(1000000);
    expect(res.totalVatAmount).toBe(100000);
    expect(res.withholdingTaxAmount).toBe(36300);
    expect(res.netPayableAmount).toBe(1063700);
  });

  it("문의 데이터 상품군 분류 정확도", () => {
    expect(classifyInquirySettlementProduct({ productName: "스페셜299 더블" })).toBe("special299");
    expect(classifyInquirySettlementProduct({ productName: "리빙144 신한카드" })).toBe("living144");
    expect(classifyInquirySettlementProduct({ source: "lg_care", productName: "LG가전구독" })).toBe(
      "lg_subscribe"
    );
  });
});
