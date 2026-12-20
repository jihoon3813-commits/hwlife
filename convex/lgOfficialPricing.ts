/**
 * 효원상조 회원전용 LG 가전구독(공홈) 공통 가격 산출 모듈 (Single Source of Truth)
 *
 * - 서버(Convex)와 클라이언트(React)에서 동일한 순수 함수를 사용합니다.
 * - 정상 월 구독료 기준 10% 할인 후 100원 미만 절사 (1회만 적용).
 * - 대표 카드 혜택가, 개인 계산기 예상가, 실제 계약 월액(효원가)을 엄격히 분리합니다.
 */

export type OfficialContractMonths = 60 | 72;

export interface OfficialCardTier {
  minSpend: number; // 전월 실적 하한 (원, 이상)
  baseDiscount: number; // 기본 청구할인 (원)
  promoDiscount: number; // 프로모션 추가 할인 (원)
  totalDiscount: number; // 합계 월 최대 할인 (원) - base + promo와 분리 검증
  startMonth?: number; // 적용 시작 회차 (기본 1)
  endMonth?: number; // 적용 종료 회차 (기본 카드 유효개월)
  afterStartMonth?: number; // 구간 전환 시작 회차 (예: KB국민 37)
  afterEndMonth?: number; // 구간 전환 종료 회차 (예: KB국민 72)
  afterDiscount?: number; // 전환 이후 월 할인 (예: KB국민 10000)
  note?: string;
}

export interface OfficialDiscountPeriod {
  startMonth: number;
  endMonth: number;
  amount: number;
  label?: string;
}

export interface OfficialInstallmentRow {
  month: number;
  fee: number;
  discount: number;
  net: number;
}

export interface OfficialGroupedPeriod {
  startMonth: number;
  endMonth: number;
  months: number;
  fee: number;
  discount: number;
  net: number;
  subtotal: number;
  label?: string;
}

export interface OfficialQuoteResult {
  normalMonthly: number;
  hyowonFee: number;
  hyowonDiscount: number;
  months: OfficialContractMonths;
  contractTotal: number;
  netTotal: number;
  totalCardDiscount: number;
  firstMonthDiscount: number;
  firstMonthNet: number;
  installments: OfficialInstallmentRow[];
  groupedPeriods: OfficialGroupedPeriod[];
}

export interface OfficialRepCardInput {
  cardKey: string;
  minSpend: number;
  amount: number;
}

export type OfficialCompareMode = "pending" | "purchase" | "subscription";

export interface OfficialCompareResult {
  mode: OfficialCompareMode;
  first: number;
  second: number | null;
  savings: number | null; // mode === 'purchase' 일 때만 양수 (P - M)
  purchaseDiff: number | null; // 유효한 구매가 P가 있을 때 M - P (음수: 구독 저렴, 양수: 구독 비쌈, 0: 동액)
  ratio: number; // 금색 막대 비율 (0 ~ 1)
}

/**
 * 일반회원가(G) -> 효원 할인가(H)
 * 공식: Math.floor(G * 9 / 1000) * 100
 */
export function calcHyowonFee(normalMonthly: number): number {
  if (
    !Number.isSafeInteger(normalMonthly) ||
    normalMonthly <= 0 ||
    !Number.isSafeInteger(normalMonthly * 9)
  ) {
    throw new RangeError("정상 월 구독료 확인 필요 (양의 정수만 허용)");
  }
  return Math.floor((normalMonthly * 9) / 1000) * 100;
}

/**
 * 안전한 효원가 계산 (UI 표시용 — 유효하지 않으면 null 반환)
 */
export function safeCalcHyowonFee(normalMonthly?: number | null): number | null {
  if (typeof normalMonthly !== "number" || !Number.isSafeInteger(normalMonthly) || normalMonthly <= 0) {
    return null;
  }
  try {
    return calcHyowonFee(normalMonthly);
  } catch {
    return null;
  }
}

/**
 * 전월 실적 구간 매칭 (하한 이상, 다음 하한 미만, 누적 금지)
 */
export function calcCardTierDiscount(
  tiers: Array<{ minSpend: number; amount: number }>,
  spend: number
): { minSpend: number; amount: number; matched: boolean } {
  if (!Number.isSafeInteger(spend) || spend < 0) {
    throw new RangeError("전월 실적 확인 필요");
  }
  const seen = new Set<number>();
  let best = -1;
  let amount = 0;
  for (const tier of tiers) {
    if (
      !Number.isSafeInteger(tier.minSpend) ||
      tier.minSpend < 0 ||
      !Number.isSafeInteger(tier.amount) ||
      tier.amount < 0 ||
      seen.has(tier.minSpend)
    ) {
      throw new RangeError("실적 구간 오류");
    }
    seen.add(tier.minSpend);
    if (tier.minSpend <= spend && tier.minSpend > best) {
      best = tier.minSpend;
      amount = tier.amount;
    }
  }
  return {
    minSpend: best >= 0 ? best : 0,
    amount,
    matched: best >= 0 && amount > 0,
  };
}

