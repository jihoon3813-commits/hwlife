import test from "node:test";
import assert from "node:assert/strict";
import {
  calcHyowonFee,
  calcCardTierDiscount,
  resolveRepresentativeCardDiscount,
  buildOfficialQuote,
  compareOfficialTotals,
  tierToDiscountPeriods,
  hasExcludedPromoLabel,
  parseSpendConditions,
} from "../convex/lgOfficialPricing";

test("P01: 정상가 -> 효원가 10% 할인 및 100원 미만 절사", () => {
  assert.equal(calcHyowonFee(46900), 42200);
  assert.equal(calcHyowonFee(90200), 81100);
  assert.equal(calcHyowonFee(58500), 52600);
  assert.equal(calcHyowonFee(53900), 48500);
  assert.equal(calcHyowonFee(56900), 51200);
  assert.equal(calcHyowonFee(49900), 44900);
  assert.equal(calcHyowonFee(36900), 33200);
  assert.equal(calcHyowonFee(39900), 35900);
});

test("0/음수/소수/NaN 및 4년(48개월) 차단", () => {
  for (const invalid of [0, -100, 46900.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => calcHyowonFee(invalid), RangeError);
  }
  assert.throws(() => buildOfficialQuote(46900, 48), RangeError);
});

test("P02: DUE6BGE / DUE6GLE / WD522MC 조합 회귀 검증", () => {
  const cases: Array<[number, 60 | 72, number, number]> = [
    [53900, 60, 48500, 28500],
    [56900, 60, 51200, 31200],
    [46900, 72, 42200, 22200],
    [49900, 72, 44900, 24900],
    [36900, 60, 33200, 13200],
    [39900, 60, 35900, 15900],
  ];
  for (const [normal, months, expectedFee, expectedNet] of cases) {
    const q = buildOfficialQuote(normal, months, [{ startMonth: 1, endMonth: months, amount: 20000 }]);
    assert.equal(q.hyowonFee, expectedFee);
    assert.equal(q.firstMonthNet, expectedNet);
    assert.equal(q.contractTotal, expectedFee * months);
  }
});

test("P03: 대표 카드 검증 (불일치/미자격 시 null 반환)", () => {
  const pdp = { cardKey: "lotte-enloca", minSpend: 400000, amount: 20000 };
  const ok = { cardKey: "lotte-enloca", minSpend: 400000, amount: 20000 };
  assert.equal(resolveRepresentativeCardDiscount(pdp, ok, true), 20000);
  assert.equal(resolveRepresentativeCardDiscount(pdp, ok, false), null);
  assert.equal(resolveRepresentativeCardDiscount(pdp, { ...ok, amount: 18000 }, true), null);
  assert.equal(resolveRepresentativeCardDiscount(pdp, { ...ok, cardKey: "woori-platinum" }, true), null);
});

test("P04: 실적 구간 경계/미달/누적 금지 및 0원 하한", () => {
  const tiers = [
    { minSpend: 400000, amount: 20000 },
    { minSpend: 800000, amount: 23000 },
    { minSpend: 1600000, amount: 26000 },
  ];
  assert.equal(calcCardTierDiscount(tiers, 399999).amount, 0);
  assert.equal(calcCardTierDiscount(tiers, 400000).amount, 20000);
  assert.equal(calcCardTierDiscount(tiers, 799999).amount, 20000);
  assert.equal(calcCardTierDiscount(tiers, 800000).amount, 23000);
  assert.equal(calcCardTierDiscount(tiers, 1600000).amount, 26000);

  const clamped = buildOfficialQuote(15000, 60, [{ startMonth: 1, endMonth: 60, amount: 42000 }]);
  assert.equal(clamped.firstMonthDiscount, clamped.hyowonFee);
  assert.equal(clamped.firstMonthNet, 0);
  assert.equal(clamped.netTotal, 0);
});

