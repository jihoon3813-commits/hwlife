import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useMutation } from 'convex/react';
import {
  MessageCircle,
  Mail,
  Ticket,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Heart,
  Check,
  X,
  PhoneCall,
  Sparkles,
  Lock,
} from 'lucide-react';
import { api } from '../../convex/_generated/api';
import LgOfficialMemberPage from './LgOfficialMemberPage';
import PrivacyModal from '../components/PrivacyModal';
import SEO from '../components/SEO';
import { formatPhoneNumber } from '../utils/phone';
import { getInquiryAttribution } from '../utils/attribution';
import { useTrackVisit } from '../hooks/useTrackVisit';
import { useAdFunnel } from '../hooks/useAdFunnel';
import './LgSpecialPage.css';

interface LgSpecialPageProps {
  channelSubdomain?: string;
  landingPath?: string;
}

const HERO_SLIDES = [
  {
    intro: 'LG 가전구독',
    line1: '같은 가전, 매달 내는 구독료는 다르게.',
    line2: '상담 신청하시면 특별할인가 확인 링크를 문자로 보내드립니다.',
    image: '/lg-special/assets/festival.webp',
  },
  {
    intro: 'LG 주방가전',
    line1: '냉장고부터 정수기, 식기세척기까지.',
    line2: '상담 신청 후 주방가전 특별할인가 링크를 문자로 받아보세요.',
    image: '/lg-special/assets/kitchen.webp',
  },
  {
    intro: 'LG 세탁가전',
    line1: '한 자리에서 세탁부터 건조까지.',
    line2: '워시타워 특별할인가를 문자 링크로 간편하게 확인하세요.',
    image: '/lg-special/assets/laundry.webp',
  },
];

const GUIDE_STEPS = [
  {
    title: '관심 가전 선택',
    desc: '카테고리별로 제품을 비교하고 원하는 모델을 클릭해 확인하세요.',
    screenTitle: '관심 가전',
    note: '관심 가전을 골랐어요',
    icon: 'heart' as const,
  },
  {
    title: '상담 신청',
    desc: '이름과 문자를 받을 휴대폰 번호만 입력하면 접수 완료!',
    screenTitle: '상담 신청',
    note: '상담 신청을 마쳤어요',
    icon: 'check' as const,
  },
  {
    title: '문자 링크로 할인가 확인',
    desc: '문자로 받은 전용 링크에서 특별할인가와 맞춤 조건을 확인하세요.',
    screenTitle: '문자 메시지',
    note: '할인가 링크가 발송돼요',
    icon: 'mail' as const,
  },
];

const APPLIANCE_CHOICES = [
  '냉장고',
  '워시타워',
  '정수기',
  '공기청정기',
  '식기세척기',
  '스타일러',
  '에어컨',
  'TV',
  '기타 가전',
  '아직 고민 중',
];

function LgOfficialDistributorLogo() {
  return (
    <span className="inline-flex items-center gap-2 sm:gap-2.5 select-none whitespace-nowrap">
      <span className="text-[16.5px] sm:text-[19px] font-black tracking-[-0.045em] text-[#111111] leading-none">
        LG전자구독
      </span>
      <span className="w-[1.5px] h-[14px] sm:h-[16px] bg-[#cfd5dc] shrink-0" aria-hidden="true" />
      <span className="text-[14.5px] sm:text-[16px] font-bold tracking-[-0.03em] text-[#4b5563] leading-none">
        공식총판
      </span>
    </span>
  );
}

function StarMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="currentColor" className={className} aria-hidden="true">
      <path d="M18 0C20.7 12.9 23 15.1 36 18c-13 2.8-15.4 5.1-18 18C15.4 23.1 13 20.8 0 18 13 15.1 15.3 12.9 18 0" />
    </svg>
  );
}

