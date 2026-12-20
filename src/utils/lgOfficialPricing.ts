export * from "../../convex/lgOfficialPricing";

/**
 * LG전자 공홈 제휴카드 안내 페이지(rentalService-benefits)의 실제 DOM 및 카드 실물 이미지 육안 검증 기준 매핑 (카드 고유 키 기준)
 * - 관리자 업로드(_storage) 이미지가 있으면 업로드 이미지를 최우선으로 사용합니다.
 * - 참고(미등록 카드): card-list08.png = 전북카드, card-list09.png = 광주카드
 */
export const OFFICIAL_CARD_IMAGE_MAP: Record<string, string> = {
  "shinhan-morecare": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list01.png", // ShinhanCard LG전자 The 구독케어
  "kb-lg": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list02.png", // KB국민카드 LG전자
  "woori-lg": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list03.png", // WOORI CARD LG전자
  "woori-platinum": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list04.png", // WOORI CARD LG전자 Platinum
  "nh-allone-best": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list05.png", // NH농협카드 NH올원 LG전자 BEST
  "hana-plus": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list06.png", // LG전자 HANA CARD
  "hyundai-lg": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list07.png", // Hyundai Card LG전자
  "lotte-enloca": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list10.png", // LG구독엔로카 롯데카드 (AMEX)
  "bc-privilege": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list11.png", // BNK경남은행 LG전자 Privilege 비씨카드
};

export function getOfficialCardImageUrl(card?: {
  cardKey?: string;
  resolvedImageUrl?: string;
  imageUrl?: string;
}): string | undefined {
  if (!card) return undefined;
  if (card.resolvedImageUrl) return card.resolvedImageUrl;
  if (card.imageUrl) return card.imageUrl;
  if (card.cardKey && OFFICIAL_CARD_IMAGE_MAP[card.cardKey]) {
    return OFFICIAL_CARD_IMAGE_MAP[card.cardKey];
  }
  return undefined;
}

/**
 * 숫자 입력값(문자열/숫자)을 천 단위 콤마가 포함된 문자열로 변환합니다.
 */
export function formatDigitsWithCommas(
  value?: string | number | null,
  options?: { allowZero?: boolean }
): string {
  if (value === null || value === undefined || value === "") return "";
  const digits = String(value).replace(/[^\d]/g, "");
  if (!digits) return "";
  const num = Number(digits);
  if (!Number.isFinite(num)) return "";
  if (num === 0 && options?.allowZero === false) return "";
  return num.toLocaleString("ko-KR");
}

/**
 * 콤마 등이 포함된 숫자 문자열에서 숫자만 추출해 반환합니다. (빈 값 -> 0)
 */
export function parseDigitsNumber(raw?: string | number | null): number {
  if (raw === null || raw === undefined) return 0;
  const digits = String(raw).replace(/[^\d]/g, "");
  if (!digits) return 0;
  const num = Number(digits);
  return Number.isFinite(num) ? num : 0;
}

/**
 * 연회비 등 혼합 텍스트("23000 / 25000", "국내 15000 / 해외 17000원") 안의
 * 4자리 이상 금액 숫자에 천 단위 콤마를 자동 적용합니다.
 */
export function formatFeeTextWithCommas(raw?: string | number | null): string {
  if (raw === null || raw === undefined) return "";
  const str = String(raw);
  if (!str) return "";
  return str.replace(/\d+(?:,\d+)*/g, (token, offset: number) => {
    const after = str.slice(offset + token.length);
    if (/^\s*년/.test(after)) return token;
    const digits = token.replace(/,/g, "");
    if (!/^\d+$/.test(digits)) return token;
    return digits.length >= 4 ? Number(digits).toLocaleString("ko-KR") : digits;
  });
}

