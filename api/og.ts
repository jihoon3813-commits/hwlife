import fs from 'node:fs';
import path from 'node:path';

interface PageMeta {
  title: string;
  description: string;
  image: string;
}

const SITE_ORIGIN = 'https://hyowon-life.com';

const DEFAULT_META: PageMeta = {
  title: '효원상조 | 일반 가전렌탈과 비교 가능한 월 납입 구조',
  description:
    '효원상조가 새롭게 설계한 가전결합상조를 확인해보세요! 프리미엄 가전 혜택과 상조 서비스를 한 번에.',
  image:
    'https://res.cloudinary.com/lyjyvy54/image/upload/v1787294943/Professional_hero_section_image_featuring_a_confid-1778653149667_owqlgb_czk4v9.png',
};

const ADMIN_META: PageMeta = {
  title: '효원상조 파트너센터 | 가전결합상조 · LG가전구독 통합 관리',
  description:
    '효원상조 공식 파트너 전용 관리자 센터입니다. 실시간 상담 접수, 고객·계약 관리, 채널별 유입 통계 및 전용 랜딩페이지를 한눈에 관리하세요.',
  image: `${SITE_ORIGIN}/admin-og.jpg`,
};

const LIVING_META: PageMeta = {
  title: '해피효원라이프 리빙144-신한카드 | 신한카드만 있으면 누구나 특별한 혜택!',
  description: '해피효원라이프 리빙144-신한카드 | 신한카드만 있으면 누구나 특별한 혜택!',
  image: 'https://res.cloudinary.com/dfkntvpmv/image/upload/v1781674844/living144_og_image_f6gghd.png',
};

const SPECIAL_META: PageMeta = {
  title: '해피효원라이프 스페셜299-BSON | 카드 한도 관계없이 신용만으로 특별한 혜택!',
  description: '해피효원라이프 스페셜299-BSON | 카드 한도 관계없이 신용만으로 특별한 혜택!',
  image: 'https://res.cloudinary.com/dfkntvpmv/image/upload/v1781676343/special299_og_image_j7024p.png',
};

const PACKAGE60_META: PageMeta = {
  title: '해피효원 스페셜299(new) | 최신 가전과 미래 준비를 함께',
  description:
    '효원상조 해피효원라이프 스페셜299 가전결합상품 안내. 삼성·LG·바디프랜드 등 가전 혜택, 1~4구좌 납입 구조, 만기 환급 조건과 상담 신청을 한눈에 확인하세요.',
  image: 'https://res.cloudinary.com/lyjyvy54/image/upload/v1794886099/Group_1_15_llwhjk.png',
};

const SPECIAL299_META: PageMeta = {
  title: '해피효원 스페셜299 | 가전은 지금, 혜택은 더 크게',
  description:
    '해피효원라이프 스페셜299의 결합 가전과 라이프서비스, 납입·환급 조건을 한눈에 확인하세요.',
  image: `${SITE_ORIGIN}/lgplus/assets/hero-home.webp`,
};

const CARE_META: PageMeta = {
  title: '효원상조 X LG가전구독 | 회원 특별할인 & 만기 100% 전액환급',
  description:
    'LG전자 공식 가전구독에 효원상조 혜택을 더하다! 회원 특별할인 지원 + 만기 100% 전액환급 & 축하금 지원. 본사 100% 무상 케어 서비스까지.',
  image:
    'https://res.cloudinary.com/lyjyvy54/image/upload/v1787663880/%EC%A0%9C%EB%AA%A9%EC%9D%84_%EC%9E%85%EB%A0%A5%ED%95%B4%EC%A3%BC%EC%84%B8%EC%9A%94._14_x1xbix.png',
};

