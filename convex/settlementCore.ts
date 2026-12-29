export type SettlementProductType = "special299" | "living144" | "lg_subscribe";
export type SettlementScope = "upstream" | "partner";
export type SettlementDocumentType = "request" | "statement";
export type SettlementStatus =
  | "draft"
  | "requested"
  | "sent"
  | "partial"
  | "completed"
  | "hold";
export type SettlementItemStatus = "pending" | "completed" | "hold" | "excluded";
export type SettlementCalcMode = "fixed_total" | "per_account" | "percent";

export interface DefaultProductRuleSeed {
  productType: SettlementProductType;
  displayName: string;
  payerCompany: string;
  payeeCompany: string;
  criteriaType: "delivery_date" | "new_reg_date" | "install_date";
  criteriaLabel: string;
  cycleType: "monthly_15" | "bimonthly_end_15" | "monthly_20";
  cycleDescription: string;
  vatIncluded: boolean;
  baseUnitAmount?: number;
  baseRatePercent?: number;
  note: string;
}

export const DEFAULT_PRODUCT_RULES: DefaultProductRuleSeed[] = [
  {
    productType: "special299",
    displayName: "스페셜299",
    payerCompany: "(주)티유디지털",
    payeeCompany: "(주)라이프앤조이",
    criteriaType: "delivery_date",
    criteriaLabel: "제품 배송완료일 기준",
    cycleType: "monthly_15",
    cycleDescription: "매월 1일~말일 배송완료 (익월 15일 지급 · 공휴일은 직전 영업일)",
    vatIncluded: true,
    baseUnitAmount: 480000,
    note: "LG/삼성 등 일반 가전제품 구좌당 480,000원(부가세 포함). 매트리스 등 특수 상품은 별도 수당 규칙 적용.",
  },
  {
    productType: "living144",
    displayName: "리빙144(신한카드)",
    payerCompany: "(주)티유디지털",
    payeeCompany: "(주)베스트원서브",
    criteriaType: "new_reg_date",
    criteriaLabel: "신규접수일 기준",
    cycleType: "bimonthly_end_15",
    cycleDescription:
      "매월 2회 (1~15일 접수: 당월 말일 지급 / 16~말일 접수: 익월 15일 지급 · 공휴일은 직전 영업일)",
    vatIncluded: true,
    baseUnitAmount: 1950000,
    note: "결합제품별 개별 단가 설정 가능(부가세 포함 기준). 기본 등록 제품 기준 1,950,000원.",
  },
  {
    productType: "lg_subscribe",
    displayName: "LG가전구독",
    payerCompany: "(주)LG전자",
    payeeCompany: "(주)라이프앤조이",
    criteriaType: "install_date",
    criteriaLabel: "설치완료일 기준",
    cycleType: "monthly_20",
    cycleDescription: "매월 1일~말일 설치완료 (익월 20일 지급 · 공휴일은 직전 영업일)",
    vatIncluded: true,
    baseRatePercent: 9,
    note: "총 구독료의 약 9% 기준(비율 수정 가능). 하위 파트너는 총 구독료 대비 별도 % 설정.",
  },
];

export const DEFAULT_SPECIAL_RATES_SEED = [
  {
    scope: "upstream" as const,
    productType: "special299" as const,
    ruleName: "매트리스 (2구좌 전용)",
    matchKeyword: "매트리스",
    fixedAccountCount: 2,
    calcMode: "fixed_total" as const,
    amount: 1960000,
    vatIncluded: true,
    isActive: true,
    note: "매트리스 특수 상품 2구좌 전용 수당 (부가세 포함)",
  },
];