export default function LgSpecialPage({
  channelSubdomain,
  landingPath = '/lg-special',
}: LgSpecialPageProps) {
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const effectiveChannel = channelSubdomain || params.get('channel') || undefined;
  useTrackVisit(effectiveChannel, landingPath);
  const adFunnel = useAdFunnel(landingPath, effectiveChannel);

  const createInquiry = useMutation(api.inquiries.create);

  const [isDetailMode, setIsDetailMode] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [paused, setPaused] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState('#home');
  const [guideStep, setGuideStep] = useState(0);

  // Consultation modal
  const [consultOpen, setConsultOpen] = useState(false);
  const [selectedChoices, setSelectedChoices] = useState<string[]>(['아직 고민 중']);
  const [requestedProduct, setRequestedProduct] = useState<{
    name: string;
    sku: string;
    categoryName?: string;
    months?: number;
    careCycle?: string;
    careType?: string;
  } | null>(null);
  const [customModel, setCustomModel] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [privacyExpanded, setPrivacyExpanded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedReceipt, setSubmittedReceipt] = useState<{ name: string; choices: string; phone: string } | null>(null);

  // Footer Privacy modal
  const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState(false);

  const heroRef = useRef<HTMLElement>(null);
  const guideRef = useRef<HTMLElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleDetailModeChange = useCallback((detail: boolean) => {
    setIsDetailMode(detail);
  }, []);

  // Hero auto-slide
  useEffect(() => {
    if (isDetailMode || paused || consultOpen) return;
    const delay = slideIndex === 0 ? 12000 : 6500;
    const timer = window.setTimeout(() => {
      setSlideIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [slideIndex, paused, consultOpen, isDetailMode]);

  // Guide auto-cycle
  useEffect(() => {
    if (isDetailMode || paused || consultOpen) return;
    const timer = window.setTimeout(() => {
      setGuideStep((prev) => (prev + 1) % GUIDE_STEPS.length);
    }, 4300);
    return () => window.clearTimeout(timer);
  }, [guideStep, paused, consultOpen, isDetailMode]);

  // Active nav indicator on scroll
  useEffect(() => {
    if (isDetailMode) return;
    const sectionIds = ['#home', '#products', '#guide', '#questions'];
    const onScroll = () => {
      let current = '#home';
      for (const id of sectionIds) {
        const el = document.querySelector(id);
        if (el && el.getBoundingClientRect().top < window.innerHeight * 0.35) {
          current = id;
        }
      }
      setActiveNav(current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isDetailMode]);

  const openConsult = (presetChoice?: string) => {
    setMenuOpen(false);
    setSubmitError('');
    setSubmittedReceipt(null);
    setPrivacyExpanded(false);
    setRequestedProduct(null);
    if (presetChoice) {
      setSelectedChoices([presetChoice]);
    } else if (selectedChoices.length === 0) {
      setSelectedChoices(['아직 고민 중']);
    }
    setConsultOpen(true);
    adFunnel.trackOpen(false);
  };

  const handleRequestSpecialPrice = useCallback(
    (info: {
      name: string;
      sku: string;
      categoryName?: string;
      months?: number;
      careCycle?: string;
      careType?: string;
    }) => {
      setMenuOpen(false);
      setSubmitError('');
      setSubmittedReceipt(null);
      setPrivacyExpanded(false);
      setRequestedProduct(info);
      if (info.categoryName && APPLIANCE_CHOICES.includes(info.categoryName)) {
        setSelectedChoices([info.categoryName]);
      } else {
        setSelectedChoices(['기타 가전']);
      }
      setConsultOpen(true);
      adFunnel.trackOpen(false);
    },
    [adFunnel]
  );

  const closeConsult = () => {
    if (submitting) return;
    if (!submittedReceipt) {
      adFunnel.trackClosed();
    }
    setConsultOpen(false);
    setSubmittedReceipt(null);
    setRequestedProduct(null);
    setSubmitError('');
  };

  const toggleChoice = (choice: string) => {
    setSelectedChoices((prev) => {
      if (choice === '아직 고민 중') {
        return ['아직 고민 중'];
      }
      const next = prev.filter((c) => c !== '아직 고민 중');
      if (next.includes(choice)) {
        const removed = next.filter((c) => c !== choice);
        return removed.length > 0 ? removed : ['아직 고민 중'];
      }
      return [...next, choice];
    });
  };

  const handleSubmitConsult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    adFunnel.trackSubmit();
    const trimmedName = name.trim();
    const digits = phone.replace(/\D/g, '');
    if (!trimmedName) {
      adFunnel.trackInvalid();
      setSubmitError('이름을 입력해 주세요.');
      return;
    }
    if (!/^010\d{8}$/.test(digits)) {
      adFunnel.trackInvalid();
      setSubmitError('010으로 시작하는 휴대폰 번호 11자리를 입력해 주세요.');
      return;
    }
    if (!agreed) {
      adFunnel.trackConsentMissing();
      setSubmitError('개인정보 수집·이용에 동의해 주세요.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const modelNote = selectedChoices.includes('기타 가전') ? customModel.trim() : '';
      const productOptionText = requestedProduct
        ? [
            requestedProduct.categoryName ? `[${requestedProduct.categoryName}]` : '',
            requestedProduct.name,
            `(${requestedProduct.sku})`,
            requestedProduct.months ? `${requestedProduct.months}개월` : '',
            requestedProduct.careCycle && requestedProduct.careCycle !== '-' ? requestedProduct.careCycle : '',
            requestedProduct.careType || '',
          ]
            .filter(Boolean)
            .join(' ')
        : '';
      const choiceText = productOptionText
        ? productOptionText
        : selectedChoices.join(' · ') + (modelNote ? ` (${modelNote})` : '');
      const formattedPhone = formatPhoneNumber(digits);
      const attribution = getInquiryAttribution();
      const adMeta = adFunnel.getSubmitMeta();

      await createInquiry({
        name: trimmedName,
        phone: formattedPhone,
        productName: requestedProduct
          ? `[LG특별할인전] ${requestedProduct.name}`
          : '[LG특별할인전] LG 가전구독 특별 할인전',
        appliance: choiceText,
        subscriptionPeriod: requestedProduct?.months ? `${requestedProduct.months}개월` : undefined,
        careCycle: requestedProduct?.careCycle && requestedProduct.careCycle !== '-' ? requestedProduct.careCycle : undefined,
        careType: requestedProduct?.careType || undefined,
        message: `[LG 가전구독 특별 할인전] ${productOptionText ? `선택 모델: ${productOptionText}` : `관심 가전: ${choiceText}`} | 특별할인가 문자 링크 안내 요청`,
        source: 'lg_only_subscription',
        inflow: 'landing',
        trafficChannel: attribution.trafficChannel || 'lg_special',
        trafficLabel: attribution.trafficLabel || 'LG 가전구독 특별 할인전',
        utmSource: attribution.utmSource,
        utmMedium: attribution.utmMedium,
        utmCampaign: attribution.utmCampaign,
        utmContent: attribution.utmContent,
        utmTerm: attribution.utmTerm,
        referrer: attribution.referrer,
        deviceType: attribution.deviceType,
        channelId: effectiveChannel,
        landingPath,
        lgSubscribeConsult: '네',
        loginMemberType: 'guest',
        requestKey: adMeta.requestKey,
        adSessionRef: adMeta.adSessionRef,
        adBrowserRef: adMeta.adBrowserRef,
        adTouchId: adMeta.adTouchId,
      });

      adFunnel.trackSuccess();
      setSubmittedReceipt({ name: trimmedName, choices: choiceText, phone: formattedPhone });
      setName('');
      setPhone('');
      setCustomModel('');
      setRequestedProduct(null);
      setAgreed(false);
    } catch (err: any) {
      const msg = err?.message || '';
      if (/429|제한|많습니다/.test(msg)) {
        adFunnel.trackRateLimit();
      } else {
        adFunnel.trackOtherError();
      }
      setSubmitError(msg || '상담 신청 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  const scrollToSection = (id: string) => {
    setMenuOpen(false);
    const el = document.querySelector(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const currentSlide = HERO_SLIDES[slideIndex];
  const currentGuide = GUIDE_STEPS[guideStep];

  const standardFooter = (
    <footer className="bg-[#111111] pt-12 pb-24 sm:pb-20 text-white border-t border-white/5">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6">
        {/* Top Row: Logo & Legal Links */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 pb-6 border-b border-white/5">
          <div className="opacity-60">
            <img
              src="https://res.cloudinary.com/dfkntvpmv/image/upload/v1781672825/%ED%9A%A8%EC%9B%90%EC%83%81%EC%A1%B0_%EB%A1%9C%EA%B3%A0_%EA%B0%80%EB%A1%9C_ns9erj.png"
              alt="효원상조 로고"
              className="h-[22px] w-auto object-contain brightness-0 invert"
            />
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <a href="#terms" className="text-[13px] font-bold text-[#D1D6DB] hover:text-white transition-colors">
              이용약관
            </a>
            <button
              type="button"
              onClick={() => setIsPrivacyModalOpen(true)}
              className="text-[13px] font-bold text-white hover:text-white transition-colors underline underline-offset-4 decoration-white/30 cursor-pointer"
            >
              개인정보처리방침
            </button>
            <a href="#terms" className="text-[13px] font-bold text-[#D1D6DB] hover:text-white transition-colors">
              중요정보고시사항
            </a>
          </div>
        </div>

        {/* Main Info Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-8">
          {/* Distributor Info */}
          <div className="lg:col-span-4 px-1">
            <h5 className="text-[13px] font-bold text-white mb-3 flex items-center gap-2">
              <span className="w-1 h-3 bg-[#3182F6] rounded-full"></span>
              총판사
            </h5>
            <div className="text-[12px] text-[#8B95A1] leading-[1.8] font-medium break-keep">
              <span className="text-white font-bold">(주)라이프앤조이</span> | 대표 : 김지훈<br />
              경기도 하남시 미사대로 510, 624호(아이에스비즈타워)<br />
              사업자등록번호: 388-86-02921 | 통신판매신고번호: 2024-경기하남-1853호<br />
              E-mail: lifenjoy0296@gmail.com | 개인정보보호책임자: 김지훈(lifenjoy0296@gmail.co.kr)<br />
              <span className="text-[11px] text-white/20 mt-1 block uppercase">
                Copyright(c)2026 LIFE&amp;JOY Co.,Ltd. All Right Reserved.
              </span>
            </div>
          </div>

          {/* Service Provider Info */}
          <div className="lg:col-span-4 px-1 border-t lg:border-t-0 lg:border-l border-white/5 pt-8 lg:pt-0 lg:pl-8">
            <h5 className="text-[13px] font-bold text-white mb-3 flex items-center gap-2">
              <span className="w-1 h-3 bg-[#A3B1C6] rounded-full"></span>
              상조서비스 주관사
            </h5>
            <div className="text-[12px] text-[#8B95A1] leading-[1.8] font-medium break-keep">
              <span className="text-white font-bold">(주)효원상조</span> 대표이사 : 이선주<br />
              서울시 강동구 풍성로 38길 9, 바로빌딩 3층<br />
              사업자등록번호 : 126-81-81624 | 선불식할부거래업등록번호 : 서울-2010-제28<br />
              <span className="text-[11px] text-white/20 mt-1 block uppercase">
                COPYRIGHT ⓒ (주)효원상조 Co. All Rights Reserved.
              </span>
            </div>
          </div>

          {/* Customer Center Info */}
          <div className="lg:col-span-4 px-1 border-t lg:border-t-0 lg:border-l border-white/5 pt-8 lg:pt-0 lg:pl-8">
            <div className="bg-white/5 rounded-2xl p-5 border border-white/5 h-full flex flex-col justify-between">
              <h5 className="text-[13px] font-bold text-[#3182F6] mb-3">(주)효원상조 고객센터</h5>
              <div className="space-y-3">
                <div className="flex justify-between items-center bg-white/5 p-3 rounded-xl">
                  <span className="text-[12px] text-[#8B95A1]">고객센터</span>
                  <a
                    href="tel:1588-8873"
                    className="text-[17px] font-black text-white hover:text-[#3182F6] transition-colors"
                  >
                    1588-8873
                  </a>
                </div>
                <div className="flex justify-between items-center bg-white/5 p-3 rounded-xl">
                  <div className="flex flex-col">
                    <span className="text-[12px] text-[#8B95A1]">24시 긴급행사</span>
                    <span className="text-[10px] text-[#3182F6]">(장례접수)</span>
                  </div>
                  <a
                    href="tel:1577-8873"
                    className="text-[17px] font-black text-white hover:text-[#3182F6] transition-colors"
                  >
                    1577-8873
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Links */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-1 pt-6 border-t border-white/5">
          <p className="text-[11px] text-white/20 font-medium tracking-tight">
            © HYOWON. All rights reserved.
          </p>
          <div className="flex gap-4">
            <a
              href="/lecture/special"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] text-white/30 hover:text-[#3182F6] transition-colors font-bold"
            >
              영업자 교육안
            </a>
            <a
              href="/admin"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] text-white/30 hover:text-[#3182F6] transition-colors font-bold"
            >
              관리자 전용 페이지
            </a>
          </div>
        </div>
      </div>
    </footer>
  );

  return (
    <div className="lgsp-page min-h-screen bg-white text-[#121c2c]">
      <SEO
        title="LG 가전구독 특별 할인전 | LG전자구독 공식총판"
        description="LG전자 공식 가전구독 특별 할인전. 원하는 LG 가전을 비교하고 상담 신청 후 문자로 특별할인가 링크를 받아보세요."
        image="https://hyowon-life.com/lg-special/assets/festival.webp"
        url="https://hyowon-life.com/lg-special"
      />

      {/* Sticky Header (hidden when product detail view shows its own matching header) */}
      {!isDetailMode && (
        <header className="lgsp-header">
          <div className="lgsp-wrap lgsp-headerline">
            <a
              href="#home"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('#home');
              }}
              aria-label="LG전자구독 공식총판 처음으로"
            >
              <LgOfficialDistributorLogo />
            </a>

            <nav className={`lgsp-nav ${menuOpen ? 'visible' : ''}`} aria-label="주요 메뉴">
              {[
                ['#home', '특별 할인전'],
                ['#products', '대상 가전'],
                ['#guide', '할인가 확인 방법'],
                ['#questions', '자주 묻는 질문'],
              ].map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  className={activeNav === href ? 'active' : ''}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(href);
                  }}
                >
                  {label}
                </a>
              ))}
            </nav>

            <div className="lgsp-head-buttons">
              <button
                type="button"
                onClick={() => openConsult()}
                className="lgsp-btn lgsp-top-btn"
              >
                <MessageCircle className="w-4 h-4" />
                상담 신청
              </button>
              <button
                type="button"
                className="lgsp-hamb"
                aria-expanded={menuOpen}
                aria-label={menuOpen ? '메뉴 닫기' : '메뉴 열기'}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <i />
                <i />
                <i />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Hero Carousel (hidden during detail view) */}
      {!isDetailMode && (
        <section
          ref={heroRef}
          id="home"
          className={`lgsp-hero ${paused ? 'still' : ''}`}
          data-current={slideIndex}
          aria-label="가전구독 특별 할인전"
          onTouchStart={(e) => {
            touchStartRef.current =
              e.touches.length === 1
                ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
                : null;
          }}
          onTouchEnd={(e) => {
            if (!touchStartRef.current) return;
            const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
            const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
            if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.7) {
              setSlideIndex((prev) => (prev + (dx < 0 ? 1 : -1) + HERO_SLIDES.length) % HERO_SLIDES.length);
            }
            touchStartRef.current = null;
          }}
        >
          <div className="lgsp-visuals" aria-hidden="true">
            {HERO_SLIDES.map((slide, idx) => (
              <div key={slide.image} className={`lgsp-shot ${idx === slideIndex ? 'current' : ''}`}>
                <img
                  src={slide.image}
                  alt=""
                  fetchPriority={idx === 0 ? 'high' : undefined}
                />
              </div>
            ))}
          </div>

          <div className="lgsp-confetti" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>

          <div className="lgsp-wrap lgsp-hero-inside">
            <div className="lgsp-pitch">
              <span className="lgsp-glint" aria-hidden="true">
                <StarMark />
              </span>
              <span className="lgsp-promo">
                <Ticket />
                공식총판 특별 프로모션
              </span>
              <div key={slideIndex} className="lgsp-headline lgsp-enter">
                <h1>
                  <span>{currentSlide.intro}</span>
                  <br />
                  <strong>
                    특별 할인전
                    <span className="lgsp-shine" aria-hidden="true">
                      <StarMark />
                      <StarMark />
                    </span>
                  </strong>
                </h1>
                <p>
                  {currentSlide.line1}
                  <br />
                  {currentSlide.line2}
                </p>
              </div>
              <div className="lgsp-actions">
                <button
                  type="button"
                  onClick={() => openConsult()}
                  className="lgsp-btn lgsp-hero-btn"
                >
                  <Mail className="w-5 h-5" />
                  문자로 특별할인가 받기
                </button>
                <a
                  href="#terms"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection('#terms');
                  }}
                  className="lgsp-terms-link"
                >
                  할인 조건 보기
                </a>
              </div>
            </div>

            <div className="lgsp-pager" aria-label="프로모션 배너">
              <span>{String(slideIndex + 1).padStart(2, '0')}</span>
              <div className="lgsp-meter">
                <div style={{ transform: `scaleX(${(slideIndex + 1) / HERO_SLIDES.length})` }} />
              </div>
              <span className="outof">{String(HERO_SLIDES.length).padStart(2, '0')}</span>
              <button
                type="button"
                aria-label="이전 배너"
                onClick={() =>
                  setSlideIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
                }
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={paused ? '배너 재생' : '배너 멈추기'}
                onClick={() => setPaused((v) => !v)}
              >
                {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                aria-label="다음 배너"
                onClick={() => setSlideIndex((prev) => (prev + 1) % HERO_SLIDES.length)}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Product Catalog Grid & Detail View (EXACT lg-members style & detail page, only구독 DB) */}
      <section id="products" className="bg-white">
        <LgOfficialMemberPage
          catalogApi={api.lgOnlyCatalog}
          landingPath={landingPath}
          inquirySource="lg_only_subscription"
          brandTag="[LG특별할인전]"
          sessionStorageKey="hwlg_special_session_v1"
          skipGate
          embedded
          hideDiscountPrice
          onRequestSpecialPrice={handleRequestSpecialPrice}
          customLogo={<LgOfficialDistributorLogo />}
          onDetailModeChange={handleDetailModeChange}
          detailFooter={standardFooter}
        />
      </section>

      {/* Remaining Landing Sections (hidden when viewing a product detail page) */}
      {!isDetailMode && (
        <>
          {/* Quick unlisted model prompt bar */}
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 pb-14">
            <div className="rounded-[20px] bg-[#f8f9fa] border border-[#e6e9ed] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="space-y-1.5">
                <div className="text-[12px] font-bold text-[#1759f7]">
                  원하시는 모델이 목록에 없으신가요?
                </div>
                <h3 className="text-[19px] sm:text-[21px] font-black text-[#111] tracking-tight break-keep">
                  제품 선택은 상담 시 편하게 진행해 드립니다
                </h3>
                <p className="text-[13px] text-[#60676d] leading-relaxed break-keep">
                  조회되는 베스트 구독 제품 외 LG전자 공식 홈페이지 모델도 신청 가능하며, 자세한 조건과 혜택은 상담 시 안내해 드립니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openConsult('기타 가전')}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#1759f7] hover:bg-[#1046d5] text-white text-[14.5px] font-extrabold shadow-sm transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <PhoneCall className="w-4 h-4" />
                다른 가전 문의하기
              </button>
            </div>
          </div>

          {/* 3-Step Guide Walkthrough */}
          <section ref={guideRef} id="guide" className="lgsp-steps">
            <div className="lgsp-wrap lgsp-guide-inner">
              <div className="lgsp-guide-text">
                <span className="lgsp-kicker">
                  <Sparkles className="w-4 h-4" />
                  할인가 확인 방법
                </span>
                <h2>
                  우리 집 가전 구독료,
                  <br />
                  문자로 확인하세요.
                </h2>
                <div className="lgsp-instructions">
                  {GUIDE_STEPS.map((st, idx) => (
                    <button
                      key={st.title}
                      type="button"
                      aria-pressed={guideStep === idx}
                      onClick={() => setGuideStep(idx)}
                    >
                      <span>{idx + 1}</span>
                      <span>
                        {st.title}
                        <small>{st.desc}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="lgsp-illustration" data-scene={guideStep} aria-hidden="true">
                <div className="lgsp-ring" />
                <div className="lgsp-phone">
                  <div className="lgsp-phone-top">
                    <div />
                  </div>
                  <div className="lgsp-phone-screen">
                    <div className="text-[11px] font-extrabold text-[#1759f7] tracking-tight">
                      LG전자구독 | 공식총판
                    </div>
                    <b>{currentGuide.screenTitle}</b>

                    {guideStep === 0 && (
                      <div key="g0" className="lgsp-phone-page">
                        <div className="lgsp-mini-product lgsp-sprite" />
                        <strong className="block text-[14px] font-extrabold text-[#111]">
                          디오스 냉장고
                        </strong>
                        <span className="inline-flex items-center gap-1 text-[#da0f47] text-[12.5px] font-bold mt-1.5">
                          <Lock className="w-3.5 h-3.5" />
                          특별할인가 · 문자 확인
                        </span>
                      </div>
                    )}

                    {guideStep === 1 && (
                      <div key="g1" className="lgsp-phone-page">
                        <div className="lgsp-entry">
                          이름<strong>홍길동</strong>
                        </div>
                        <div className="lgsp-entry">
                          휴대폰 번호<strong>010-0000-0000</strong>
                        </div>
                        <div className="lgsp-mini-confirm">상담 신청하기</div>
                      </div>
                    )}

                    {guideStep === 2 && (
                      <div key="g2" className="lgsp-phone-page">
                        <div className="lgsp-chat-bubble">
                          [LG전자구독 공식총판]
                          <br />
                          요청하신 가전구독 특별할인가를 아래 링크에서 확인해 보세요.
                          <b>할인가 링크 확인하기</b>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="lgsp-float-icon">
                  {currentGuide.icon === 'heart' && <Heart className="w-10 h-10 fill-white" />}
                  {currentGuide.icon === 'check' && <Check className="w-10 h-10" strokeWidth={2.8} />}
                  {currentGuide.icon === 'mail' && <Mail className="w-10 h-10" strokeWidth={2.2} />}
                </div>
                <div className="lgsp-float-note">
                  <span>
                    <Check className="w-4 h-4" strokeWidth={3} />
                  </span>
                  <span>{currentGuide.note}</span>
                </div>
                <StarMark className="lgsp-spark s1" />
                <StarMark className="lgsp-spark s2" />
              </div>
            </div>
          </section>

          {/* FAQ */}
          <section className="lgsp-faq lgsp-wrap" id="questions">
            <h2>자주 묻는 질문</h2>
            <div className="lgsp-faq-list">
              <details>
                <summary>회원이 아니어도 특별할인가를 확인할 수 있나요?</summary>
                <p>
                  네. 회원가입 없이도 관심 가전을 고르고 상담을 신청하실 수 있습니다. 신청하신 휴대폰 번호로 특별할인가 확인 링크를 문자로 보내드립니다. 실제 혜택 적용 여부는 제품과 신청 조건에 따라 달라집니다.
                </p>
              </details>
              <details>
                <summary>할인금액은 어디에서 확인할 수 있나요?</summary>
                <p>
                  특별할인가의 상세 할인금액은 상담 신청을 완료하시면 입력하신 휴대폰 번호로 전용 링크를 문자로 발송해 드려 확인하실 수 있습니다.
                </p>
              </details>
              <details>
                <summary>가전만 구독해도 되나요?</summary>
                <p>
                  가전만 구독하는 조건도 상담할 수 있습니다. 단독 구독 시 적용 가능한 혜택과 효원상조 결합 시의 혜택을 구분해 안내해 드립니다. 결합 할인을 선택하면 효원상조 신청과 유지가 필요하며 가전 구독료 외에 별도 비용이 발생합니다.
                </p>
              </details>
              <details>
                <summary>상담을 신청하면 바로 가입되나요?</summary>
                <p>
                  상담 신청만으로 가전구독 계약이나 상조 가입이 이루어지지 않습니다. 안내받은 월 구독료와 약정 기간, 제휴상품 비용을 비교한 뒤 가입 여부를 결정하세요.
                </p>
              </details>
              <details>
                <summary>찾는 모델이 목록에 없으면 어떻게 하나요?</summary>
                <p>
                  ‘다른 가전 문의하기’를 선택해 제품명이나 모델명을 적어 주세요. 해당 제품의 구독 가능 여부와 적용 조건을 상담 시 안내해 드립니다.
                </p>
              </details>
            </div>
          </section>

          {/* Terms / Disclosure */}
          <section id="terms" className="lgsp-wrap lgsp-terms">
            <h2>제휴 할인 조건 안내</h2>
            <p>
              효원상조 결합 할인은 대상 가전구독과 효원상조 제휴서비스를 함께 신청하고 유지하는 조건입니다. 가전만 구독할 때의 혜택과 제휴상품의 세부 조건은 상담 시 안내합니다.
            </p>
            <p>
              상조 1구좌 기준 1~48회는 월 5,000원, 49~200회는 회당 28,000원으로 총 4,496,000원입니다. 가전 구독료와 별도이며, 가전 구독이 끝나도 상조 계약은 계속될 수 있습니다.
            </p>
          </section>

          {/* Closing Banner */}
          <section className="lgsp-closing">
            <div className="lgsp-wrap lgsp-close-inside">
              <h2>구독 전, 내 할인가부터 확인하세요.</h2>
              <button
                type="button"
                onClick={() => openConsult()}
                className="lgsp-btn"
              >
                <Mail className="w-5 h-5" />
                문자로 특별할인가 받기
              </button>
            </div>
          </section>

          {/* Standard Footer (동일한 기존 랜딩 하단 푸터) */}
          {standardFooter}
        </>
      )}

      {/* Consultation Modal */}
      {consultOpen && (
        <div
          className="fixed inset-0 z-[130] bg-[#051735]/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={closeConsult}
          role="dialog"
          aria-modal="true"
          aria-labelledby="lgsp-dialog-title"
        >
          <div
            className="relative bg-white w-full sm:max-w-[520px] max-h-[92dvh] overflow-y-auto rounded-t-[24px] sm:rounded-[24px] p-6 sm:p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={closeConsult}
              aria-label="닫기"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#f3f6fa] hover:bg-[#e5eaf2] flex items-center justify-center text-[#334155] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {submittedReceipt ? (
              <div className="text-center py-6 space-y-4">
                <div className="w-16 h-16 mx-auto rounded-full bg-[#1759f7] text-white flex items-center justify-center shadow-lg shadow-[#1759f7]/25">
                  <Check className="w-8 h-8" strokeWidth={2.8} />
                </div>
                <h2
                  id="lgsp-dialog-title"
                  className="text-[24px] font-black text-[#121c2c] tracking-tight"
                >
                  상담 신청을 접수했어요
                </h2>
                <p className="text-[14.5px] text-[#556376] leading-relaxed break-keep">
                  <strong className="text-[#111]">{submittedReceipt.name}</strong> 고객님의 상담 요청이 정상 접수되었습니다.
                  <br />
                  입력하신 <strong className="text-[#111] tabular-nums">{submittedReceipt.phone}</strong> 번호로 <strong className="text-[#1759f7]">특별할인가 확인 링크</strong>를 문자로 보내드립니다.
                </p>
                <div className="bg-[#f1f5fb] rounded-[16px] p-4 text-left text-[13.5px] text-[#243247] space-y-1">
                  <div className="text-[11.5px] font-bold text-[#1759f7]">선택 / 관심 가전</div>
                  <div className="font-bold">{submittedReceipt.choices}</div>
                </div>
                <button
                  type="button"
                  onClick={closeConsult}
                  className="lgsp-btn w-full mt-2"
                >
                  확인
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitConsult} className="space-y-5">
                <div>
                  <span className="text-[13px] font-bold text-[#1759f7]">
                    LG전자구독 | 공식총판 상담 신청
                  </span>
                  <h2
                    id="lgsp-dialog-title"
                    className="text-[24px] sm:text-[26px] font-black text-[#121c2c] tracking-tight mt-1"
                  >
                    문자로 특별할인가 받기
                  </h2>
                  <p className="text-[14px] text-[#556376] mt-1 break-keep">
                    상담 신청하시면 입력하신 번호로 특별할인가 확인 링크를 문자로 보내드려요.
                  </p>
                </div>

                {requestedProduct && (
                  <div className="rounded-[12px] bg-[#eef4ff] border border-[#c9dbff] px-3.5 py-2.5 flex items-start justify-between gap-2 text-[12.5px]">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#1759f7]">선택한 제품</div>
                      <div className="font-bold text-[#111] truncate">{requestedProduct.name}</div>
                      <div className="text-[11.5px] text-[#4b5563]">
                        {requestedProduct.sku}
                        {requestedProduct.months ? ` · ${requestedProduct.months / 12}년` : ''}
                        {requestedProduct.careCycle && requestedProduct.careCycle !== '-' ? ` · ${requestedProduct.careCycle}` : ''}
                        {requestedProduct.careType ? ` · ${requestedProduct.careType}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRequestedProduct(null)}
                      className="text-[11px] font-semibold text-[#556376] hover:text-[#111] underline shrink-0 cursor-pointer"
                    >
                      변경
                    </button>
                  </div>
                )}

                <fieldset className="space-y-2">
                  <legend className="text-[14px] font-bold text-[#121c2c]">
                    관심 가전 <span className="text-[12px] font-normal text-[#64748b] ml-1">여러 개 선택 가능</span>
                  </legend>
                  <div className="flex flex-wrap gap-1.5">
                    {APPLIANCE_CHOICES.map((choice) => {
                      const active = selectedChoices.includes(choice);
                      return (
                        <button
                          key={choice}
                          type="button"
                          onClick={() => toggleChoice(choice)}
                          aria-pressed={active}
                          className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#eaf2ff] text-[#154de0] border-[#527dfc] font-bold'
                              : 'bg-white text-[#43516a] border-[#d8dfe9] hover:border-[#9fb8ff]'
                          }`}
                        >
                          {choice}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {selectedChoices.includes('기타 가전') && (
                  <label className="block space-y-1.5">
                    <span className="text-[13.5px] font-bold text-[#121c2c]">
                      찾으시는 가전 또는 모델명 <span className="text-[12px] font-normal text-[#64748b]">(선택)</span>
                    </span>
                    <input
                      type="text"
                      value={customModel}
                      onChange={(e) => setCustomModel(e.target.value)}
                      maxLength={50}
                      placeholder="예) 김치냉장고"
                      className="w-full px-3.5 py-2.5 rounded-[11px] border border-[#d5ddea] text-[14px] outline-none focus:border-[#1759f7]"
                    />
                  </label>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-[0.9fr_1.3fr] gap-3">
                  <label className="block space-y-1.5">
                    <span className="text-[13.5px] font-bold text-[#121c2c]">이름</span>
                    <input
                      type="text"
                      required
                      maxLength={20}
                      value={name}
                      onChange={(e) => {
                        adFunnel.trackStart();
                        setName(e.target.value);
                      }}
                      placeholder="홍길동"
                      className="w-full px-3.5 py-2.5 rounded-[11px] border border-[#d5ddea] text-[14px] outline-none focus:border-[#1759f7]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-[13.5px] font-bold text-[#121c2c]">휴대폰 번호</span>
                    <input
                      type="tel"
                      required
                      inputMode="numeric"
                      maxLength={13}
                      value={phone}
                      onChange={(e) => {
                        adFunnel.trackStart();
                        setPhone(formatPhoneNumber(e.target.value));
                      }}
                      placeholder="010-0000-0000"
                      className="w-full px-3.5 py-2.5 rounded-[11px] border border-[#d5ddea] text-[14px] outline-none focus:border-[#1759f7] tabular-nums"
                    />
                  </label>
                </div>

                <div className="rounded-[12px] bg-[#f4f7fb] p-3.5 text-[12.5px] text-[#465873] leading-relaxed break-keep">
                  <b className="block text-[#263750] mb-0.5">할인 조건</b>
                  결합 할인은 가전구독과 효원상조를 함께 신청하고 유지해야 합니다. 상조 1구좌는 1~48회 월 5,000원, 49~200회 회당 28,000원으로 총 4,496,000원입니다. 가전 구독료는 별도입니다. 단독 구독 혜택과 제휴상품은 상담 시 안내합니다.
                </div>

                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2 text-[13px]">
                    <label className="flex items-start gap-2 cursor-pointer text-[#1e293b] font-medium">
                      <input
                        type="checkbox"
                        checked={agreed}
                        onChange={(e) => {
                          adFunnel.trackStart();
                          setAgreed(e.target.checked);
                        }}
                        className="mt-0.5 w-4 h-4 accent-[#1759f7] shrink-0"
                      />
                      <span>[필수] 상담 안내를 위한 개인정보 수집·이용 동의</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (!privacyExpanded) adFunnel.trackTerms();
                        setPrivacyExpanded((v) => !v);
                      }}
                      className="text-[12.5px] text-[#475c77] underline underline-offset-2 shrink-0 cursor-pointer"
                    >
                      {privacyExpanded ? '접기' : '보기'}
                    </button>
                  </div>
                  {privacyExpanded && (
                    <p className="rounded-[10px] bg-[#f4f7fb] p-3 text-[12px] text-[#465873] leading-relaxed break-keep">
                      LG전자구독 공식총판 상담 담당처가 신청자의 이름, 휴대폰 번호, 선택 가전 및 입력한 모델명을 상담 및 할인가 안내에 사용합니다. 상담 종료 시 파기하며 동의하지 않으면 신청할 수 없습니다.
                    </p>
                  )}
                </div>

                {submitError && (
                  <p className="text-[13px] font-semibold text-[#b22126]" role="alert">
                    {submitError}
                  </p>
                )}

                <button type="submit" disabled={submitting} className="lgsp-btn w-full">
                  <Mail className="w-5 h-5" />
                  {submitting ? '접수 중…' : '상담 신청하고 문자로 링크 받기'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Standard Privacy Modal for Footer */}
      <PrivacyModal
        isOpen={isPrivacyModalOpen}
        onClose={() => setIsPrivacyModalOpen(false)}
      />
    </div>
  );
}