test("P05: KB국민 37회차 전환 및 하나카드 60회 종료(임의 연장 금지)", () => {
  const kbPeriods = tierToDiscountPeriods(
    {
      minSpend: 300000,
      baseDiscount: 10000,
      promoDiscount: 5000,
      totalDiscount: 15000,
      startMonth: 1,
      endMonth: 36,
      afterStartMonth: 37,
      afterEndMonth: 72,
      afterDiscount: 10000,
    },
    7,
    72
  );
  const kbQuote = buildOfficialQuote(46900, 72, kbPeriods);
  assert.equal(kbQuote.groupedPeriods.length, 2);
  assert.equal(kbQuote.groupedPeriods[0].discount, 15000);
  assert.equal(kbQuote.groupedPeriods[0].months, 36);
  assert.equal(kbQuote.groupedPeriods[1].discount, 10000);
  assert.equal(kbQuote.groupedPeriods[1].months, 36);
  assert.equal(kbQuote.netTotal, 42200 * 72 - (15000 * 36 + 10000 * 36));

  const hanaPeriods = tierToDiscountPeriods(
    { minSpend: 300000, baseDiscount: 13000, promoDiscount: 0, totalDiscount: 13000 },
    5,
    72
  );
  const hanaQuote = buildOfficialQuote(46900, 72, hanaPeriods);
  assert.equal(hanaQuote.groupedPeriods.length, 2);
  assert.equal(hanaQuote.groupedPeriods[0].months, 60);
  assert.equal(hanaQuote.groupedPeriods[1].discount, 0);
  assert.equal(hanaQuote.groupedPeriods[1].months, 12);
});

test("P06 / P09 / P10: 총금액 비교 두 가지 화면 및 pending 구분", () => {
  // DUE6GLE: P=1,897,200, B=3,038,400, M=1,598,400 -> 구매 대비 298,800원 낮음
  const due = compareOfficialTotals(1897200, 3038400, 1598400);
  assert.equal(due.mode, "purchase");
  assert.equal(due.savings, 298800);

  // DUE6GLE 60회만 적용 시 M=1,838,400 -> P=1,897,200 대비 58,800원 낮음
  const due60 = buildOfficialQuote(46900, 72, [{ startMonth: 1, endMonth: 60, amount: 20000 }]);
  assert.equal(due60.netTotal, 1838400);

  // WA2525YMP6R: 구매가 없음 -> 두 구독 총액 비교
  const wash = compareOfficialTotals(null, 6732000, 5292000);
  assert.equal(wash.mode, "subscription");
  assert.equal(wash.savings, null);

  // FC2521TX6CX: P=4,880,100 < M=5,752,800 -> 두 구독 총액 비교, 구매가가 872,700원 낮음
  const combo = compareOfficialTotals(4880100, 7192800, 5752800);
  assert.equal(combo.mode, "subscription");
  assert.equal(combo.savings, null);
  assert.equal(combo.purchaseDiff, 872700);

  // 동액 -> 두 구독 총액 비교, 절감 문구 없음
  const eq = compareOfficialTotals(1598400, 3038400, 1598400);
  assert.equal(eq.mode, "subscription");
  assert.equal(eq.savings, null);

  // 대표 카드 미확정 -> pending
  const pending = compareOfficialTotals(1897200, 3038400, null);
  assert.equal(pending.mode, "pending");
  assert.equal(pending.second, null);

  // 워시콤보 우리카드 30만원 구간 분리 검증 (P09)
  assert.equal(calcHyowonFee(111000), 99900);
  assert.equal(calcHyowonFee(111000) - 16000, 83900);
  assert.equal(calcHyowonFee(111000) - 20000, 79900);
});

test("S04 / P08: 제외 프로모션 문구 필터 및 취소선 실적 조건 분리", () => {
  assert.equal(hasExcludedPromoLabel("닷컴 ONLY"), true);
  assert.equal(hasExcludedPromoLabel("다품목할인"), true);
  assert.equal(hasExcludedPromoLabel("기존결합 추가할인"), true);
  assert.equal(hasExcludedPromoLabel("2026년형"), false);
  assert.equal(hasExcludedPromoLabel("인기"), false);

  const cond = parseSpendConditions("일반 가맹점 결제, ~~아파트 관리비~~, ~~LG 구독료~~, 무이자할부[취소선]");
  assert.deepEqual(cond.included, ["일반 가맹점 결제"]);
  assert.deepEqual(cond.excluded, ["아파트 관리비", "LG 구독료", "무이자할부"]);
});
