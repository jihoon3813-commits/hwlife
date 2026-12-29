import fs from 'fs';
import path from 'path';

const distPath = path.resolve('dist');
const indexPath = path.join(distPath, 'index.html');

if (!fs.existsSync(indexPath)) {
  console.error('index.html not found in dist/ folder. Run npm run build first.');
  process.exit(1);
}

const indexHtml = fs.readFileSync(indexPath, 'utf-8');

const pages = [
  {
    name: 'admin',
    title: '효원상조 파트너센터 | 가전결합상조 · LG가전구독 통합 관리',
    description: '효원상조 공식 파트너 전용 관리자 센터입니다. 실시간 상담 접수, 고객·계약 관리, 채널별 유입 통계 및 전용 랜딩페이지를 한눈에 관리하세요.',
    image: 'https://hyowon-life.com/admin-og.jpg'
  },
  {
    name: 'living',
    title: '해피효원라이프 리빙144-신한카드 | 신한카드만 있으면 누구나 특별한 혜택!',
    description: '해피효원라이프 리빙144-신한카드 | 신한카드만 있으면 누구나 특별한 혜택!',
    image: 'https://res.cloudinary.com/dfkntvpmv/image/upload/v1781674844/living144_og_image_f6gghd.png'
  },
  {
    name: 'special',
    title: '해피효원라이프 스페셜299-BSON | 카드 한도 관계없이 신용만으로 특별한 혜택!',
    description: '해피효원라이프 스페셜299-BSON | 카드 한도 관계없이 신용만으로 특별한 혜택!',
    image: 'https://res.cloudinary.com/dfkntvpmv/image/upload/v1781676343/special299_og_image_j7024p.png'
  },
  {
    name: 'living2',
    title: '해피효원라이프 리빙144-신한카드 2 | 신한카드만 있으면 누구나 특별한 혜택!',
    description: '해피효원라이프 리빙144-신한카드 2 | 신한카드만 있으면 누구나 특별한 혜택!',
    image: 'https://res.cloudinary.com/dfkntvpmv/image/upload/v1781674844/living144_og_image_f6gghd.png'
  },
  {
    name: 'special2',
    title: '해피효원라이프 스페셜299-BSON 2 | 카드 한도 관계없이 신용만으로 특별한 혜택!',
    description: '해피효원라이프 스페셜299-BSON 2 | 카드 한도 관계없이 신용만으로 특별한 혜택!',
    image: 'https://res.cloudinary.com/dfkntvpmv/image/upload/v1781676343/special299_og_image_j7024p.png'
  },
  {
    name: 'kcc',
    title: 'KCC홈씨씨-LG전자-효원상조 제휴 결합상품',
    description: 'KCC홈씨씨-LG전자-효원상조 제휴 프로모션 안내 · LG가전 최대 30% 저렴하게, 320만원 혜택 지원까지!',
    image: 'https://res.cloudinary.com/dx7l09wwu/image/upload/v1779251513/Edit_this_image_to_create_a_professional_KakaoTalk-1779251495541_e6e6hq.png'
  },
  {
    name: 'package60',
    title: '해피효원 스페셜299 | 가전은 지금, 혜택은 더 크게',
    description: '해피효원라이프 스페셜299의 결합 가전과 라이프서비스, LG가전 구독료 매월 특별할인(구독기간 내내) 혜택을 한눈에 확인하세요.',
    image: 'https://hyowon-life.com/lgplus/assets/hero-home.webp'
  },
  {
    name: 'special299',
    title: '해피효원 스페셜299 | 가전은 지금, 혜택은 더 크게',
    description: '해피효원라이프 스페셜299의 결합 가전과 라이프서비스, 납입·환급 조건을 한눈에 확인하세요.',
    image: 'https://hyowon-life.com/lgplus/assets/hero-home.webp'
  },
  {
    name: 'package_up',
    title: '가전상조 60패키지 (UP가전) - 프리미엄 가전 100% 소유 + 효원상조 혜택',
    description: '월 29,900원부터! 60회 만기 시 가전 완납 소유 및 상조 만기 시 가전 렌탈료 100% 전액 환급 지원!',
    image: 'https://res.cloudinary.com/dfkntvpmv/image/upload/v1781620540/Professional_hero_section_image_featuring_a_confid-1778653149667_owqlgb.png'
  },
  {
    name: 'special60',
    title: '가전상조 60패키지(new) - 프리미엄 가전 100% 소유 + 효원상조 혜택',
    description: '월 29,900원부터! 60회 만기 시 가전 완납 소유 및 상조 만기 시 가전 렌탈료 100% 전액 환급 지원!',
    image: 'https://res.cloudinary.com/dfkntvpmv/image/upload/v1781620540/Professional_hero_section_image_featuring_a_confid-1778653149667_owqlgb.png'
  },
  {
    name: 'care',
    title: '효원상조 X LG가전구독 | 회원 특별할인 & 만기 100% 전액환급',
    description: 'LG전자 공식 가전구독에 효원상조 혜택을 더하다! 회원 특별할인 지원 + 만기 100% 전액환급 & 축하금 지원. 본사 100% 무상 케어 서비스까지.',
    image: 'https://res.cloudinary.com/lyjyvy54/image/upload/v1787663880/%EC%A0%9C%EB%AA%A9%EC%9D%84_%EC%9E%85%EB%A0%A5%ED%95%B4%EC%A3%BC%EC%84%B8%EC%9A%94._14_x1xbix.png'
  },
  {
    name: 'care10',
    title: '효원상조 X LG가전구독 | 매월 10% 추가할인 & 만기 100% 전액환급',
    description: 'LG전자 공식 가전구독에 효원상조 혜택을 더하다! 매월 10% 추가할인 + 만기 100% 전액환급 & 만기축하금 지원. 본사 100% 무상 케어 서비스까지.',
    image: 'https://res.cloudinary.com/lyjyvy54/image/upload/v1787294543/%EC%A0%9C%EB%AA%A9%EC%9D%84_%EC%9E%85%EB%A0%A5%ED%95%B4%EC%A3%BC%EC%84%B8%EC%9A%94._13_crzmtj.png'
  },
  {
    name: 'care_new',
    title: '효원상조 × LG 가전구독 | 매일의 여유, 매월 10% 할인',
    description: 'LG 가전 구독료 10% 결합 할인. 상조회비를 포함한 기간별 월 납입액을 직접 비교하고 맞춤 상담을 받아보세요.',
    image: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?q=80&w=600'
  },
  {
    name: 'lg_new',
    title: 'LG가전 구독 매월 10% 할인 (feat. 효원상조)',
    description: 'LG 가전 구독료 매월 10% 결합 할인! 효원상조 결합 혜택을 확인하고 맞춤 상담을 받아보세요.',
    image: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?q=80&w=600'
  },
  {
    name: 'lg_new2',
    title: '효원상조 × LG 가전구독 | 매일의 여유, 매월 10% 할인',
    description: 'LG 가전 구독료 10% 결합 할인. 상조회비를 포함한 기간별 월 납입액을 직접 비교하고 맞춤 상담을 받아보세요.',
    image: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?q=80&w=600'
  },
  {
    name: 'lgsub',
    title: '효원상조 X LG가전구독 | 회원 특별할인 & 만기 100% 전액환급',
    description: 'LG전자 공식 가전구독에 효원상조 혜택을 더하다! 회원 특별할인 지원 + 만기 100% 전액환급 & 축하금 지원. 본사 100% 무상 케어 서비스까지.',
    image: 'https://res.cloudinary.com/lyjyvy54/image/upload/v1787663880/%EC%A0%9C%EB%AA%A9%EC%9D%84_%EC%9E%85%EB%A0%A5%ED%95%B4%EC%A3%BC%EC%84%B8%EC%9A%94._14_x1xbix.png'
  },
  {
    name: 'careplus',
    title: '효원상조 트리플케어 | 최신가전 & 최대 1개월 간병/헬스케어',
    description: 'LG·삼성 대형가전 교체, 간병인 지원 최장 1개월, 프리미엄 헬스케어까지! 효원상조 3구좌 가입 특별 결합 상품 트리플케어.',
    image: 'https://res.cloudinary.com/lyjyvy54/image/upload/v1794287243/%EA%B0%80%EC%A0%84_%EB%8F%8C%EB%B4%84_%EA%B1%B4%EA%B0%95%EC%9D%84_%EC%9E%87%EB%8A%94_%EA%B0%80%EC%A1%B1_%EC%BC%80%EC%96%B4_klpbh5.png'
  },
  {
    name: 'triplecare',
    title: '효원상조 트리플케어 | 최신가전 & 최대 1개월 간병/헬스케어',
    description: 'LG·삼성 대형가전 교체, 간병인 지원 최장 1개월, 프리미엄 헬스케어까지! 효원상조 3구좌 가입 특별 결합 상품 트리플케어.',
    image: 'https://res.cloudinary.com/lyjyvy54/image/upload/v1794287243/%EA%B0%80%EC%A0%84_%EB%8F%8C%EB%B4%84_%EA%B1%B4%EA%B0%95%EC%9D%84_%EC%9E%87%EB%8A%94_%EA%B0%80%EC%A1%B1_%EC%BC%80%EC%96%B4_klpbh5.png'
  },
  {
    name: 'special_new',
    title: '가전상조 60패키지 (쇼핑몰) - 프리미엄 가전 100% 소유 + 효원상조 혜택',
    description: '월 29,900원부터! 60회 만기 시 가전 완납 소유 및 상조 만기 시 가전 렌탈료 100% 전액 환급 지원!',
    image: 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?q=80&w=500'
  },
  {
    name: 'lgplus',
    title: '해피효원 스페셜299(1+1) | 가전은 지금, 돌봄은 든든하게',
    description: '해피효원라이프 스페셜299의 결합 가전과 라이프서비스, LG가전 구독료 매월 특별할인(구독기간 내내), 리본케어 간병플러스 3 혜택을 확인하세요.',
    image: 'https://hyowon-life.com/lgplus/assets/hero-home.webp'
  },
  {
    name: 'lg-members',
    title: '효원상조 회원 전용 | LG 가전구독 매월 특별할인',
    description: '효원상조 회원님께만 드리는 LG전자 공식 가전구독 특별 혜택! 5년·6년 구독 전 기간 회원 특별할인과 제휴카드 추가 할인을 한눈에 비교하고, 성함·휴대폰 번호 간편 확인 후 바로 신청하세요.',
    image: 'https://hyowon-life.com/lg-members-assets/og-preview.jpg?v=2'
  },
  {
    name: 'lg-only',
    title: 'LG 가전구독 only구독 | 매월 특별할인',
    description: 'LG전자 공식 가전구독 only구독 전용 특별 혜택! 5년·6년 구독 전 기간 특별할인과 제휴카드 추가 할인을 한눈에 비교하고 간편 확인 후 바로 신청하세요.',
    image: 'https://hyowon-life.com/lg-members-assets/og-preview.jpg?v=2'
  },
  {
    name: 'lg-special',
    title: 'LG 가전구독 특별 할인전 | LG전자구독 공식총판',
    description: 'LG전자 공식 가전구독 특별 할인전. 원하는 LG 가전을 비교하고 상담 신청 후 문자로 특별할인가 링크를 받아보세요.',
    image: 'https://hyowon-life.com/lg-special/assets/festival.webp'
  }
];

