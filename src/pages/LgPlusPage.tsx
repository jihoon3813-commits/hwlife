import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useQuery, useMutation, useConvex } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { useTrackVisit } from '../hooks/useTrackVisit';
import { getInquiryAttribution } from '../utils/attribution';
import { formatPhoneNumber } from '../utils/phone';
import SEO from '../components/SEO';
import PrivacyModal from '../components/PrivacyModal';
import { X, CheckCircle2 } from 'lucide-react';

const PKG_ACCOUNT_PRICING: Record<
  1 | 2 | 3 | 4,
  { monthly: number; rental: number; dues: number; total: number }
> = {
  1: { monthly: 29900, rental: 26910, dues: 2990, total: 5980000 },
  2: { monthly: 59800, rental: 53820, dues: 5980, total: 11960000 },
  3: { monthly: 89700, rental: 80730, dues: 8970, total: 17940000 },
  4: { monthly: 119600, rental: 107640, dues: 11960, total: 23920000 },
};

const PLAN_ID_TO_ACCOUNT_NUM: Record<number, 1 | 2 | 3 | 4> = {
  5: 1,
  6: 2,
  7: 3,
  8: 4,
};

function normalizePackageCategory(product: { category?: string; name?: string }): string {
  const cat = String(product.category || '').trim();
  const name = String(product.name || '').trim();
  const combined = `${cat} ${name}`;

  if (/김치냉장고|김치\s*플러스|김치톡톡/.test(combined)) return '김치냉장고';
  if (/냉장고/.test(combined)) return '냉장고';
  if (/워시타워|워시콤보|세탁건조|세건세트/.test(combined)) return '워시타워·세탁건조세트';
  if (/스타일러|에어드레서|의류관리|슈케어/.test(combined)) return '스타일러·의류관리';
  if (/건조기/.test(combined) && !/세탁기/.test(combined)) return '건조기';
  if (/세탁기|통돌이|드럼/.test(combined)) return '세탁기';
  if (/TV|OLED|QNED|스탠바이미|모니터|디스플레이|티비/i.test(combined)) return 'TV·디스플레이';
  if (/정수기/.test(combined)) return '정수기';
  if (/공기청정기|공청기|에어로타워|에어컨|에어케어/.test(combined)) return '공기청정기';
  if (/청소기|로봇청소기|코드제로/.test(combined)) return '청소기';
  if (/가구|침대|매트리스|소파|리클라이너/.test(combined)) return '가구';
  if (/주방가전|조리기기|식기세척기|인덕션|전기레인지|오븐|밥솥/.test(combined)) return '주방가전';
  return cat || '가전';
}

interface LgPlusPageProps {
  channelSubdomain?: string;
  landingPath?: string;
  variant?: 'lgplus' | 'package60' | 'special299';
}