// 대한민국 법정 공휴일 및 대체공휴일 (2025 ~ 2028)
const KOREAN_PUBLIC_HOLIDAYS: Record<string, string> = {
  // 2025
  "2025-01-01": "신정",
  "2025-01-27": "임시공휴일",
  "2025-01-28": "설날 연휴",
  "2025-01-29": "설날",
  "2025-01-30": "설날 연휴",
  "2025-03-01": "삼일절",
  "2025-03-03": "삼일절 대체공휴일",
  "2025-05-05": "어린이날·부처님오신날",
  "2025-05-06": "대체공휴일",
  "2025-06-06": "현충일",
  "2025-08-15": "광복절",
  "2025-10-03": "개천절",
  "2025-10-05": "추석 연휴",
  "2025-10-06": "추석",
  "2025-10-07": "추석 연휴",
  "2025-10-08": "추석 대체공휴일",
  "2025-10-09": "한글날",
  "2025-12-25": "성탄절",

  // 2026
  "2026-01-01": "신정",
  "2026-02-16": "설날 연휴",
  "2026-02-17": "설날",
  "2026-02-18": "설날 연휴",
  "2026-03-01": "삼일절",
  "2026-03-02": "삼일절 대체공휴일",
  "2026-05-05": "어린이날",
  "2026-05-24": "부처님오신날",
  "2026-05-25": "부처님오신날 대체공휴일",
  "2026-06-03": "전국동시지방선거",
  "2026-06-06": "현충일",
  "2026-08-15": "광복절",
  "2026-08-17": "광복절 대체공휴일",
  "2026-09-24": "추석 연휴",
  "2026-09-25": "추석",
  "2026-09-26": "추석 연휴",
  "2026-10-03": "개천절",
  "2026-10-05": "개천절 대체공휴일",
  "2026-10-09": "한글날",
  "2026-12-25": "성탄절",

  // 2027
  "2027-01-01": "신정",
  "2027-02-06": "설날 연휴",
  "2027-02-07": "설날",
  "2027-02-08": "설날 연휴",
  "2027-02-09": "설날 대체공휴일",
  "2027-03-01": "삼일절",
  "2027-05-05": "어린이날",
  "2027-05-13": "부처님오신날",
  "2027-06-06": "현충일",
  "2027-08-15": "광복절",
  "2027-08-16": "광복절 대체공휴일",
  "2027-09-14": "추석 연휴",
  "2027-09-15": "추석",
  "2027-09-16": "추석 연휴",
  "2027-10-03": "개천절",
  "2027-10-04": "개천절 대체공휴일",
  "2027-10-09": "한글날",
  "2027-10-11": "한글날 대체공휴일",
  "2027-12-25": "성탄절",
  "2027-12-27": "성탄절 대체공휴일",

  // 2028
  "2028-01-01": "신정",
  "2028-01-26": "설날 연휴",
  "2028-01-27": "설날",
  "2028-01-28": "설날 연휴",
  "2028-03-01": "삼일절",
  "2028-05-02": "부처님오신날",
  "2028-05-05": "어린이날",
  "2028-06-06": "현충일",
  "2028-08-15": "광복절",
  "2028-10-02": "추석 연휴",
  "2028-10-03": "추석·개천절",
  "2028-10-04": "추석 연휴",
  "2028-10-05": "추석 대체공휴일",
  "2028-10-09": "한글날",
  "2028-12-25": "성탄절",
};

