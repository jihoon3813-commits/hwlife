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