const CARE10_META: PageMeta = {
  title: '효원상조 X LG가전구독 | 매월 10% 추가할인 & 만기 100% 전액환급',
  description:
    'LG전자 공식 가전구독에 효원상조 혜택을 더하다! 매월 10% 추가할인 + 만기 100% 전액환급 & 만기축하금 지원. 본사 100% 무상 케어 서비스까지.',
  image:
    'https://res.cloudinary.com/lyjyvy54/image/upload/v1787294543/%EC%A0%9C%EB%AA%A9%EC%9D%84_%EC%9E%85%EB%A0%A5%ED%95%B4%EC%A3%BC%EC%84%B8%EC%9A%94._13_crzmtj.png',
};

const CARE_NEW_META: PageMeta = {
  title: '효원상조 × LG 가전구독 | 매일의 여유, 매월 10% 할인',
  description:
    'LG 가전 구독료 10% 결합 할인. 상조회비를 포함한 기간별 월 납입액을 직접 비교하고 맞춤 상담을 받아보세요.',
  image: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?q=80&w=600',
};

const LG_MEMBERS_META: PageMeta = {
  title: '효원상조 회원 전용 | LG 가전구독 매월 특별할인',
  description:
    '효원상조 회원님께만 드리는 LG전자 공식 가전구독 특별 혜택! 5년·6년 구독 전 기간 회원 특별할인과 제휴카드 추가 할인을 한눈에 비교하고, 성함·휴대폰 번호 간편 확인 후 바로 신청하세요.',
  image: `${SITE_ORIGIN}/lg-members-assets/og-preview.jpg?v=2`,
};

const TRIPLECARE_META: PageMeta = {
  title: '효원상조 트리플케어 | 최신가전 & 최대 1개월 간병/헬스케어',
  description:
    'LG·삼성 대형가전 교체, 간병인 지원 최장 1개월, 프리미엄 헬스케어까지! 효원상조 3구좌 가입 특별 결합 상품 트리플케어.',
  image:
    'https://res.cloudinary.com/lyjyvy54/image/upload/v1794287243/%EA%B0%80%EC%A0%84_%EB%8F%8C%EB%B4%84_%EA%B1%B4%EA%B0%95%EC%9D%84_%EC%9E%87%EB%8A%94_%EA%B0%80%EC%A1%B1_%EC%BC%80%EC%96%B4_klpbh5.png',
};