/**
 * 카드 구간 정보 + 카드 유효기간(년) -> 계약 회차별 DiscountPeriod 배열 생성
 * - 만료/미확정 정책은 호출부에서 제외해야 합니다.
 * - 카드 유효기간 이후 회차는 임의로 연장하지 않습니다.
 */
export function tierToDiscountPeriods(
  tier: OfficialCardTier | null | undefined,
  cardValidityYears: number,
  contractMonths: OfficialContractMonths,
  options?: { includePromo?: boolean }
): OfficialDiscountPeriod[] {
  if (!tier) return [];
  const includePromo = options?.includePromo !== false;
  const maxCardMonth = Math.max(0, Math.floor(cardValidityYears * 12));
  if (maxCardMonth === 0) return [];

  const firstAmount = includePromo
    ? tier.totalDiscount
    : Math.max(0, tier.baseDiscount);

  const periods: OfficialDiscountPeriod[] = [];
  const s1 = Math.max(1, tier.startMonth ?? 1);
  const e1 = Math.min(contractMonths, maxCardMonth, tier.endMonth ?? maxCardMonth);

  if (firstAmount > 0 && s1 <= e1) {
    periods.push({
      startMonth: s1,
      endMonth: e1,
      amount: firstAmount,
      label: includePromo && tier.promoDiscount > 0 ? "기본+행사 할인" : "기본 할인",
    });
  }

  if (
    tier.afterStartMonth &&
    tier.afterDiscount &&
    tier.afterDiscount > 0
  ) {
    const s2 = Math.max(e1 + 1, tier.afterStartMonth);
    const e2 = Math.min(contractMonths, maxCardMonth, tier.afterEndMonth ?? maxCardMonth);
    if (s2 <= e2) {
      periods.push({
        startMonth: s2,
        endMonth: e2,
        amount: tier.afterDiscount,
        label: "기본 할인 전환",
      });
    }
  }

  return periods;
}

/**
 * 제품 대표 카드 검증
 * - 공홈 PDP의 대표 카드 키·실적 구간·월 할인액이 현재 유효 정책과 정확히 일치하고
 *   효원 채널 적용 자격(eligible)이 확인된 경우에만 금액 반환.
 */
export function resolveRepresentativeCardDiscount(
  pdp: OfficialRepCardInput | null | undefined,
  currentPolicy: OfficialRepCardInput | null | undefined,
  eligible: boolean
): number | null {
  if (
    !eligible ||
    !pdp?.cardKey ||
    !currentPolicy?.cardKey ||
    !Number.isSafeInteger(currentPolicy.minSpend) ||
    !Number.isSafeInteger(currentPolicy.amount) ||
    currentPolicy.amount <= 0
  ) {
    return null;
  }
  return pdp.cardKey === currentPolicy.cardKey &&
    pdp.minSpend === currentPolicy.minSpend &&
    pdp.amount === currentPolicy.amount
    ? currentPolicy.amount
    : null;
}

/**
 * 약정기간(60/72개월) 기준 회차별 견적 산출
 * - 4년(48개월) 등 제외 기간 차단
 * - 할인 중복 회차 차단
 * - 회차별 부담액 하한 0원 (현금 잔여 표시 금지)
 */
export function buildOfficialQuote(
  normalMonthly: number,
  months: number,
  periods: OfficialDiscountPeriod[] = []
): OfficialQuoteResult {
  if (months !== 60 && months !== 72) {
    throw new RangeError("약정기간은 60개월(5년) 또는 72개월(6년)만 지원합니다.");
  }

  const fee = calcHyowonFee(normalMonthly);
  const used = new Set<number>();
  const installments: OfficialInstallmentRow[] = Array.from(
    { length: months },
    (_, i) => ({
      month: i + 1,
      fee,
      discount: 0,
      net: fee,
    })
  );

  for (const period of periods) {
    if (
      !Number.isSafeInteger(period.startMonth) ||
      !Number.isSafeInteger(period.endMonth) ||
      !Number.isSafeInteger(period.amount) ||
      period.startMonth < 1 ||
      period.endMonth < period.startMonth ||
      period.amount < 0
    ) {
      throw new RangeError("회차 금액 오류");
    }
    const last = Math.min(months, period.endMonth);
    for (let n = period.startMonth; n <= last; n++) {
      if (used.has(n)) {
        throw new RangeError(`할인 회차 중복: ${n}회차`);
      }
      used.add(n);
      const discount = Math.min(fee, period.amount);
      installments[n - 1] = {
        month: n,
        fee,
        discount,
        net: fee - discount,
      };
    }
  }

  const groupedPeriods: OfficialGroupedPeriod[] = [];
  for (const row of installments) {
    const prev = groupedPeriods[groupedPeriods.length - 1];
    if (prev && prev.discount === row.discount && prev.net === row.net) {
      prev.endMonth = row.month;
      prev.months += 1;
      prev.subtotal += row.net;
    } else {
      groupedPeriods.push({
        startMonth: row.month,
        endMonth: row.month,
        months: 1,
        fee: row.fee,
        discount: row.discount,
        net: row.net,
        subtotal: row.net,
      });
    }
  }

  const contractTotal = fee * months;
  const netTotal = installments.reduce((sum, r) => sum + r.net, 0);

  return {
    normalMonthly,
    hyowonFee: fee,
    hyowonDiscount: normalMonthly - fee,
    months,
    contractTotal,
    netTotal,
    totalCardDiscount: contractTotal - netTotal,
    firstMonthDiscount: installments[0]?.discount ?? 0,
    firstMonthNet: installments[0]?.net ?? fee,
    installments,
    groupedPeriods,
  };
}