const FIXED_HOLIDAY_MMDD: Record<string, string> = {
  "01-01": "신정",
  "03-01": "삼일절",
  "05-05": "어린이날",
  "06-06": "현충일",
  "08-15": "광복절",
  "10-03": "개천절",
  "10-09": "한글날",
  "12-25": "성탄절",
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getHolidayReason(ymd: string): string | null {
  if (KOREAN_PUBLIC_HOLIDAYS[ymd]) {
    return KOREAN_PUBLIC_HOLIDAYS[ymd];
  }
  const mmdd = ymd.slice(5);
  if (FIXED_HOLIDAY_MMDD[mmdd]) {
    return FIXED_HOLIDAY_MMDD[mmdd];
  }
  const [y, m, d] = ymd.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (dow === 0) return "일요일";
  if (dow === 6) return "토요일";
  return null;
}

/**
 * 공휴일 또는 주말인 경우 직전 영업일로 자동 보정합니다.
 */
export function adjustToPreviousBusinessDay(ymd: string): {
  adjustedDate: string;
  originalDate: string;
  wasAdjusted: boolean;
  reasonNote?: string;
} {
  const originalReason = getHolidayReason(ymd);
  if (!originalReason) {
    return {
      adjustedDate: ymd,
      originalDate: ymd,
      wasAdjusted: false,
    };
  }

  let [y, m, d] = ymd.split("-").map(Number);
  let cursor = new Date(Date.UTC(y, m - 1, d));
  for (let guard = 0; guard < 15; guard++) {
    cursor = new Date(cursor.getTime() - 86400000);
    const candidate = formatYmd(
      cursor.getUTCFullYear(),
      cursor.getUTCMonth() + 1,
      cursor.getUTCDate()
    );
    if (!getHolidayReason(candidate)) {
      return {
        adjustedDate: candidate,
        originalDate: ymd,
        wasAdjusted: true,
        reasonNote: `기준일 ${ymd}(${originalReason}) → 직전 영업일 ${candidate} 지급`,
      };
    }
  }

  return {
    adjustedDate: ymd,
    originalDate: ymd,
    wasAdjusted: false,
  };
}

export interface SettlementScheduleResult {
  periodStart: string;
  periodEnd: string;
  scheduledPayDate: string;
  originalPayDate: string;
  holidayAdjustedNote?: string;
  criteriaSummary: string;
  roundLabel: string;
}

/**
 * 상품별 정산 기간 및 지급 예정일(공휴일 직전 영업일 보정 포함) 계산
 */
export function computeSettlementSchedule(
  productType: SettlementProductType,
  year: number,
  month: number,
  round: 1 | 2 = 1
): SettlementScheduleResult {
  const lastDay = getDaysInMonth(year, month);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;

  if (productType === "special299") {
    const periodStart = formatYmd(year, month, 1);
    const periodEnd = formatYmd(year, month, lastDay);
    const rawPayDate = formatYmd(nextYear, nextMonth, 15);
    const adj = adjustToPreviousBusinessDay(rawPayDate);
    return {
      periodStart,
      periodEnd,
      scheduledPayDate: adj.adjustedDate,
      originalPayDate: adj.originalDate,
      holidayAdjustedNote: adj.reasonNote,
      criteriaSummary: `제품 배송완료일 기준 (${periodStart} ~ ${periodEnd}) / 익월 15일 지급`,
      roundLabel: "월 1회",
    };
  }

  if (productType === "living144") {
    if (round === 1) {
      const periodStart = formatYmd(year, month, 1);
      const periodEnd = formatYmd(year, month, 15);
      const rawPayDate = formatYmd(year, month, lastDay);
      const adj = adjustToPreviousBusinessDay(rawPayDate);
      return {
        periodStart,
        periodEnd,
        scheduledPayDate: adj.adjustedDate,
        originalPayDate: adj.originalDate,
        holidayAdjustedNote: adj.reasonNote,
        criteriaSummary: `신규접수일 기준 1회차 (${periodStart} ~ ${periodEnd}) / 당월 말일 지급`,
        roundLabel: "1회차 (1~15일)",
      };
    } else {
      const periodStart = formatYmd(year, month, 16);
      const periodEnd = formatYmd(year, month, lastDay);
      const rawPayDate = formatYmd(nextYear, nextMonth, 15);
      const adj = adjustToPreviousBusinessDay(rawPayDate);
      return {
        periodStart,
        periodEnd,
        scheduledPayDate: adj.adjustedDate,
        originalPayDate: adj.originalDate,
        holidayAdjustedNote: adj.reasonNote,
        criteriaSummary: `신규접수일 기준 2회차 (${periodStart} ~ ${periodEnd}) / 익월 15일 지급`,
        roundLabel: "2회차 (16~말일)",
      };
    }
  }

  // lg_subscribe
  const periodStart = formatYmd(year, month, 1);
  const periodEnd = formatYmd(year, month, lastDay);
  const rawPayDate = formatYmd(nextYear, nextMonth, 20);
  const adj = adjustToPreviousBusinessDay(rawPayDate);
  return {
    periodStart,
    periodEnd,
    scheduledPayDate: adj.adjustedDate,
    originalPayDate: adj.originalDate,
    holidayAdjustedNote: adj.reasonNote,
    criteriaSummary: `설치완료일 기준 (${periodStart} ~ ${periodEnd}) / 익월 20일 지급`,
    roundLabel: "월 1회",
  };
}

/**
 * 부가세 포함 / 별도 및 원천징수 금액 분해 계산
 */
export function calculateSettlementTotals(
  activeAmounts: number[],
  vatIncluded: boolean,
  withholdingTaxRate = 0
): {
  totalSupplyAmount: number;
  totalVatAmount: number;
  totalAmount: number;
  withholdingTaxAmount: number;
  netPayableAmount: number;
} {
  const rawSum = activeAmounts.reduce((acc, v) => acc + (Number.isFinite(v) ? Math.round(v) : 0), 0);

  let totalSupplyAmount: number;
  let totalVatAmount: number;
  let totalAmount: number;

  if (vatIncluded) {
    totalAmount = rawSum;
    totalSupplyAmount = Math.round(rawSum / 1.1);
    totalVatAmount = totalAmount - totalSupplyAmount;
  } else {
    totalSupplyAmount = rawSum;
    totalVatAmount = Math.round(rawSum * 0.1);
    totalAmount = totalSupplyAmount + totalVatAmount;
  }

  const safeRate = Math.max(0, Number(withholdingTaxRate) || 0);
  const withholdingTaxAmount = safeRate > 0 ? Math.round((totalAmount * safeRate) / 100) : 0;
  const netPayableAmount = totalAmount - withholdingTaxAmount;

  return {
    totalSupplyAmount,
    totalVatAmount,
    totalAmount,
    withholdingTaxAmount,
    netPayableAmount,
  };
}

export function parseAccountCount(raw?: string | number | null): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw);
  }
  const text = String(raw || "");
  const m = text.match(/(\d+)\s*구좌/);
  if (m) return Math.max(1, Number(m[1]));
  const numOnly = text.trim().match(/^(\d+)$/);
  if (numOnly) return Math.max(1, Number(numOnly[1]));
  if (text.includes("더블") || text.includes("2구좌")) return 2;
  if (text.includes("트리플") || text.includes("3구좌")) return 3;
  if (text.includes("쿼드") || text.includes("4구좌")) return 4;
  return 1;
}