pages.forEach(page => {
  let content = indexHtml;
  
  // Replace Title
  content = content.replace(/<title>.*?<\/title>/, `<title>${page.title}</title>`);
  
  // Replace Meta Description & Keywords
  content = content.replace(/<meta name="description" content=".*?" \/>/, `<meta name="description" content="${page.description}" />`);
  if (page.keywords) {
    content = content.replace(/<meta name="keywords" content=".*?" \/>/, `<meta name="keywords" content="${page.keywords}" />`);
  }
  
  // Replace Canonical
  content = content.replace(/<link rel="canonical" href=".*?" \/>/, `<link rel="canonical" href="https://hyowon-life.com/${page.name}" />`);

  // Replace OG Tags
  content = content.replace(/<meta property="og:title" content=".*?" \/>/, `<meta property="og:title" content="${page.title}" />`);
  content = content.replace(/<meta property="og:description" content=".*?" \/>/, `<meta property="og:description" content="${page.description}" />`);
  content = content.replace(/<meta property="og:image" content=".*?" \/>/, `<meta property="og:image" content="${page.image}" />`);
  content = content.replace(/<meta property="og:url" content=".*?" \/>/, `<meta property="og:url" content="https://hyowon-life.com/${page.name}" />`);
  
  // Replace itemprop
  content = content.replace(/<meta itemprop="image" content=".*?" \/>/, `<meta itemprop="image" content="${page.image}" />`);

  // Replace Twitter Tags
  content = content.replace(/<meta name="twitter:title" content=".*?" \/>/, `<meta name="twitter:title" content="${page.title}" />`);
  content = content.replace(/<meta name="twitter:description" content=".*?" \/>/, `<meta name="twitter:description" content="${page.description}" />`);
  content = content.replace(/<meta name="twitter:image" content=".*?" \/>/, `<meta name="twitter:image" content="${page.image}" />`);

  const pageDir = path.join(distPath, page.name);
  if (!fs.existsSync(pageDir)) {
    fs.mkdirSync(pageDir, { recursive: true });
  }
  
  fs.writeFileSync(path.join(pageDir, 'index.html'), content);
  console.log(`Generated SEO-friendly HTML for /${page.name}`);
});

console.log('SEO meta injection completed.');