export default function LgPlusPage({
  channelSubdomain,
  landingPath = '/lgplus',
  variant = 'lgplus',
}: LgPlusPageProps) {
  const isPackage60 = variant === 'package60';
  const isSpecial299 = variant === 'special299';
  const isPackageStyle = isPackage60 || isSpecial299;
  useTrackVisit(channelSubdomain, landingPath);

  const channel = useQuery(
    api.channels.getBySubdomain,
    channelSubdomain ? { subdomain: channelSubdomain } : 'skip'
  );
  const convex = useConvex();
  const createInquiry = useMutation(api.inquiries.create);
  const recommendations = useQuery(
    api.settings.getLgplusRecommendations,
    isSpecial299 ? 'skip' : {}
  );
  const officialCatalog = useQuery(
    api.lgOfficialCatalog.getMemberCatalog,
    isSpecial299 ? 'skip' : {}
  );
  const visibleProducts = useQuery(api.products.getVisibleProducts);
  const dbPlans = useQuery(api.plans.get);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const packageCatalog = useMemo(() => {
    if (!visibleProducts || !dbPlans) return null;

    const planMap = new Map<number, any>();
    const package60PlanIds = new Set<number>();
    const nonPackage60PlanIds = new Set<number>();
    (dbPlans || []).forEach((pl: any) => {
      if (typeof pl.numericId !== 'number') return;
      planMap.set(pl.numericId, pl);
      const plName = String(pl.name || '');
      const isPackage60Plan =
        plName.includes('60패키지') ||
        ((plName.includes('싱글') ||
          plName.includes('더블') ||
          plName.includes('트리플') ||
          plName.includes('쿼드')) &&
          !plName.includes('리빙144') &&
          !plName.includes('직영') &&
          pl.numericId >= 5);

      if (isPackage60Plan) {
        package60PlanIds.add(pl.numericId);
      } else {
        nonPackage60PlanIds.add(pl.numericId);
      }
    });

    // Fallback when plans haven't loaded yet
    const plan60Ids =
      package60PlanIds.size > 0 ? package60PlanIds : new Set<number>([5, 6, 7, 8]);

    const resolveAccountNum = (p: any): 1 | 2 | 3 | 4 => {
      const rawAcc = String(p.accountCount || '').replace(/\s/g, '');
      if (rawAcc.includes('1구좌') || rawAcc.includes('싱글')) return 1;
      if (rawAcc.includes('2구좌') || rawAcc.includes('더블')) return 2;
      if (rawAcc.includes('3구좌') || rawAcc.includes('트리플')) return 3;
      if (rawAcc.includes('4구좌') || rawAcc.includes('쿼드')) return 4;

      const pl = planMap.get(p.planId);
      if (pl) {
        const plAcc = String(pl.accountCount || '').replace(/\s/g, '');
        if (plAcc.includes('1구좌')) return 1;
        if (plAcc.includes('2구좌')) return 2;
        if (plAcc.includes('3구좌')) return 3;
        if (plAcc.includes('4구좌')) return 4;

        const plName = String(pl.name || '');
        if (plName.includes('싱글') || plName.includes('1구좌')) return 1;
        if (plName.includes('더블') || plName.includes('2구좌')) return 2;
        if (plName.includes('트리플') || plName.includes('3구좌')) return 3;
        if (plName.includes('쿼드') || plName.includes('4구좌')) return 4;
      }

      if (PLAN_ID_TO_ACCOUNT_NUM[p.planId]) {
        return PLAN_ID_TO_ACCOUNT_NUM[p.planId];
      }

      if (p.planId === 1) return 1;
      if (p.planId === 2) return 2;
      if (p.planId === 3) return 3;
      if (p.planId === 4) return 4;
      return 1;
    };

    const filtered = visibleProducts.filter((p: any) => {
      if (plan60Ids.has(p.planId)) return true;

      // Exclude separate direct-channel plans (e.g. 스페셜299_직영_1구좌) from package60 catalog
      // so duplicated models without labels don't shadow the 60패키지 plan items.
      const pl = planMap.get(p.planId);
      const plName = String(pl?.name || '');
      if (nonPackage60PlanIds.has(p.planId) && plName.includes('직영')) {
        return false;
      }

      if (
        Array.isArray(p.landingPages) &&
        (p.landingPages.includes('/package60') ||
          p.landingPages.includes('/special299') ||
          p.landingPages.includes('/package_up') ||
          p.landingPages.includes('/special60') ||
          p.landingPages.includes('/special_new') ||
          p.landingPages.includes(landingPath))
      ) {
        return true;
      }
      if (p.isSmartRegistered === true) return true;
      return false;
    });

    filtered.sort((a: any, b: any) => {
      const orderDiff = (a.order ?? 99999) - (b.order ?? 99999);
      if (orderDiff !== 0) return orderDiff;
      return (b._creationTime || 0) - (a._creationTime || 0);
    });

    return filtered.map((p: any) => {
      const accounts = resolveAccountNum(p);
      const pricing = PKG_ACCOUNT_PRICING[accounts];
      const primaryImage =
        p.image || (Array.isArray(p.images) && p.images[0]) || '';
      const images = Array.isArray(p.images)
        ? p.images.filter((url: unknown): url is string => typeof url === 'string' && !!url.trim())
        : [];
      const allImages = primaryImage
        ? [primaryImage, ...images.filter((url) => url !== primaryImage)]
        : images;

      return {
        id: `pkg-${p._id}`,
        name: p.name || '',
        brand: p.brand || 'LG전자',
        model: p.model || '',
        category: normalizePackageCategory(p),
        sourceCategory: p.category || '',
        tag: typeof p.tag === 'string' ? p.tag.trim() : '',
        giftText: typeof p.giftText === 'string' ? p.giftText.trim() : '',
        order: p.order,
        image: primaryImage,
        remoteImage: primaryImage,
        images: allImages,
        detailImages: Array.isArray(p.detailImages)
          ? p.detailImages.filter((url: unknown): url is string => typeof url === 'string' && !!url.trim())
          : [],
        specs: Array.isArray(p.specifications)
          ? p.specifications.map((s: any) => ({
              name: s?.name || '',
              value: s?.value || '',
            }))
          : [],
        accounts,
        monthly: pricing.monthly,
        total: pricing.total,
        rental: pricing.rental,
        dues: pricing.dues,
        url: `https://hyowon-life.com${landingPath}#appliances`,
      };
    });
  }, [visibleProducts, dbPlans, landingPath]);

  const postRecommendations = useCallback(() => {
    if (!recommendations || !iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.postMessage(
      { type: 'LGPLUS_RECOMMENDATIONS', recommendations },
      '*'
    );
  }, [recommendations]);

  const postOfficialCatalog = useCallback(() => {
    if (!officialCatalog || !iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.postMessage(
      { type: 'LGPLUS_LG_CATALOG', catalog: officialCatalog },
      '*'
    );
  }, [officialCatalog]);

  const postPackageCatalog = useCallback(() => {
    if (!packageCatalog || !iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.postMessage(
      { type: 'LGPLUS_PACKAGE_CATALOG', products: packageCatalog },
      '*'
    );
  }, [packageCatalog]);

  const handleIframeLoad = useCallback(() => {
    postRecommendations();
    postOfficialCatalog();
    postPackageCatalog();
  }, [postRecommendations, postOfficialCatalog, postPackageCatalog]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [selectedInterest, setSelectedInterest] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [lgSubscribeConsult, setLgSubscribeConsult] = useState<'네' | '아니오'>('네');
  const [callTime, setCallTime] = useState('언제나 가능');
  const [privacyAgreed, setPrivacyAgreed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'LGPLUS_OPEN_CONSULT') {
        const interestText =
          typeof event.data.interest === 'string' ? event.data.interest.trim() : '';
        setSelectedInterest(interestText);
        setIsSuccess(false);
        setIsModalOpen(true);
      } else if (event.data.type === 'LGPLUS_REQUEST_RECOMMENDATIONS') {
        postRecommendations();
      } else if (event.data.type === 'LGPLUS_REQUEST_LG_CATALOG') {
        postOfficialCatalog();
      } else if (event.data.type === 'LGPLUS_REQUEST_PACKAGE_CATALOG') {
        postPackageCatalog();
      } else if (event.data.type === 'LGPLUS_REQUEST_LG_DETAIL') {
        const groupId = typeof event.data.groupId === 'string' ? event.data.groupId : '';
        const fallbackSku =
          typeof event.data.fallbackSku === 'string' ? event.data.fallbackSku : undefined;
        if (groupId) {
          convex
            .query(api.lgOfficialCatalog.getMemberProductGroupDetail, {
              groupId,
              fallbackSku,
            })
            .then((detailRows) => {
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'LGPLUS_LG_DETAIL', groupId, detailRows },
                '*'
              );
            })
            .catch((err) => {
              console.error('Failed to load LG official product detail', err);
            });
        }
      } else if (event.data.type === 'LGPLUS_OPEN_PRIVACY') {
        setIsPrivacyOpen(true);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [convex, postRecommendations, postOfficialCatalog, postPackageCatalog]);

  useEffect(() => {
    postRecommendations();
  }, [postRecommendations]);

  useEffect(() => {
    postOfficialCatalog();
  }, [postOfficialCatalog]);

  useEffect(() => {
    postPackageCatalog();
  }, [postPackageCatalog]);

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      alert('성함을 입력해 주세요.');
      return;
    }
    if (!phone.trim() || phone.replace(/[^0-9]/g, '').length < 10) {
      alert('올바른 연락처를 입력해 주세요.');
      return;
    }
    if (!privacyAgreed) {
      alert('개인정보 수집 및 이용에 동의해 주세요.');
      return;
    }

    setIsSubmitting(true);
    try {
      const interestSummary = selectedInterest || '상담 후 결정';
      const productLabel = isSpecial299
        ? '해피효원 스페셜299'
        : isPackage60
          ? '해피효원 스페셜299(new)'
          : '해피효원 스페셜299(1+1)';
      const consultDetails = [
        `[${productLabel}] 관심상품: ${interestSummary}`,
        ...(!isSpecial299
          ? [`LG가전구독 매월 특별할인(구독기간 내내) 상담 희망여부: ${lgSubscribeConsult}`]
          : []),
        `상담 희망시간: ${callTime}`,
        `유입경로: ${landingPath}`,
      ].join(' | ');

      await createInquiry({
        name: name.trim(),
        phone: phone.trim(),
        productName: productLabel,
        appliance: interestSummary,
        ...(isSpecial299 ? {} : { lgSubscribeConsult }),
        channelId: channel?.subdomain || channelSubdomain || undefined,
        message: consultDetails,
        source: isSpecial299 ? 'special299' : isPackage60 ? 'package60' : 'lgplus',
        status: '대기',
        ...getInquiryAttribution(),
      });
      setIsSuccess(true);
    } catch (err) {
      console.error(err);
      alert('상담 신청 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full h-[100dvh] bg-[#183d32] overflow-hidden">
      <SEO
        title={
          isPackageStyle
            ? '해피효원 스페셜299 | 가전은 지금, 혜택은 더 크게'
            : '해피효원 스페셜299(1+1) | 가전은 지금, 돌봄은 든든하게'
        }
        description={
          isSpecial299
            ? '해피효원라이프 스페셜299의 결합 가전과 라이프서비스, 납입·환급 조건을 한눈에 확인하세요.'
            : isPackage60
              ? '해피효원라이프 스페셜299의 결합 가전과 라이프서비스, LG가전 구독료 매월 특별할인(구독기간 내내) 혜택을 확인하세요.'
              : '해피효원라이프 스페셜299의 결합 가전과 라이프서비스, LG가전 구독료 매월 특별할인(구독기간 내내), 리본케어 간병플러스 3 혜택을 확인하세요.'
        }
        image="/lgplus/assets/hero-home.webp"
      />

      <iframe
        ref={iframeRef}
        onLoad={handleIframeLoad}
        src={
          isSpecial299
            ? '/lgplus/special299.html'
            : isPackage60
              ? '/lgplus/package60.html'
              : '/lgplus/landing.html'
        }
        title={isPackageStyle ? '해피효원 스페셜299 가전결합' : '해피효원 스페셜299(1+1)'}
        className="w-full h-full border-0 block"
      />

      {/* Consultation Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white border border-[#dce4e0] rounded-2xl w-full max-w-[460px] p-6 md:p-8 shadow-2xl relative max-h-[90vh] overflow-y-auto text-[#15241e]">
            <button
              type="button"
              onClick={() => {
                setIsModalOpen(false);
                setIsSuccess(false);
              }}
              aria-label="상담창 닫기"
              className="absolute top-5 right-5 text-[#5c6d66] hover:text-[#15241e] p-1 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {isSuccess ? (
              <div className="text-center py-6">
                <CheckCircle2 className="w-16 h-16 text-[#183d32] mx-auto mb-4" />
                <h3 className="text-[19px] font-bold text-[#15241e] mb-2">
                  상담 신청이 완료되었습니다!
                </h3>
                <p className="text-[13px] text-[#5c6d66] leading-relaxed mb-6">
                  접수하신 내용을 바탕으로 전문 상담사가 빠른 시일 내에 연락드리겠습니다.
                </p>
                <div className="bg-[#f4f7f5] p-4 rounded-xl text-left text-[13px] text-[#15241e] mb-6 space-y-1.5">
                  <div>• 신청자: {name}</div>
                  <div>• 연락처: {phone}</div>
                  {!isSpecial299 && (
                    <div>• LG가전구독 특별할인 상담: {lgSubscribeConsult}</div>
                  )}
                  {selectedInterest && <div>• 관심 가전: {selectedInterest}</div>}
                  <div>• 희망시간: {callTime}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    setIsSuccess(false);
                  }}
                  className="w-full py-3.5 bg-[#183d32] text-white rounded-full font-bold text-[15px] cursor-pointer hover:bg-[#122f26] transition-colors"
                >
                  확인
                </button>
              </div>
            ) : (
              <div>
                <span className="text-[11px] font-bold tracking-widest text-[#183d32] uppercase">
                  HYOWON HOMECARE CONSULTATION
                </span>
                <h3 className="text-[19px] font-bold text-[#15241e] mt-1 mb-1.5">
                  {isPackageStyle ? '해피효원 스페셜299 가전결합 상담' : '해피효원 스페셜299(1+1) 상담'}
                </h3>
                <p className="text-[12px] text-[#5c6d66] mb-5">
                  {isSpecial299
                    ? '원하는 모델과 구좌별 월 납입액, 만기 환급 조건을 친절하게 안내해 드립니다.'
                    : isPackage60
                      ? '원하는 모델과 구좌별 월 납입액, LG가전 구독료 매월 특별할인(구독기간 내내) 혜택을 안내해 드립니다.'
                      : '원하는 모델과 구좌별 월 납입액, LG가전 구독료 매월 특별할인(구독기간 내내) 및 간병 혜택을 안내해 드립니다.'}
                </p>

                {selectedInterest && (
                  <div className="mb-4 p-3.5 rounded-xl bg-[#f4f7f5] border border-[#dce4e0]">
                    <div className="text-[11px] font-bold text-[#183d32] mb-1">선택한 관심 제품</div>
                    <p className="text-[13px] text-[#15241e] font-medium leading-snug">
                      {selectedInterest}
                    </p>
                  </div>
                )}

                <form onSubmit={handleSubmitInquiry} className="space-y-3.5">
                  <div>
                    <label className="block text-[13px] font-bold text-[#15241e] mb-1">
                      관심 가전 / 문의 내용
                    </label>
                    <input
                      type="text"
                      value={selectedInterest}
                      onChange={(e) => setSelectedInterest(e.target.value)}
                      placeholder="예: 삼성 냉장고 + LG 워시타워 (미입력 시 상담 후 결정)"
                      className="w-full px-3.5 py-2.5 border border-[#dce4e0] rounded-lg text-[14px] bg-white focus:outline-none focus:border-[#183d32]"
                    />
                  </div>

                  <div>
                    <label className="block text-[13px] font-bold text-[#15241e] mb-1">성함</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="성함을 입력해 주세요"
                      className="w-full px-3.5 py-2.5 border border-[#dce4e0] rounded-lg text-[14px] bg-white focus:outline-none focus:border-[#183d32]"
                    />
                  </div>

                  <div>
                    <label className="block text-[13px] font-bold text-[#15241e] mb-1">연락처</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(formatPhoneNumber(e.target.value))}
                      placeholder="010-0000-0000"
                      maxLength={13}
                      className="w-full px-3.5 py-2.5 border border-[#dce4e0] rounded-lg text-[14px] bg-white focus:outline-none focus:border-[#183d32]"
                    />
                  </div>

                  {!isSpecial299 && (
                    <div>
                      <label className="block text-[13px] font-bold text-[#15241e] mb-1.5">
                        LG가전구독 매월 특별할인(구독기간 내내) 상담 희망여부
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['네', '아니오'] as const).map((option) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setLgSubscribeConsult(option)}
                            className={`py-2.5 px-3 rounded-lg text-[14px] font-bold border transition-colors cursor-pointer ${
                              lgSubscribeConsult === option
                                ? 'bg-[#183d32] text-white border-[#183d32]'
                                : 'bg-white text-[#15241e] border-[#dce4e0] hover:bg-[#f4f7f5]'
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[13px] font-bold text-[#15241e] mb-1">
                      상담 희망 시간
                    </label>
                    <select
                      value={callTime}
                      onChange={(e) => setCallTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-[#dce4e0] rounded-lg text-[14px] bg-white focus:outline-none focus:border-[#183d32]"
                    >
                      <option value="언제나 가능">언제나 가능 (빠른 상담)</option>
                      <option value="오전 (09:00 ~ 12:00)">오전 (09:00 ~ 12:00)</option>
                      <option value="오후 (12:00 ~ 18:00)">오후 (12:00 ~ 18:00)</option>
                      <option value="저녁 (18:00 이후)">저녁 (18:00 이후)</option>
                    </select>
                  </div>

                  <div className="pt-1">
                    <label className="flex items-start gap-2 text-[12px] text-[#5c6d66] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={privacyAgreed}
                        onChange={(e) => setPrivacyAgreed(e.target.checked)}
                        className="mt-0.5 accent-[#183d32]"
                      />
                      <span>
                        [필수] 개인정보 수집 및 이용에 동의합니다.{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            setIsPrivacyOpen(true);
                          }}
                          className="underline text-[#183d32] font-semibold cursor-pointer"
                        >
                          내용 보기
                        </button>
                      </span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3.5 bg-[#183d32] hover:bg-[#122f26] disabled:opacity-60 text-white rounded-full font-bold text-[15px] shadow-md transition-colors cursor-pointer"
                  >
                    {isSubmitting ? '상담 신청 중...' : '무료 상담 신청하기'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      <PrivacyModal isOpen={isPrivacyOpen} onClose={() => setIsPrivacyOpen(false)} />
    </div>
  );
}