const LANDING_META_MAP: Record<string, PageMeta> = {
  living: LIVING_META,
  living2: {
    ...LIVING_META,
    title: '해피효원라이프 리빙144-신한카드 2 | 신한카드만 있으면 누구나 특별한 혜택!',
    description: '해피효원라이프 리빙144-신한카드 2 | 신한카드만 있으면 누구나 특별한 혜택!',
  },
  special: SPECIAL_META,
  special2: {
    ...SPECIAL_META,
    title: '해피효원라이프 스페셜299-BSON 2 | 카드 한도 관계없이 신용만으로 특별한 혜택!',
    description: '해피효원라이프 스페셜299-BSON 2 | 카드 한도 관계없이 신용만으로 특별한 혜택!',
  },
  kcc: {
    title: 'KCC홈씨씨-LG전자-효원상조 제휴 결합상품',
    description:
      'KCC홈씨씨-LG전자-효원상조 제휴 프로모션 안내 · LG가전 최대 30% 저렴하게, 320만원 혜택 지원까지!',
    image:
      'https://res.cloudinary.com/dx7l09wwu/image/upload/v1779251513/Edit_this_image_to_create_a_professional_KakaoTalk-1779251495541_e6e6hq.png',
  },
  package60: PACKAGE60_META,
  'special-new': PACKAGE60_META,
  special299: SPECIAL299_META,
  special299_new: PACKAGE60_META,
  special_299: PACKAGE60_META,
  package_up: {
    title: '가전상조 60패키지 (UP가전) - 프리미엄 가전 100% 소유 + 효원상조 혜택',
    description:
      '월 29,900원부터! 60회 만기 시 가전 완납 소유 및 상조 만기 시 가전 렌탈료 100% 전액 환급 지원!',
    image:
      'https://res.cloudinary.com/dfkntvpmv/image/upload/v1781620540/Professional_hero_section_image_featuring_a_confid-1778653149667_owqlgb.png',
  },
  special60: {
    title: '가전상조 60패키지(new) - 프리미엄 가전 100% 소유 + 효원상조 혜택',
    description:
      '월 29,900원부터! 60회 만기 시 가전 완납 소유 및 상조 만기 시 가전 렌탈료 100% 전액 환급 지원!',
    image:
      'https://res.cloudinary.com/dfkntvpmv/image/upload/v1781620540/Professional_hero_section_image_featuring_a_confid-1778653149667_owqlgb.png',
  },
  special_new: {
    title: '가전상조 60패키지 (쇼핑몰) - 프리미엄 가전 100% 소유 + 효원상조 혜택',
    description:
      '월 29,900원부터! 60회 만기 시 가전 완납 소유 및 상조 만기 시 가전 렌탈료 100% 전액 환급 지원!',
    image: 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?q=80&w=500',
  },
  care: CARE_META,
  'care-solutions': CARE_META,
  lg: CARE_META,
  lgsub: CARE_META,
  care10: CARE10_META,
  care_new: CARE_NEW_META,
  'care-new': CARE_NEW_META,
  care2: CARE_NEW_META,
  lgsub_new: CARE_NEW_META,
  lg_new2: CARE_NEW_META,
  'lg-new2': CARE_NEW_META,
  lg_new: {
    title: 'LG가전 구독 매월 10% 할인 (feat. 효원상조)',
    description:
      'LG 가전 구독료 매월 10% 결합 할인! 효원상조 결합 혜택을 확인하고 맞춤 상담을 받아보세요.',
    image: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?q=80&w=600',
  },
  'lg-new': {
    title: 'LG가전 구독 매월 10% 할인 (feat. 효원상조)',
    description:
      'LG 가전 구독료 매월 10% 결합 할인! 효원상조 결합 혜택을 확인하고 맞춤 상담을 받아보세요.',
    image: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?q=80&w=600',
  },
  lgplus: {
    title: '해피효원 스페셜299(1+1) | 가전은 지금, 돌봄은 든든하게',
    description:
      '해피효원라이프 스페셜299의 결합 가전과 라이프서비스, LG전자 추가 구독 10% 할인, 리본케어 간병플러스 3 혜택을 확인하세요.',
    image: `${SITE_ORIGIN}/lgplus/assets/hero-home.webp`,
  },
  triplecare: TRIPLECARE_META,
  triple_care: TRIPLECARE_META,
  'triple-care': TRIPLECARE_META,
  careplus: TRIPLECARE_META,
  care_plus: TRIPLECARE_META,
  'care-plus': TRIPLECARE_META,
  livon: TRIPLECARE_META,
  livoncare: TRIPLECARE_META,
  consent: {
    title: '효원상조 전자청약 및 구매동의서',
    description: '효원상조 가전결합상품 모바일 전자동의서 확인 및 서명 페이지입니다.',
    image: DEFAULT_META.image,
  },
  'lg-compare': {
    title: 'LG전자 가전구독 맞춤 비교 견적 | 효원상조',
    description: '고객님만을 위한 LG전자 가전구독 모델별 비교 견적 및 제휴 할인 안내입니다.',
    image: CARE10_META.image,
  },
  'lg-members': LG_MEMBERS_META,
  'lg-special': {
    title: 'LG 가전구독 특별 할인전 | LG전자구독 공식총판',
    description:
      'LG전자 공식 가전구독 특별 할인전. 원하는 LG 가전을 비교하고 상담 신청 후 문자로 특별할인가 링크를 받아보세요.',
    image: `${SITE_ORIGIN}/lg-special/assets/festival.webp`,
  },
};

let cachedTemplate: string | null = null;

