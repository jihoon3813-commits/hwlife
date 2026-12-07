import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import {
  Sparkles,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  PhoneCall,
  MessageSquare,
  LayoutList,
  Table2,
  ShieldCheck,
  Tag,
  X,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { formatPhoneNumber } from '../utils/phone';

interface LgComparePageProps {
  shortId: string;
}

function formatWon(n: number): string {
  if (!n || isNaN(n)) return '0';
  return Math.round(n).toLocaleString('ko-KR');
}

function calcDiscountRate(regular: number, discount: number): number {
  if (!regular || regular <= 0 || !discount || discount >= regular) return 0;
  return Math.round(((regular - discount) / regular) * 100);
}

export default function LgComparePage({ shortId }: LgComparePageProps) {
  const comparison = useQuery(api.lgComparisons.getByShortId, shortId ? { shortId } : 'skip');
  const settings = useQuery(api.settings.get);
  const channels = useQuery(api.channels.get);
  const incrementViewCount = useMutation(api.lgComparisons.incrementViewCount);
  const createInquiry = useMutation(api.inquiries.create);

  const [period, setPeriod] = useState<'5년' | '6년'>('6년');
  const [viewMode, setViewMode] = useState<'card' | 'table'>('card');
  const [selectedCareMap, setSelectedCareMap] = useState<Record<string, number>>({});
  const [expandedSpecs, setExpandedSpecs] = useState<Record<string, boolean>>({});
  const hasIncrementedView = useRef(false);

  // Consultation Modal state
  const [consultProduct, setConsultProduct] = useState<any | null>(null);
  const [isConsultOpen, setIsConsultOpen] = useState(false);
  const [consultName, setConsultName] = useState('');
  const [consultPhone, setConsultPhone] = useState('');
  const [consultMemo, setConsultMemo] = useState('');
  const [isSubmittingConsult, setIsSubmittingConsult] = useState(false);
  const [consultSuccess, setConsultSuccess] = useState(false);

  useEffect(() => {
    if (comparison && !hasIncrementedView.current) {
      hasIncrementedView.current = true;
      incrementViewCount({ shortId }).catch(() => {});
      if (comparison.defaultPeriod === '5년' || comparison.defaultPeriod === '6년') {
        setPeriod(comparison.defaultPeriod);
      }
      if (comparison.customerName) setConsultName(comparison.customerName);
      if (comparison.customerPhone) setConsultPhone(formatPhoneNumber(comparison.customerPhone));
    }
  }, [comparison, shortId, incrementViewCount]);

  const monthsCount = period === '5년' ? 60 : 72;

  const contactDigits = useMemo(() => {
    const ch = comparison?.channelId
      ? (channels || []).find((c: any) => c.subdomain === comparison.channelId)
      : undefined;
    const raw = ch?.managerContact || ch?.phone || (settings as any)?.sms?.sender || '1588-8873';
    return String(raw).replace(/[^\d]/g, '') || '15888873';
  }, [comparison?.channelId, channels, settings]);

  const telHref = `tel:${contactDigits}`;

  const buildSmsHref = (prod?: any, careLabel?: string, disc?: number) => {
    const body = prod
      ? `[LG구독 문의] ${prod.name} (${prod.model})\n· 조건: ${careLabel || prod.careService} / ${period} (${monthsCount}개월)\n· 할인가: 월 ${formatWon(disc ?? 0)}원\n상담 문의드립니다.`
      : `[LG구독 문의] ${comparison?.title || 'LG 가전구독 비교표'} 보고 상담 문의드립니다.`;
    return `sms:${contactDigits}?body=${encodeURIComponent(body)}`;
  };

  const getProductPricing = (prod: any) => {
    const careIdx = selectedCareMap[prod.id];
    const hasCareOpts = Array.isArray(prod.careOptions) && prod.careOptions.length > 0;
    const activeOpt = hasCareOpts && careIdx !== undefined ? prod.careOptions[careIdx] : null;

    const reg = activeOpt
      ? period === '5년'
        ? activeOpt.p5Base
        : activeOpt.p6Base
      : period === '5년'
        ? prod.regularPrice5Year
        : prod.regularPrice6Year;

    const disc = activeOpt
      ? period === '5년'
        ? activeOpt.p5Discount
        : activeOpt.p6Discount
      : period === '5년'
        ? prod.discountPrice5Year
        : prod.discountPrice6Year;

    const careLabel = activeOpt ? `${activeOpt.type} (${activeOpt.cycle})` : prod.careService;
    const rate = calcDiscountRate(reg, disc);
    const monthlySave = Math.max(0, (reg || 0) - (disc || 0));
    const totalSave = monthlySave * monthsCount;

    return { reg, disc, careLabel, rate, monthlySave, totalSave };
  };

  // Unique spec names for side-by-side comparison table
  const allSpecNames = useMemo(() => {
    if (!comparison?.products) return [];
    const set = new Set<string>();
    for (const p of comparison.products) {
      for (const s of p.specifications || []) {
        if (s.name?.trim()) set.add(s.name.trim());
      }
    }
    return Array.from(set).slice(0, 12);
  }, [comparison]);

  const handleOpenConsult = (prod?: any) => {
    setConsultProduct(prod || null);
    setConsultSuccess(false);
    setIsConsultOpen(true);
  };

  const handleSubmitConsult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consultName.trim() || consultPhone.replace(/\D/g, '').length < 10) {
      alert('성함과 연락처를 정확히 입력해 주세요.');
      return;
    }
    setIsSubmittingConsult(true);
    try {
      const prodSummary = consultProduct
        ? `${consultProduct.name} (${consultProduct.model}) · ${period}`
        : `${comparison?.title || 'LG구독 비교표'} 전체 문의 (${period})`;

      await createInquiry({
        name: consultName.trim(),
        phone: formatPhoneNumber(consultPhone),
        productName: prodSummary,
        channelId: comparison?.channelId || '본사',
        trafficChannel: 'lg_compare',
        trafficLabel: 'LG구독 비교표',
        message: `[LG구독 비교표 상담신청]\n비교표: ${comparison?.title}\n선택상품: ${prodSummary}\n메모: ${consultMemo.trim() || '없음'}`,
      });
      setConsultSuccess(true);
    } catch (err) {
      alert('상담 신청 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setIsSubmittingConsult(false);
    }
  };

  if (comparison === undefined) {
    return (
      <div className="min-h-screen bg-[#f4f4f6] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-9 h-9 border-3 border-[#A50034] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-[13px] font-semibold text-neutral-600">맞춤 비교표를 불러오는 중입니다...</p>
        </div>
      </div>
    );
  }

  if (comparison === null) {
    return (
      <div className="min-h-screen bg-[#f4f4f6] flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white rounded-3xl p-8 text-center shadow-sm border border-neutral-200">
          <div className="w-12 h-12 rounded-2xl bg-neutral-100 text-neutral-500 flex items-center justify-center mx-auto mb-4">
            <Tag className="w-6 h-6" />
          </div>
          <h1 className="text-[17px] font-bold text-neutral-900 mb-2">비교표를 찾을 수 없습니다</h1>
          <p className="text-[13px] text-neutral-500 leading-relaxed">
            링크가 만료되었거나 삭제된 비교표입니다.
            <br />
            담당자에게 새로운 비교표 링크를 요청해 주세요.
          </p>
        </div>
      </div>
    );
  }

  const maxDiscountRate = Math.max(
    0,
    ...comparison.products.map((p: any) => getProductPricing(p).rate)
  );

  return (
    <div className="min-h-screen bg-[#ebecef] flex justify-center">
      <div className="w-full max-w-[480px] min-h-screen bg-[#f7f7f9] shadow-xl flex flex-col pb-24 relative">
        {/* Top Hero Header */}
        <header className="bg-gradient-to-br from-[#1d191e] via-[#2c1922] to-[#4a1428] text-white px-5 pt-7 pb-6 rounded-b-md shadow-md">
          <div className="flex items-center justify-between mb-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-sm text-[11px] font-bold tracking-tight text-rose-100">
              <Sparkles className="w-3 h-3 text-rose-300" />
              LG전자 × 효원상조 공식 가전구독
            </span>
            <span className="text-[11px] font-semibold text-white/70">
              총 {comparison.products.length}개 제품
            </span>
          </div>

          <h1 className="text-[20px] font-extrabold leading-snug tracking-tight">
            {comparison.title}
          </h1>

          {comparison.greeting && (
            <p className="mt-2.5 text-[12.5px] leading-relaxed text-white/80">
              {comparison.greeting}
            </p>
          )}

          <div className="mt-4 flex items-center gap-2 flex-wrap">
            <div className="px-3 py-1.5 rounded bg-white/10 text-[11.5px] font-semibold flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              <span>LG 공식 기사 무료배송·설치</span>
            </div>
            {maxDiscountRate > 0 && (
              <div className="px-3 py-1.5 rounded bg-[#A50034] text-[11.5px] font-bold">
                결합 시 최대 {maxDiscountRate}% 할인
              </div>
            )}
          </div>
        </header>

        {/* Sticky Period & View Mode Bar */}
        <div className="sticky top-0 z-30 bg-[#f7f7f9]/95 backdrop-blur-md px-4 py-3 border-b border-neutral-200/70 space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5 bg-neutral-200/80 p-1 rounded-md">
            {(['6년', '5년'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`py-2 rounded text-[13px] font-extrabold transition-all cursor-pointer ${
                  period === p
                    ? 'bg-white text-[#A50034] shadow-sm'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {p} 구독 ({p === '6년' ? '72개월' : '60개월'})
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-neutral-500">
              * 부가세 포함 · 제휴카드 추가할인 별도
            </span>
            <div className="inline-flex bg-white border border-neutral-200 rounded p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('card')}
                className={`px-2.5 py-1 rounded-sm text-[11.5px] font-bold flex items-center gap-1 cursor-pointer ${
                  viewMode === 'card' ? 'bg-neutral-900 text-white' : 'text-neutral-600'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                카드형
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1 rounded-sm text-[11.5px] font-bold flex items-center gap-1 cursor-pointer ${
                  viewMode === 'table' ? 'bg-neutral-900 text-white' : 'text-neutral-600'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                한눈에 비교
              </button>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <main className="px-4 pt-4 space-y-4 flex-1">
          {viewMode === 'card' ? (
            comparison.products.map((prod: any, idx: number) => {
              const { reg, disc, careLabel, rate, monthlySave, totalSave } = getProductPricing(prod);
              const specs = prod.specifications || [];
              const isSpecOpen = expandedSpecs[prod.id] ?? false;
              const visibleSpecs = isSpecOpen ? specs : specs.slice(0, 4);
              const hasCareOpts = Array.isArray(prod.careOptions) && prod.careOptions.length > 1;

              return (
                <article
                  key={prod.id}
                  className="bg-white rounded-md border border-neutral-200/80 shadow-sm overflow-hidden"
                >
                  {/* Card Top Bar */}
                  <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="w-6 h-6 rounded-full bg-neutral-900 text-white text-[11px] font-extrabold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      {prod.category && (
                        <span className="px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600 text-[11px] font-bold">
                          {prod.category}
                        </span>
                      )}
                      {prod.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-[#A50034] text-white text-[11px] font-extrabold">
                          {prod.badge}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-neutral-400 font-semibold">
                      {prod.model}
                    </span>
                  </div>

                  {/* Thumbnail */}
                  <div className="px-4 py-2">
                    <div className="bg-[#f8f9fb] rounded-md p-4 flex items-center justify-center h-48 relative">
                      {prod.thumbnail ? (
                        <img
                          src={prod.thumbnail}
                          alt={prod.name}
                          className="max-h-40 w-auto object-contain drop-shadow-sm"
                        />
                      ) : (
                        <div className="text-neutral-300 text-[13px] font-semibold">이미지 준비중</div>
                      )}
                      {rate > 0 && (
                        <div className="absolute top-3 right-3 px-2.5 py-1 rounded bg-[#A50034] text-white text-[11.5px] font-extrabold shadow-sm">
                          {rate}% 할인
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Title & Comment */}
                  <div className="px-4 pt-1 pb-3">
                    <h2 className="text-[16.5px] font-extrabold text-neutral-900 leading-snug">
                      {prod.name}
                    </h2>
                    {prod.comment && (
                      <div className="mt-2 px-3 py-2 rounded bg-amber-50/80 border border-amber-200/70 text-[12px] font-medium text-amber-900">
                        💡 {prod.comment}
                      </div>
                    )}
                  </div>

                  {/* Care Service Section */}
                  <div className="px-4 pb-3">
                    <div className="text-[11px] font-bold text-neutral-400 mb-1.5">
                      케어서비스 · 구독조건
                    </div>
                    {hasCareOpts ? (
                      <div className="flex flex-wrap gap-1.5">
                        {prod.careOptions.map((opt: any, oIdx: number) => {
                          const isSelected = (selectedCareMap[prod.id] ?? 0) === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() =>
                                setSelectedCareMap((prev) => ({ ...prev, [prod.id]: oIdx }))
                              }
                              className={`px-2.5 py-1.5 rounded text-[11.5px] font-bold border transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-neutral-900 text-white border-neutral-900'
                                  : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100'
                              }`}
                            >
                              {opt.type} ({opt.cycle})
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-neutral-100 text-neutral-800 text-[12px] font-bold">
                        <Check className="w-3.5 h-3.5 text-[#A50034]" />
                        <span>
                          {careLabel} · {period} ({monthsCount}개월)
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Price Comparison Box */}
                  <div className="mx-4 mb-4 p-4 rounded-md bg-gradient-to-br from-[#fdf8f9] to-[#f9f1f4] border border-[#f2dce2]">
                    <div className="flex items-center justify-between text-[12.5px] text-neutral-500">
                      <span>LG 공식몰 정가</span>
                      <span className="line-through font-semibold">월 {formatWon(reg)}원</span>
                    </div>

                    <div className="mt-1.5 flex items-baseline justify-between">
                      <span className="text-[13px] font-bold text-neutral-800">효원 결합 할인가</span>
                      <div className="flex items-baseline gap-1">
                        <span className="text-[13px] font-bold text-[#A50034]">월</span>
                        <span className="text-[24px] font-black text-[#A50034] tracking-tight">
                          {formatWon(disc)}
                        </span>
                        <span className="text-[13px] font-bold text-[#A50034]">원</span>
                      </div>
                    </div>

                    {monthlySave > 0 && (
                      <div className="mt-2.5 pt-2.5 border-t border-[#f0d5dd] flex items-center justify-between text-[11.5px]">
                        <span className="font-semibold text-neutral-600">
                          매월 {formatWon(monthlySave)}원 절약
                        </span>
                        <span className="font-extrabold text-[#A50034]">
                          {period} 총 {formatWon(totalSave)}원 혜택!
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Specifications */}
                  {specs.length > 0 && (
                    <div className="px-4 pb-4">
                      <div className="text-[11px] font-bold text-neutral-400 mb-2">주요 스펙</div>
                      <div className="bg-[#f8f9fb] rounded-md divide-y divide-neutral-200/60 overflow-hidden">
                        {visibleSpecs.map((s: any, sIdx: number) => (
                          <div
                            key={sIdx}
                            className="px-3.5 py-2 flex items-start justify-between gap-3 text-[12px]"
                          >
                            <span className="text-neutral-500 font-medium shrink-0">{s.name}</span>
                            <span className="text-neutral-800 font-semibold text-right break-keep">
                              {s.value}
                            </span>
                          </div>
                        ))}
                      </div>
                      {specs.length > 4 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSpecs((prev) => ({ ...prev, [prod.id]: !isSpecOpen }))
                          }
                          className="mt-2 w-full py-1.5 text-[11.5px] font-bold text-neutral-500 hover:text-neutral-800 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          {isSpecOpen ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" /> 스펙 접기
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" /> 상세 스펙 전체보기 ({specs.length}개)
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Card Actions */}
                  <div className="px-4 pb-4 space-y-2">
                    <div className="flex items-stretch gap-1.5">
                      <div className="px-2.5 py-1.5 rounded bg-[#f8f5f6] border border-[#ebd8de] flex flex-col justify-center min-w-[104px]">
                        <span className="text-[10px] font-bold text-neutral-500 leading-tight">
                          필수가입 상조(1구좌)
                        </span>
                        <span className="text-[12px] font-extrabold text-[#A50034] leading-tight mt-0.5">
                          월 5,000원<span className="text-[10px] font-semibold text-neutral-500"> (1~48회)</span>
                        </span>
                      </div>
                      <a
                        href={telHref}
                        className="flex-1 py-2.5 rounded bg-neutral-900 hover:bg-neutral-800 text-white text-[12.5px] font-bold flex items-center justify-center gap-1"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>전화걸기</span>
                      </a>
                      <a
                        href={buildSmsHref(prod, careLabel, disc)}
                        className="flex-1 py-2.5 rounded bg-[#A50034] hover:bg-[#8a002b] text-white text-[12.5px] font-bold flex items-center justify-center gap-1"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>문자보내기</span>
                      </a>
                    </div>
                    {prod.refUrl && (
                      <a
                        href={prod.refUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2 rounded border border-neutral-200 text-neutral-600 text-[12px] font-bold flex items-center justify-center gap-1 hover:bg-neutral-50"
                      >
                        <span>LG 공홈 상세 스펙 보기</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </article>
              );
            })
          ) : (
            /* Side-by-Side Comparison Table View */
            <div className="bg-white rounded-md border border-neutral-200/80 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-neutral-200">
                      <th className="sticky left-0 z-10 bg-[#f8f9fb] p-3 text-[11.5px] font-bold text-neutral-500 min-w-[92px] border-r border-neutral-200">
                        비교 항목
                      </th>
                      {comparison.products.map((prod: any) => (
                        <th key={prod.id} className="p-3 min-w-[165px] align-top bg-white">
                          <div className="flex flex-col items-center text-center">
                            {prod.badge && (
                              <span className="mb-1 px-2 py-0.5 rounded-full bg-[#A50034] text-white text-[10px] font-extrabold">
                                {prod.badge}
                              </span>
                            )}
                            <div className="w-20 h-20 rounded-xl bg-[#f8f9fb] p-2 flex items-center justify-center mb-2">
                              {prod.thumbnail ? (
                                <img
                                  src={prod.thumbnail}
                                  alt={prod.name}
                                  className="max-h-16 w-auto object-contain"
                                />
                              ) : (
                                <span className="text-[10px] text-neutral-400">이미지</span>
                              )}
                            </div>
                            <p className="text-[12.5px] font-extrabold text-neutral-900 line-clamp-2 leading-tight">
                              {prod.name}
                            </p>
                            <span className="text-[10.5px] font-mono text-neutral-400 mt-0.5">
                              {prod.model}
                            </span>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 text-[12px]">
                    <tr>
                      <td className="sticky left-0 z-10 bg-[#f8f9fb] p-3 font-bold text-neutral-600 border-r border-neutral-200">
                        케어서비스
                      </td>
                      {comparison.products.map((prod: any) => {
                        const { careLabel } = getProductPricing(prod);
                        return (
                          <td key={prod.id} className="p-3 text-center font-semibold text-neutral-800">
                            {careLabel}
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <td className="sticky left-0 z-10 bg-[#f8f9fb] p-3 font-bold text-neutral-600 border-r border-neutral-200">
                        공홈 정가
                      </td>
                      {comparison.products.map((prod: any) => {
                        const { reg } = getProductPricing(prod);
                        return (
                          <td key={prod.id} className="p-3 text-center text-neutral-400 line-through">
                            월 {formatWon(reg)}원
                          </td>
                        );
                      })}
                    </tr>
                    <tr className="bg-[#fdf8f9]">
                      <td className="sticky left-0 z-10 bg-[#f9eff2] p-3 font-extrabold text-[#A50034] border-r border-neutral-200">
                        결합 할인가
                      </td>
                      {comparison.products.map((prod: any) => {
                        const { disc, rate } = getProductPricing(prod);
                        return (
                          <td key={prod.id} className="p-3 text-center">
                            <div className="text-[14.5px] font-black text-[#A50034]">
                              월 {formatWon(disc)}원
                            </div>
                            {rate > 0 && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-[#A50034] text-white text-[10px] font-bold">
                                {rate}% 할인
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <td className="sticky left-0 z-10 bg-[#f8f9fb] p-3 font-bold text-neutral-600 border-r border-neutral-200">
                        총 절약액
                      </td>
                      {comparison.products.map((prod: any) => {
                        const { totalSave } = getProductPricing(prod);
                        return (
                          <td key={prod.id} className="p-3 text-center font-extrabold text-emerald-700">
                            {formatWon(totalSave)}원
                          </td>
                        );
                      })}
                    </tr>
                    {allSpecNames.map((specName) => (
                      <tr key={specName}>
                        <td className="sticky left-0 z-10 bg-[#f8f9fb] p-3 font-semibold text-neutral-500 border-r border-neutral-200">
                          {specName}
                        </td>
                        {comparison.products.map((prod: any) => {
                          const found = (prod.specifications || []).find(
                            (s: any) => s.name?.trim() === specName
                          );
                          return (
                            <td key={prod.id} className="p-3 text-center text-neutral-700">
                              {found?.value || '-'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    <tr>
                      <td className="sticky left-0 z-10 bg-[#f8f9fb] p-3 font-bold text-neutral-600 border-r border-neutral-200">
                        전화 / 문자
                      </td>
                      {comparison.products.map((prod: any) => {
                        const { careLabel, disc } = getProductPricing(prod);
                        return (
                          <td key={prod.id} className="p-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <a
                                href={telHref}
                                className="px-2.5 py-1.5 rounded-lg bg-neutral-900 text-white text-[11px] font-bold inline-flex items-center gap-1"
                              >
                                <PhoneCall className="w-3 h-3" />
                                전화
                              </a>
                              <a
                                href={buildSmsHref(prod, careLabel, disc)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#A50034] text-white text-[11px] font-bold inline-flex items-center gap-1"
                              >
                                <MessageSquare className="w-3 h-3" />
                                문자
                              </a>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>

        {/* Bottom Sticky CTA */}
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-40 p-2.5 bg-white/95 backdrop-blur-md border-t border-neutral-200">
          <div className="flex items-stretch gap-1.5">
            <div className="px-2.5 py-1.5 rounded bg-[#f8f5f6] border border-[#ebd8de] flex flex-col justify-center shrink-0">
              <span className="text-[10px] font-bold text-neutral-500 leading-tight">
                필수가입 상조(1구좌)
              </span>
              <span className="text-[12.5px] font-black text-[#A50034] leading-tight mt-0.5">
                월 5,000원~
              </span>
              <span className="text-[9.5px] text-neutral-500 leading-tight">
                1~48회 5천·이후 2.8만
              </span>
            </div>
            <a
              href={telHref}
              className="flex-1 py-3 rounded bg-neutral-900 hover:bg-neutral-800 text-white text-[13.5px] font-extrabold shadow-sm flex items-center justify-center gap-1.5"
            >
              <PhoneCall className="w-4 h-4" />
              <span>전화걸기</span>
            </a>
            <a
              href={buildSmsHref()}
              className="flex-1 py-3 rounded bg-[#A50034] hover:bg-[#8a002b] text-white text-[13.5px] font-extrabold shadow-sm flex items-center justify-center gap-1.5"
            >
              <MessageSquare className="w-4 h-4" />
              <span>문자보내기</span>
            </a>
          </div>
        </div>

        {/* Consultation Request Modal */}
        {isConsultOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center">
            <div className="bg-white w-full max-w-[480px] rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[16px] font-extrabold text-neutral-900">
                  {consultProduct ? `[${consultProduct.model}] 상담 신청` : 'LG 가전구독 맞춤 상담 신청'}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsConsultOpen(false)}
                  className="p-1 text-neutral-400 hover:text-neutral-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {consultSuccess ? (
                <div className="py-8 text-center space-y-3">
                  <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
                  <p className="text-[16px] font-extrabold text-neutral-900">상담 신청이 완료되었습니다!</p>
                  <p className="text-[13px] text-neutral-500">
                    담당자가 확인 후 빠르게 연락드리겠습니다.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsConsultOpen(false)}
                    className="mt-4 w-full py-3 rounded-2xl bg-neutral-900 text-white text-[13.5px] font-bold"
                  >
                    닫기
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitConsult} className="space-y-3">
                  <div>
                    <label className="block text-[11.5px] font-bold text-neutral-600 mb-1">성함 *</label>
                    <input
                      type="text"
                      required
                      value={consultName}
                      onChange={(e) => setConsultName(e.target.value)}
                      placeholder="성함을 입력해 주세요"
                      className="w-full px-3.5 py-2.5 text-[13.5px] border border-neutral-200 rounded-xl focus:outline-none focus:border-[#A50034]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-bold text-neutral-600 mb-1">연락처 *</label>
                    <input
                      type="tel"
                      required
                      value={consultPhone}
                      onChange={(e) => setConsultPhone(formatPhoneNumber(e.target.value))}
                      placeholder="010-0000-0000"
                      className="w-full px-3.5 py-2.5 text-[13.5px] border border-neutral-200 rounded-xl focus:outline-none focus:border-[#A50034]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-bold text-neutral-600 mb-1">
                      문의사항 / 희망 색상 등 (선택)
                    </label>
                    <textarea
                      rows={2}
                      value={consultMemo}
                      onChange={(e) => setConsultMemo(e.target.value)}
                      placeholder="궁금한 점이나 원하시는 조건을 남겨주세요"
                      className="w-full px-3.5 py-2 text-[13px] border border-neutral-200 rounded-xl focus:outline-none focus:border-[#A50034] resize-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmittingConsult}
                    className="w-full py-3.5 rounded-2xl bg-[#A50034] hover:bg-[#8a002b] text-white text-[14px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isSubmittingConsult ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <span>무료 상담 신청하기</span>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
