export * from "../../convex/lgOfficialPricing";

/**
 * LG전자 공홈 제휴카드 안내 페이지에서 검증된 공식 카드 이미지 매핑 (카드 고유 키 기준)
 * - 관리자 업로드(_storage) 이미지가 있으면 업로드 이미지를 최우선으로 사용합니다.
 * - 매칭 이미지가 없는 카드(예: BC/K뱅크 Privilege)는 다른 카드 이미지를 임의 매핑하지 않고 undefined 반환.
 */
export const OFFICIAL_CARD_IMAGE_MAP: Record<string, string> = {
  "lotte-enloca": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list02.png",
  "woori-lg": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list11.png",
  "shinhan-morecare": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list09.png",
  "kb-lg": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list01.png",
  "woori-platinum": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list03.png",
  "hana-plus": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list05.png",
  "nh-allone-best": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list04.png",
  "hyundai-lg": "https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list06.png",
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