async function getHtmlTemplate(): Promise<string> {
  if (cachedTemplate) return cachedTemplate;

  const candidates = [
    path.join(process.cwd(), 'dist', 'index.html'),
    path.join(process.cwd(), 'index.html'),
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf-8');
      if (content.includes('id="root"')) {
        cachedTemplate = content;
        return content;
      }
    }
  }

  const res = await fetch(`${SITE_ORIGIN}/index.html`);
  const html = await res.text();
  cachedTemplate = html;
  return html;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function resolveConvexQueryUrl(): string {
  const base = (process.env.VITE_CONVEX_URL || 'https://elated-fish-742.convex.cloud').replace(/\/$/, '');
  return `${base}/api/query`;
}

async function lookupChannelPrimaryLanding(subdomain: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(resolveConvexQueryUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: 'channels:getBySubdomain',
        args: { subdomain },
        format: 'json',
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) return null;
    const data: any = await res.json();
    const channel = data?.value ?? data;
    if (!channel) return null;

    const assigned: string[] =
      Array.isArray(channel.landingPages) && channel.landingPages.length > 0
        ? channel.landingPages
        : channel.landingPage
          ? [channel.landingPage]
          : [];
    return assigned[0] || null;
  } catch {
    return null;
  }
}

async function resolveMetaForPath(rawPath: string): Promise<PageMeta> {
  const cleanPath = rawPath.split('?')[0].toLowerCase().replace(/^\/+|\/+$/g, '');
  if (!cleanPath) return DEFAULT_META;

  const segments = cleanPath.split('/').filter(Boolean);
  const first = segments[0] || '';

  if (first === 'admin') {
    return ADMIN_META;
  }

  if (LANDING_META_MAP[first]) {
    return LANDING_META_MAP[first];
  }

  // Handle single-segment partner subdomain URLs like /partner1
  if (segments.length === 1) {
    const primaryPath = await lookupChannelPrimaryLanding(first);
    if (primaryPath) {
      const landingKey = primaryPath.toLowerCase().replace(/^\/+|\/+$/g, '').split('/')[0];
      if (LANDING_META_MAP[landingKey]) {
        return LANDING_META_MAP[landingKey];
      }
    }
  }

  return DEFAULT_META;
}

function injectMetaTags(html: string, meta: PageMeta, canonicalUrl: string): string {
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeImage = escapeHtmlAttr(
    meta.image.startsWith('http') ? meta.image : `${SITE_ORIGIN}${meta.image.startsWith('/') ? '' : '/'}${meta.image}`
  );
  const safeUrl = escapeHtmlAttr(canonicalUrl);

  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${safeTitle}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
    `<meta name="description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/,
    `<link rel="canonical" href="${safeUrl}" />`
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  out = out.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:image" content="${safeImage}" />`
  );
  out = out.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:url" content="${safeUrl}" />`
  );
  out = out.replace(
    /<meta\s+itemprop="image"\s+content="[^"]*"\s*\/?>/,
    `<meta itemprop="image" content="${safeImage}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/,
    `<meta name="twitter:image" content="${safeImage}" />`
  );

  return out;
}

export default async function handler(req: any, res: any) {
  const rawQueryPath = typeof req.query?.path === 'string' ? req.query.path : '';
  const reqUrl = String(req.url || '/');
  const effectivePath = rawQueryPath
    ? (rawQueryPath.startsWith('/') ? rawQueryPath : `/${rawQueryPath}`)
    : reqUrl.split('?')[0] || '/';

  const canonicalUrl = `${SITE_ORIGIN}${effectivePath === '/' ? '' : effectivePath}`;

  try {
    const [template, meta] = await Promise.all([
      getHtmlTemplate(),
      resolveMetaForPath(effectivePath),
    ]);

    const html = injectMetaTags(template, meta, canonicalUrl);

    res.status(200);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (effectivePath.toLowerCase().startsWith('/admin')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
    }
    return res.send(html);
  } catch (error) {
    console.error('OG handler error:', error);
    res.status(500).send('Internal Server Error');
  }
}