export function parseSubscriptionMonths(raw?: string | number | null): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return raw <= 10 ? raw * 12 : Math.round(raw);
  }
  const text = String(raw || "").trim();
  const yearMatch = text.match(/(\d+)\s*년/);
  if (yearMatch) return Number(yearMatch[1]) * 12;
  const monthMatch = text.match(/(\d+)\s*(개월|회|월)/);
  if (monthMatch) return Number(monthMatch[1]);
  const numMatch = text.match(/^(\d+)$/);
  if (numMatch) {
    const val = Number(numMatch[1]);
    return val <= 10 ? val * 12 : val;
  }
  return 72; // LG 가전구독 기본 6년(72개월)
}

export function normalizeDateYmd(raw?: string | number | null): string | null {
  if (!raw) return null;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const kst = new Date(raw + 9 * 60 * 60 * 1000);
    return formatYmd(kst.getUTCFullYear(), kst.getUTCMonth() + 1, kst.getUTCDate());
  }
  const s = String(raw).trim();
  if (!s) return null;
  const match = s.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (match) {
    return formatYmd(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  const digits = s.replace(/\D/g, "");
  if (digits.length === 8) {
    return formatYmd(
      Number(digits.slice(0, 4)),
      Number(digits.slice(4, 6)),
      Number(digits.slice(6, 8))
    );
  }
  return null;
}

export interface SpecialRateRuleLike {
  ruleName: string;
  matchKeyword: string;
  fixedAccountCount?: number;
  calcMode: SettlementCalcMode;
  amount?: number;
  ratePercent?: number;
  isActive: boolean;
}

export interface CommissionCalculationInput {
  productType: SettlementProductType;
  applianceText: string;
  productName: string;
  accountCount: number;
  totalSubscriptionFee?: number;
  baseUnitAmount?: number;
  baseRatePercent?: number;
  specialRates: SpecialRateRuleLike[];
}

export interface CommissionCalculationResult {
  settlementAmount: number;
  unitAmount?: number;
  commissionRate?: number;
  accountCount: number;
  appliedRuleName: string;
}

/**
 * 상품별 · 특수상품별 · 파트너별 수당 금액 자동 계산
 */
export function calculateItemCommission(
  input: CommissionCalculationInput
): CommissionCalculationResult {
  const haystack = `${input.applianceText || ""} ${input.productName || ""}`.toLowerCase();
  const activeSpecials = (input.specialRates || []).filter((r) => r.isActive);

  // 특수상품/결합제품별 개별 규칙 우선 매칭 (키워드 길이 긴 순서로 정교한 매칭 우선)
  const sortedSpecials = [...activeSpecials].sort(
    (a, b) => (b.matchKeyword?.length || 0) - (a.matchKeyword?.length || 0)
  );

  for (const rule of sortedSpecials) {
    const keyword = (rule.matchKeyword || "").trim().toLowerCase();
    if (!keyword) continue;
    const tokens = keyword
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const matched = tokens.some((tk) => haystack.includes(tk));
    if (!matched) continue;

    if (rule.calcMode === "fixed_total") {
      const effectiveAccounts = rule.fixedAccountCount || input.accountCount || 1;
      const amt = Math.round(rule.amount || 0);
      return {
        settlementAmount: amt,
        unitAmount: amt,
        accountCount: effectiveAccounts,
        appliedRuleName: `${rule.ruleName} (고정 ${amt.toLocaleString("ko-KR")}원)`,
      };
    }

    if (rule.calcMode === "per_account") {
      const effectiveAccounts = rule.fixedAccountCount || input.accountCount || 1;
      const unit = Math.round(rule.amount || 0);
      return {
        settlementAmount: unit * effectiveAccounts,
        unitAmount: unit,
        accountCount: effectiveAccounts,
        appliedRuleName: `${rule.ruleName} (${unit.toLocaleString("ko-KR")}원 × ${effectiveAccounts}구좌)`,
      };
    }

    if (rule.calcMode === "percent") {
      const rate = Number(rule.ratePercent || 0);
      const totalSub = Math.round(input.totalSubscriptionFee || 0);
      const amt = Math.round((totalSub * rate) / 100);
      return {
        settlementAmount: amt,
        commissionRate: rate,
        accountCount: input.accountCount || 1,
        appliedRuleName: `${rule.ruleName} (총 구독료 × ${rate}%)`,
      };
    }
  }

  // 기본 규칙 적용
  if (input.productType === "special299") {
    const unit = Math.round(input.baseUnitAmount ?? 480000);
    const accounts = Math.max(1, input.accountCount || 1);
    return {
      settlementAmount: unit * accounts,
      unitAmount: unit,
      accountCount: accounts,
      appliedRuleName: `일반가전 (${unit.toLocaleString("ko-KR")}원 × ${accounts}구좌)`,
    };
  }

  if (input.productType === "living144") {
    const unit = Math.round(input.baseUnitAmount ?? 1950000);
    return {
      settlementAmount: unit,
      unitAmount: unit,
      accountCount: Math.max(1, input.accountCount || 1),
      appliedRuleName: `리빙144 기본 (${unit.toLocaleString("ko-KR")}원)`,
    };
  }

  // lg_subscribe
  const rate = Number(input.baseRatePercent ?? 9);
  const totalSub = Math.round(input.totalSubscriptionFee || 0);
  const amt = Math.round((totalSub * rate) / 100);
  return {
    settlementAmount: amt,
    commissionRate: rate,
    accountCount: 1,
    appliedRuleName: `총 구독료 × ${rate}%`,
  };
}

/**
 * 문의(inquiries) 행이 어느 정산 상품군에 해당하는지 판별
 */
export function classifyInquirySettlementProduct(inquiry: {
  source?: string;
  productName?: string;
  appliance?: string;
  supplier?: string;
  lgSubscribeStatus?: string;
}): SettlementProductType | null {
  const productName = String(inquiry.productName || "");
  const appliance = String(inquiry.appliance || "");
  const supplier = String(inquiry.supplier || "");
  const source = String(inquiry.source || "");

  if (
    productName.includes("리빙144") ||
    productName.includes("리빙 144") ||
    productName.includes("신한카드") ||
    supplier === "신한48"
  ) {
    return "living144";
  }

  if (
    productName.includes("스페셜299") ||
    productName.includes("스페셜 299") ||
    productName.includes("299")
  ) {
    return "special299";
  }

  if (
    source === "lg_care" ||
    source === "lg_official_member" ||
    source === "lg_only_subscription" ||
    productName.includes("LG구독") ||
    productName.includes("LG가전구독") ||
    productName.includes("LG가전 구독") ||
    productName.includes("구독144") ||
    productName.includes("할인코드") ||
    appliance.includes("할인코드") ||
    Boolean(inquiry.lgSubscribeStatus && inquiry.lgSubscribeStatus !== "")
  ) {
    return "lg_subscribe";
  }

  return null;
}

export function isCancelledStatus(status?: string | null): boolean {
  const s = String(status || "");
  return (
    s.includes("취소") ||
    s.includes("거절") ||
    s.includes("반환") ||
    s.includes("해약") ||
    s.includes("불가") ||
    s.includes("중단")
  );
}

/**
 * LG가전구독 문의 건에서 월구독료 · 개월수 · 총구독료를 추출
 */
export function extractLgSubscriptionPricing(inquiry: {
  subscriptionPeriod?: string;
  lgOfficialSummary?: any;
  lgSubscribeProduct?: {
    regularPrice5Year?: number;
    discountPrice5Year?: number;
    regularPrice6Year?: number;
    discountPrice6Year?: number;
  };
}): {
  months: number;
  monthlyFee: number;
  totalSubscriptionFee: number;
} {
  const offSum = inquiry.lgOfficialSummary;
  const prod = inquiry.lgSubscribeProduct;

  const months =
    Number(offSum?.months) > 0
      ? Number(offSum.months)
      : parseSubscriptionMonths(inquiry.subscriptionPeriod);

  if (Number(offSum?.contractTotal) > 0) {
    const total = Math.round(Number(offSum.contractTotal));
    const monthly =
      Number(offSum?.hyowonMonthly) > 0
        ? Math.round(Number(offSum.hyowonMonthly))
        : Math.round(total / Math.max(1, months));
    return { months, monthlyFee: monthly, totalSubscriptionFee: total };
  }

  if (Number(offSum?.hyowonMonthly) > 0) {
    const monthly = Math.round(Number(offSum.hyowonMonthly));
    return { months, monthlyFee: monthly, totalSubscriptionFee: monthly * months };
  }

  if (Number(offSum?.normalMonthly) > 0) {
    const monthly = Math.round(Number(offSum.normalMonthly));
    return { months, monthlyFee: monthly, totalSubscriptionFee: monthly * months };
  }

  if (prod) {
    const is5Year = months <= 60;
    const monthly = Math.round(
      is5Year
        ? prod.discountPrice5Year || prod.regularPrice5Year || prod.discountPrice6Year || 0
        : prod.discountPrice6Year || prod.regularPrice6Year || prod.discountPrice5Year || 0
    );
    if (monthly > 0) {
      return { months, monthlyFee: monthly, totalSubscriptionFee: monthly * months };
    }
  }

  return { months, monthlyFee: 0, totalSubscriptionFee: 0 };
}

export function buildStatementNo(
  scope: SettlementScope,
  productType: SettlementProductType,
  year: number,
  month: number,
  round: 1 | 2,
  seq: number
): string {
  const prefix = scope === "upstream" ? "REQ" : "PAY";
  const prodCode =
    productType === "special299"
      ? "SP299"
      : productType === "living144"
        ? "LV144"
        : "LGSUB";
  const ym = `${year}${pad2(month)}`;
  const roundPart = productType === "living144" ? `R${round}` : "";
  return `${prefix}-${prodCode}-${ym}${roundPart}-${String(seq).padStart(3, "0")}`;
}

export function getProductDisplayName(productType: SettlementProductType): string {
  if (productType === "special299") return "스페셜299";
  if (productType === "living144") return "리빙144(신한카드)";
  return "LG가전구독";
}

export function getStatusLabel(status: SettlementStatus, scope: SettlementScope): string {
  if (scope === "upstream") {
    switch (status) {
      case "draft":
        return "작성중";
      case "requested":
      case "sent":
        return "정산요청완료";
      case "partial":
        return "일부입금";
      case "completed":
        return "입금완료";
      case "hold":
        return "보류";
    }
  } else {
    switch (status) {
      case "draft":
        return "작성중";
      case "requested":
      case "sent":
        return "내역서발송";
      case "partial":
        return "일부지급";
      case "completed":
        return "지급완료";
      case "hold":
        return "보류";
    }
  }
}
