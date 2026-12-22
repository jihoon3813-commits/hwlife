import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery, useMutation, useConvex } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { useTrackVisit } from '../hooks/useTrackVisit';
import { getInquiryAttribution } from '../utils/attribution';
import { formatPhoneNumber } from '../utils/phone';
import SEO from '../components/SEO';
import PrivacyModal from '../components/PrivacyModal';
import { X, CheckCircle2 } from 'lucide-react';

interface LgPlusPageProps {
  channelSubdomain?: string;
  landingPath?: string;
  variant?: 'lgplus' | 'package60';
}

export default function LgPlusPage({
  channelSubdomain,
  landingPath = '/lgplus',
  variant = 'lgplus',
}: LgPlusPageProps) {
  const isPackage60 = variant === 'package60';
  useTrackVisit(channelSubdomain, landingPath);

  const channel = useQuery(
    api.channels.getBySubdomain,
    channelSubdomain ? { subdomain: channelSubdomain } : 'skip'
  );
  const convex = useConvex();
  const createInquiry = useMutation(api.inquiries.create);
  const recommendations = useQuery(api.settings.getLgplusRecommendations);
  const officialCatalog = useQuery(api.lgOfficialCatalog.getMemberCatalog, {});
  const iframeRef = useRef<HTMLIFrameElement>(null);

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

  const handleIframeLoad = useCallback(() => {
    postRecommendations();
    postOfficialCatalog();
  }, [postRecommendations, postOfficialCatalog]);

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
  }, [convex, postRecommendations, postOfficialCatalog]);

  useEffect(() => {
    postRecommendations();
  }, [postRecommendations]);

  useEffect(() => {
    postOfficialCatalog();
  }, [postOfficialCatalog]);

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
      const productLabel = isPackage60 ? '해피효원 스페셜299(new)' : '해피효원 스페셜299(1+1)';
      const consultDetails = [
        `[${productLabel}] 관심상품: ${interestSummary}`,
        `LG가전구독 매월 특별할인(구독기간 내내) 상담 희망여부: ${lgSubscribeConsult}`,
        `상담 희망시간: ${callTime}`,
        `유입경로: ${landingPath}`,
      ].join(' | ');

      await createInquiry({
        name: name.trim(),
        phone: phone.trim(),
        productName: productLabel,
        appliance: interestSummary,
        lgSubscribeConsult,
        channelId: channel?.subdomain || channelSubdomain || undefined,
        message: consultDetails,
        source: isPackage60 ? 'package60' : 'lgplus',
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
          isPackage60
            ? '해피효원 스페셜299 | 가전은 지금, 혜택은 더 크게'
            : '해피효원 스페셜299(1+1) | 가전은 지금, 돌봄은 든든하게'
        }
        description={
          isPackage60
            ? '해피효원라이프 스페셜299의 결합 가전과 라이프서비스, LG가전 구독료 매월 특별할인(구독기간 내내) 혜택을 확인하세요.'
            : '해피효원라이프 스페셜299의 결합 가전과 라이프서비스, LG가전 구독료 매월 특별할인(구독기간 내내), 리본케어 간병플러스 3 혜택을 확인하세요.'
        }
        image="/lgplus/assets/hero-home.webp"
      />

      <iframe
        ref={iframeRef}
        onLoad={handleIframeLoad}
        src={isPackage60 ? '/lgplus/package60.html' : '/lgplus/landing.html'}
        title={isPackage60 ? '해피효원 스페셜299 가전결합' : '해피효원 스페셜299(1+1)'}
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
                  <div>• LG가전구독 특별할인 상담: {lgSubscribeConsult}</div>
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
                  {isPackage60 ? '해피효원 스페셜299 가전결합 상담' : '해피효원 스페셜299(1+1) 상담'}
                </h3>
                <p className="text-[12px] text-[#5c6d66] mb-5">
                  {isPackage60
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
