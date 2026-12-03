const CATEGORY_KEYWORD_RULES: Record<
  string,
  { catKeywords: string[]; nameKeywords: string[] }
> = {
  냉장고: {
    catKeywords: ['냉장고', '김치'],
    nameKeywords: ['냉장고', '김치톡톡', '김치플러스', '와인셀러'],
  },
  '세탁기/건조기': {
    catKeywords: ['세탁기', '건조기', '워시타워', '의류'],
    nameKeywords: [
      '세탁기',
      '건조기',
      '워시타워',
      '스타일러',
      '꼬망스',
      '트롬',
      '에어드레서',
    ],
  },
  tv: {
    catKeywords: ['tv', '시청각', '디지털', '티비', '모니터', '오디오'],
    nameKeywords: ['tv', '티비', '스탠바이미', '모니터', '무빙스타일'],
  },
  에어컨: {
    catKeywords: ['에어컨'],
    nameKeywords: ['에어컨'],
  },
  청소기: {
    catKeywords: ['청소기'],
    nameKeywords: ['청소기', '코드제로', '로보킹'],
  },
  주방가전: {
    catKeywords: ['주방', '냉장고', '정수기', '식기세척기', '인덕션', '오븐'],
    nameKeywords: [
      '냉장고',
      '김치톡톡',
      '김치플러스',
      '정수기',
      '식기세척기',
      '인덕션',
      '오븐',
      '전자레인지',
      '밥솥',
    ],
  },
  생활가전: {
    catKeywords: ['생활', '에어케어', '세탁기', '건조기', '청소기'],
    nameKeywords: [
      '세탁기',
      '건조기',
      '스타일러',
      '꼬망스',
      '청소기',
      '코드제로',
      '공기청정기',
      '제습기',
      '가습기',
      '에어로부스터',
      '월핏',
      '퓨리케어',
      '안마의자',
    ],
  },
  가구: {
    catKeywords: ['가구', '매트리스', '침대', '소파'],
    nameKeywords: ['매트리스', '침대', '소파', '식탁', '리클라이너'],
  },
};

/**
 * Matches a product against a selected category tab using both its stored
 * category and product name (handles broad LG categories like '생활가전' or '주방가전').
 */
export function matchesPackageCategory(
  product: { category?: string; name?: string },
  selectedCategory: string
): boolean {
  if (selectedCategory === '전체') return true;

  const cat = (product.category || '').replace(/\s/g, '').toLowerCase();
  const name = (product.name || '').replace(/\s/g, '').toLowerCase();
  const target = selectedCategory.replace(/\s/g, '').toLowerCase();

  const rule = CATEGORY_KEYWORD_RULES[target];
  if (rule) {
    return (
      rule.catKeywords.some((kw) => cat.includes(kw)) ||
      rule.nameKeywords.some((kw) => name.includes(kw))
    );
  }

  return Boolean(cat) && (cat.includes(target) || target.includes(cat));
}