/**
 * 총금액 비교의 두 가지 화면(또는 pending) 판정
 * - M 확인 불가(null/undefined) -> mode: 'pending'
 * - P 유효(양의 정수) && M < P -> mode: 'purchase', savings = P - M
 * - P 없음 / 무효 / M >= P -> mode: 'subscription', savings = null
 */
export function compareOfficialTotals(
  purchaseMaxBenefit: number | null | undefined,
  contractTotal: number,
  maxBenefitTotal: number | null | undefined
): OfficialCompareResult {
  if (!Number.isSafeInteger(contractTotal) || contractTotal <= 0) {
    throw new RangeError("계약 총액 확인 필요");
  }
  const hasValidPurchase =
    typeof purchaseMaxBenefit === "number" &&
    Number.isSafeInteger(purchaseMaxBenefit) &&
    purchaseMaxBenefit > 0;

  if (maxBenefitTotal == null) {
    return {
      mode: "pending",
      first: contractTotal,
      second: null,
      savings: null,
      purchaseDiff: null,
      ratio: 1,
    };
  }

  if (
    !Number.isSafeInteger(maxBenefitTotal) ||
    maxBenefitTotal < 0 ||
    maxBenefitTotal > contractTotal
  ) {
    throw new RangeError("대표 혜택 총액 확인 필요");
  }

  const purchaseDiff = hasValidPurchase ? maxBenefitTotal - purchaseMaxBenefit! : null;
  const isPurchaseMode = hasValidPurchase && maxBenefitTotal < purchaseMaxBenefit!;
  const first = isPurchaseMode ? purchaseMaxBenefit! : contractTotal;

  return {
    mode: isPurchaseMode ? "purchase" : "subscription",
    first,
    second: maxBenefitTotal,
    savings: isPurchaseMode ? purchaseMaxBenefit! - maxBenefitTotal : null,
    purchaseDiff,
    ratio: first > 0 ? Math.min(1, Math.max(0, maxBenefitTotal / first)) : 0,
  };
}

/**
 * 금액 포맷 헬퍼 (원 단위 정수 -> 콤마 문자열)
 */
export function formatKrw(value?: number | null): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "-";
  return `${Math.round(value).toLocaleString("ko-KR")}원`;
}

/**
 * 라벨 필터링 규칙 (01_catalog.md): 제외할 공홈 전용/프로모션 문구 판정
 */
export const EXCLUDED_PROMO_PATTERNS: RegExp[] = [
  /다품목/i,
  /닷컴\s*ONLY/i,
  /기존\s*결합/i,
  /신규\s*결합/i,
  /반값/,
  /캐시백/,
  /포인트/,
  /사은품/,
  /선납/,
  /최대\s*혜택\s*가/,
  /타\s*상조/,
];

export function hasExcludedPromoLabel(text?: string | null): boolean {
  if (!text) return false;
  return EXCLUDED_PROMO_PATTERNS.some((re) => re.test(text));
}

export function isDotcomOnlyModel(labelOrText?: string | null): boolean {
  if (!labelOrText) return false;
  return /닷컴\s*ONLY|닷컴전용|LGE\.COM\s*전용/i.test(labelOrText);
}

/**
 * 카드 실적 조건에서 취소선(strikethrough) 처리된 항목을 제외로 분류
 */
export function parseSpendConditions(rawText: string): {
  included: string[];
  excluded: string[];
} {
  const included: string[] = [];
  const excluded: string[] = [];
  const tokens = rawText
    .split(/[,\n/·]/)
    .map((t) => t.trim())
    .filter(Boolean);

  for (const token of tokens) {
    if (token.startsWith("~~") || token.includes("[취소선]") || token.includes("(제외)")) {
      excluded.push(token.replace(/~~|\[취소선\]|\(제외\)/g, "").trim());
    } else {
      included.push(token);
    }
  }
  return { included, excluded };
}
