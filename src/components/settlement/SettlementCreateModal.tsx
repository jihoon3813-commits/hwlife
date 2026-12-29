import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { Id } from '../../../convex/_generated/dataModel';
import {
  X,
  Plus,
  Trash2,
  Calendar,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Building2,
  Users,
} from 'lucide-react';
import {
  SettlementProductType,
  SettlementScope,
  calculateSettlementTotals,
  computeSettlementSchedule,
  getProductDisplayName,
} from '../../../convex/settlementCore';
import MoneyInput from './MoneyInput';

interface DraftItem {
  tempId: string;
  selected: boolean;
  inquiryId?: Id<'inquiries'>;
  customerName: string;
  customerPhone: string;
  channelId?: string;
  channelName: string;
  productName: string;
  applianceName: string;
  criteriaDate: string;
  accountCount: number;
  subscriptionMonths?: number;
  monthlySubscriptionFee?: number;
  totalSubscriptionFee?: number;
  commissionRate?: number;
  unitAmount?: number;
  appliedRuleName: string;
  settlementAmount: number;
  memo: string;
}

interface SettlementCreateModalProps {
  adminToken: string;
  defaultScope: SettlementScope;
  defaultProductType?: SettlementProductType;
  productRules: any[];
  partnerConfigs: any[];
  channels: any[];
  onClose: () => void;
  onCreated: (settlementId: Id<'settlements'>) => void;
}

export default function SettlementCreateModal({
  adminToken,
  defaultScope,
  defaultProductType = 'special299',
  productRules,
  partnerConfigs,
  channels,
  onClose,
  onCreated,
}: SettlementCreateModalProps) {
  const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const [scope, setScope] = useState<SettlementScope>(defaultScope);
  const [productType, setProductType] = useState<SettlementProductType>(defaultProductType);
  const [periodYear, setPeriodYear] = useState<number>(nowKst.getUTCFullYear());
  const [periodMonth, setPeriodMonth] = useState<number>(nowKst.getUTCMonth() + 1);
  const [round, setRound] = useState<1 | 2>(1);
  const [partnerSubdomain, setPartnerSubdomain] = useState<string>('');
  const [includeWithoutDate, setIncludeWithoutDate] = useState<boolean>(false);
  const [customTitle, setCustomTitle] = useState<string>('');
  const [memo, setMemo] = useState<string>('');
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [saving, setSaving] = useState(false);

  const createSettlement = useMutation(api.settlements.createSettlement);

  const selectedPartnerConfig = useMemo(
    () => partnerConfigs.find((c) => c.partnerSubdomain === partnerSubdomain),
    [partnerConfigs, partnerSubdomain]
  );

  const availablePartners = useMemo(() => {
    const map = new Map<
      string,
      { subdomain: string; name: string; configured: boolean; enabledProducts: SettlementProductType[] }
    >();
    for (const cfg of partnerConfigs) {
      map.set(cfg.partnerSubdomain, {
        subdomain: cfg.partnerSubdomain,
        name: cfg.partnerName,
        configured: true,
        enabledProducts: cfg.enabledProducts || [],
      });
    }
    for (const ch of channels) {
      if (!map.has(ch.subdomain)) {
        map.set(ch.subdomain, {
          subdomain: ch.subdomain,
          name: ch.channelName,
          configured: false,
          enabledProducts: ['special299', 'living144', 'lg_subscribe'],
        });
      }
    }
    return Array.from(map.values());
  }, [partnerConfigs, channels]);

  useEffect(() => {
    if (scope === 'partner' && !partnerSubdomain && availablePartners.length > 0) {
      const firstConfigured =
        availablePartners.find((p) => p.configured && p.enabledProducts.includes(productType)) ||
        availablePartners[0];
      if (firstConfigured) setPartnerSubdomain(firstConfigured.subdomain);
    }
  }, [scope, partnerSubdomain, availablePartners, productType]);

  const effectiveRound: 1 | 2 = productType === 'living144' ? round : 1;
  const schedule = useMemo(
    () => computeSettlementSchedule(productType, periodYear, periodMonth, effectiveRound),
    [productType, periodYear, periodMonth, effectiveRound]
  );

  const preview = useQuery(
    api.settlements.previewEligibleInquiries,
    scope === 'partner' && !partnerSubdomain
      ? 'skip'
      : {
          adminToken,
          scope,
          productType,
          periodYear,
          periodMonth,
          round: effectiveRound,
          partnerSubdomain: scope === 'partner' ? partnerSubdomain : undefined,
          includeWithoutDate,
        }
  );

  useEffect(() => {
    if (!preview) return;
    setDraftItems(
      preview.candidates.map((c, idx) => ({
        tempId: `inq-${String(c.inquiryId)}-${idx}`,
        selected: true,
        inquiryId: c.inquiryId,
        customerName: c.customerName,
        customerPhone: c.customerPhone || '',
        channelId: c.channelId,
        channelName: c.channelName || '본사',
        productName: c.productName,
        applianceName: c.applianceName,
        criteriaDate: c.criteriaDate,
        accountCount: c.accountCount,
        subscriptionMonths: c.subscriptionMonths,
        monthlySubscriptionFee: c.monthlySubscriptionFee,
        totalSubscriptionFee: c.totalSubscriptionFee,
        commissionRate: c.commissionRate,
        unitAmount: c.unitAmount,
        appliedRuleName: c.appliedRuleName,
        settlementAmount: c.settlementAmount,
        memo: '',
      }))
    );
  }, [preview]);

  const activeRule = useMemo(
    () => productRules.find((r) => r.productType === productType),
    [productRules, productType]
  );

  const vatIncluded =
    scope === 'partner'
      ? selectedPartnerConfig?.vatIncluded ?? true
      : activeRule?.vatIncluded ?? true;
  const withholdingTaxRate =
    scope === 'partner' ? selectedPartnerConfig?.withholdingTaxRate ?? 0 : 0;

  const selectedItems = useMemo(() => draftItems.filter((i) => i.selected), [draftItems]);
  const totals = useMemo(
    () =>
      calculateSettlementTotals(
        selectedItems.map((i) => i.settlementAmount),
        vatIncluded,
        withholdingTaxRate
      ),
    [selectedItems, vatIncluded, withholdingTaxRate]
  );

  const handleAddManualRow = () => {
    const defaultRate =
      scope === 'partner'
        ? selectedPartnerConfig?.lgSubscribeRatePercent ?? 5
        : activeRule?.baseRatePercent ?? 9;
    const defaultUnit =
      scope === 'partner'
        ? productType === 'special299'
          ? selectedPartnerConfig?.special299PerAccount ?? 0
          : selectedPartnerConfig?.living144BaseAmount ?? 0
        : productType === 'special299'
          ? activeRule?.baseUnitAmount ?? 480000
          : activeRule?.baseUnitAmount ?? 1950000;

    setDraftItems((prev) => [
      ...prev,
      {
        tempId: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        selected: true,
        customerName: '',
        customerPhone: '',
        channelId: scope === 'partner' ? partnerSubdomain : undefined,
        channelName:
          scope === 'partner'
            ? selectedPartnerConfig?.partnerName || partnerSubdomain || '파트너'
            : '본사',
        productName: getProductDisplayName(productType),
        applianceName: '',
        criteriaDate: schedule.periodEnd,
        accountCount: 1,
        subscriptionMonths: productType === 'lg_subscribe' ? 72 : undefined,
        monthlySubscriptionFee: productType === 'lg_subscribe' ? 0 : undefined,
        totalSubscriptionFee: productType === 'lg_subscribe' ? 0 : undefined,
        commissionRate: productType === 'lg_subscribe' ? defaultRate : undefined,
        unitAmount: productType === 'lg_subscribe' ? undefined : defaultUnit,
        appliedRuleName: '수동 등록',
        settlementAmount: productType === 'lg_subscribe' ? 0 : defaultUnit,
        memo: '',
      },
    ]);
  };

  const updateRow = (tempId: string, patch: Partial<DraftItem>) => {
    setDraftItems((prev) =>
      prev.map((row) => {
        if (row.tempId !== tempId) return row;
        const next = { ...row, ...patch };
        if (
          productType === 'lg_subscribe' &&
          ('totalSubscriptionFee' in patch ||
            'commissionRate' in patch ||
            'monthlySubscriptionFee' in patch ||
            'subscriptionMonths' in patch)
        ) {
          let totalSub = next.totalSubscriptionFee || 0;
          if ('monthlySubscriptionFee' in patch || 'subscriptionMonths' in patch) {
            totalSub = Math.round(
              (next.monthlySubscriptionFee || 0) * (next.subscriptionMonths || 72)
            );
            next.totalSubscriptionFee = totalSub;
          }
          const rate = next.commissionRate ?? 0;
          next.settlementAmount = Math.round((totalSub * rate) / 100);
          next.appliedRuleName = `총 구독료 × ${rate}%`;
        } else if (
          productType === 'special299' &&
          ('accountCount' in patch || 'unitAmount' in patch)
        ) {
          const acc = Math.max(1, next.accountCount || 1);
          const unit = next.unitAmount ?? 0;
          if (!('settlementAmount' in patch) && unit > 0) {
            next.settlementAmount = Math.round(unit * acc);
          }
        }
        return next;
      })
    );
  };

  const handleSubmit = async () => {
    if (scope === 'partner' && !partnerSubdomain) {
      alert('정산할 하위 파트너를 선택해 주세요.');
      return;
    }
    const invalidRow = selectedItems.find((i) => !i.customerName.trim());
    if (invalidRow) {
      alert('선택된 항목 중 고객명이 비어 있는 행이 있습니다. 고객명을 입력하거나 선택 해제해 주세요.');
      return;
    }

    setSaving(true);
    try {
      const partnerMeta = availablePartners.find((p) => p.subdomain === partnerSubdomain);
      const res = await createSettlement({
        adminToken,
        scope,
        productType,
        periodYear,
        periodMonth,
        round: effectiveRound,
        title: customTitle.trim() || undefined,
        partnerSubdomain: scope === 'partner' ? partnerSubdomain : undefined,
        partnerName: scope === 'partner' ? partnerMeta?.name : undefined,
        vatIncluded,
        withholdingTaxRate,
        memo: memo.trim() || undefined,
        items: selectedItems.map((i) => ({
          inquiryId: i.inquiryId,
          customerName: i.customerName.trim(),
          customerPhone: i.customerPhone.trim() || undefined,
          channelId: i.channelId,
          channelName: i.channelName,
          productName: i.productName,
          applianceName: i.applianceName.trim() || undefined,
          criteriaDate: i.criteriaDate,
          accountCount: i.accountCount,
          subscriptionMonths: i.subscriptionMonths,
          monthlySubscriptionFee: i.monthlySubscriptionFee,
          totalSubscriptionFee: i.totalSubscriptionFee,
          commissionRate: i.commissionRate,
          unitAmount: i.unitAmount,
          appliedRuleName: i.appliedRuleName,
          settlementAmount: Math.round(i.settlementAmount || 0),
          memo: i.memo.trim() || undefined,
        })),
      });
      onCreated(res.settlementId);
    } catch (err: any) {
      alert(err?.message || '정산서 생성 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const partnerProductDisabled =
    scope === 'partner' &&
    selectedPartnerConfig &&
    !selectedPartnerConfig.enabledProducts.includes(productType);

  return (
    <div className="fixed inset-0 z-[70] bg-[#0e1f1b]/50 backdrop-blur-[3px] flex items-center justify-center p-2 sm:p-3">
      <div className="bg-[#f5f6f3] rounded-[18px] border border-[#cbd6ce] shadow-[0_24px_60px_-15px_rgba(15,35,30,0.4)] w-full max-w-[1240px] h-[95vh] max-h-[96vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#193f39] text-white px-6 py-4 flex items-center justify-between shrink-0 border-b border-[#112c27]">
          <div>
            <div className="text-[10.5px] uppercase tracking-[0.16em] text-[#9eb7ac] font-bold">
              {scope === 'upstream' ? 'NEW SETTLEMENT REQUEST' : 'NEW PARTNER STATEMENT'}
            </div>
            <h2 className="text-[19px] font-extrabold tracking-tight mt-0.5">
              {scope === 'upstream' ? '원청 정산요청서 생성' : '하위 파트너 정산내역서 생성'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-[9px] text-[#b7cbc1] hover:text-white hover:bg-white/12 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 flex flex-col">
          {/* Step 1: Scope & Criteria */}
          <div className="bg-white rounded-[14px] border border-[#dfe6de] shadow-[0_1px_2px_rgba(25,63,57,0.03)] p-5 space-y-4 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="px-2 py-0.5 rounded-md bg-[#193f39] text-white text-[10.5px] font-bold tracking-wider">
                  STEP 1
                </span>
                <span className="text-[14px] font-extrabold text-[#193f39]">
                  정산 구분 및 대상 기간
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-[9px] bg-[#f1f4ef] p-1 border border-[#dfe5dd]">
                  <button
                    type="button"
                    onClick={() => setScope('upstream')}
                    className={`px-3 py-1.5 rounded-[7px] text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      scope === 'upstream'
                        ? 'bg-[#193f39] text-white shadow-sm'
                        : 'text-[#52655d] hover:text-[#193f39]'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    원청 정산요청서
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('partner')}
                    className={`px-3 py-1.5 rounded-[7px] text-[12px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      scope === 'partner'
                        ? 'bg-[#193f39] text-white shadow-sm'
                        : 'text-[#52655d] hover:text-[#193f39]'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    하위 파트너 내역서
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(['special299', 'living144', 'lg_subscribe'] as SettlementProductType[]).map(
                    (pt) => (
                      <button
                        key={pt}
                        type="button"
                        onClick={() => setProductType(pt)}
                        className={`px-3 py-1.5 rounded-[8px] text-[12px] font-bold border transition-all cursor-pointer ${
                          productType === pt
                            ? 'bg-[#edf5f0] text-[#193f39] border-[#295e52] ring-1 ring-[#295e52]/20'
                            : 'bg-white text-[#566a62] border-[#dde4dc] hover:border-[#295e52]/60'
                        }`}
                      >
                        {getProductDisplayName(pt)}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {scope === 'partner' && (
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-bold text-[#52655d] mb-1">
                    대상 하위 파트너 *
                  </label>
                  <select
                    value={partnerSubdomain}
                    onChange={(e) => setPartnerSubdomain(e.target.value)}
                    className="w-full h-9 px-3 rounded-[8px] border border-[#d4ddd6] bg-white text-[12.5px] font-semibold text-[#1f352e]"
                  >
                    <option value="">파트너 선택</option>
                    {availablePartners.map((p) => (
                      <option key={p.subdomain} value={p.subdomain}>
                        {p.name} ({p.subdomain}){p.configured ? '' : ' [미설정]'}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-[#52655d] mb-1">정산 연도</label>
                <select
                  value={periodYear}
                  onChange={(e) => setPeriodYear(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#d4ddd6] bg-white text-[12.5px] font-semibold tabular-nums"
                >
                  {[2025, 2026, 2027, 2028].map((y) => (
                    <option key={y} value={y}>
                      {y}년
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-[#52655d] mb-1">정산 월</label>
                <select
                  value={periodMonth}
                  onChange={(e) => setPeriodMonth(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#d4ddd6] bg-white text-[12.5px] font-semibold tabular-nums"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {m}월
                    </option>
                  ))}
                </select>
              </div>

              {productType === 'living144' && (
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-bold text-[#52655d] mb-1">
                    정산 회차 (월 2회)
                  </label>
                  <select
                    value={round}
                    onChange={(e) => setRound(Number(e.target.value) as 1 | 2)}
                    className="w-full h-9 px-3 rounded-[8px] border border-[#d4ddd6] bg-white text-[12.5px] font-semibold"
                  >
                    <option value={1}>1회차 (1~15일 접수 → 당월 말일)</option>
                    <option value={2}>2회차 (16~말일 접수 → 익월 15일)</option>
                  </select>
                </div>
              )}

              <div
                className={
                  scope === 'partner' && productType === 'living144'
                    ? 'md:col-span-2'
                    : scope === 'partner'
                      ? 'md:col-span-5'
                      : productType === 'living144'
                        ? 'md:col-span-5'
                        : 'md:col-span-8'
                }
              >
                <label className="block text-[11px] font-bold text-[#52655d] mb-1">
                  문서 제목 (비우면 자동 생성)
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="예: 2026년 12월 스페셜299 정산요청서"
                  className="w-full h-9 px-3 rounded-[8px] border border-[#d4ddd6] text-[12.5px] focus:outline-none focus:border-[#295e52]"
                />
              </div>
            </div>

            <div className="rounded-[10px] bg-[#edf4f0] border border-[#cfe0d7] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[12px]">
              <div className="flex flex-wrap items-center gap-2.5 text-[#193f39] tabular-nums">
                <Calendar className="w-4 h-4 text-[#295e52] shrink-0" />
                <span>
                  <b>정산기간:</b> {schedule.periodStart} ~ {schedule.periodEnd}
                </span>
                <span className="text-[#94aba0]">·</span>
                <span>
                  <b>지급예정일:</b>{' '}
                  <span className="font-extrabold text-[#193f39]">{schedule.scheduledPayDate}</span>
                </span>
                {schedule.holidayAdjustedNote && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#faf0df] text-[#8a6022] text-[11px] font-bold">
                    <AlertTriangle className="w-3 h-3" />
                    {schedule.holidayAdjustedNote}
                  </span>
                )}
              </div>
              <label className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#3f564e] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeWithoutDate}
                  onChange={(e) => setIncludeWithoutDate(e.target.checked)}
                />
                기준일 미입력 건 포함
              </label>
            </div>

            {partnerProductDisabled && (
              <div className="rounded-[10px] bg-[#fff7e6] border border-[#f2d08b] px-4 py-2.5 text-[12px] text-[#8a5d10] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                선택하신 파트너는 <b>{getProductDisplayName(productType)}</b> 정산이 아직 비활성화되어 있습니다. (생성은 가능하며 수당을 직접 수정하거나 [파트너별 정산 설정]에서 지정할 수 있습니다.)
              </div>
            )}
          </div>

          {/* Step 2: Eligible Line Items */}
          <div className="bg-white rounded-[14px] border border-[#dfe6de] shadow-[0_1px_2px_rgba(25,63,57,0.03)] overflow-hidden flex-1 min-h-[280px] flex flex-col">
            <div className="px-5 py-3.5 border-b border-[#edf1ec] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="px-2 py-0.5 rounded-md bg-[#295e52] text-white text-[10.5px] font-bold tracking-wider">
                  STEP 2
                </span>
                <Sparkles className="w-4 h-4 text-[#295e52]" />
                <h3 className="text-[14px] font-extrabold text-[#193f39]">
                  정산 대상 내역
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-[#edf3ef] text-[#295e52] text-[11px] font-bold tabular-nums">
                  {selectedItems.length} / {draftItems.length}건 선택
                </span>
                {preview === undefined && (
                  <span className="inline-flex items-center gap-1 text-[11.5px] text-[#7c8c84]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> CRM 데이터 조회중...
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const allChecked = draftItems.length > 0 && draftItems.every((i) => i.selected);
                    setDraftItems((prev) => prev.map((r) => ({ ...r, selected: !allChecked })));
                  }}
                  className="adm-btn small"
                >
                  전체 선택/해제
                </button>
                <button type="button" onClick={handleAddManualRow} className="adm-btn small primary">
                  <Plus className="w-3.5 h-3.5" /> 항목 수동 추가
                </button>
              </div>
            </div>

            <div className="overflow-auto flex-1">
              <table className="w-full text-left border-collapse text-[12px]">
                <thead className="bg-[#f4f7f4] text-[#455a52] sticky top-0 z-10 border-b border-[#e3e9e2] text-[11.5px]">
                  <tr>
                    <th className="px-3 py-3 w-10 text-center font-bold">선택</th>
                    <th className="px-2.5 py-3 min-w-[95px] font-bold">고객명</th>
                    <th className="px-2.5 py-3 min-w-[115px] font-bold">연락처</th>
                    <th className="px-2.5 py-3 min-w-[120px] font-bold">
                      {productType === 'special299'
                        ? '배송완료일'
                        : productType === 'living144'
                          ? '신규접수일'
                          : '설치완료일'}
                    </th>
                    <th className="px-2.5 py-3 min-w-[170px] font-bold">결합/구독 제품</th>
                    {productType === 'special299' && (
                      <th className="px-2.5 py-3 w-20 text-center font-bold">구좌</th>
                    )}
                    {productType === 'lg_subscribe' && (
                      <>
                        <th className="px-2.5 py-3 min-w-[130px] text-right font-bold">총 구독료</th>
                        <th className="px-2.5 py-3 w-20 text-center font-bold">비율(%)</th>
                      </>
                    )}
                    <th className="px-2.5 py-3 min-w-[155px] font-bold">적용 정산기준</th>
                    <th className="px-2.5 py-3 min-w-[140px] text-right font-bold">정산금액</th>
                    <th className="px-2.5 py-3 w-10 text-center font-bold">삭제</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eff2ee]">
                  {draftItems.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-14 text-center text-[#86938c]">
                        해당 기간에 자동 추출된 CRM 고객 건이 없습니다.
                        <br />
                        <span className="text-[11.5px] mt-1 inline-block">
                          [항목 수동 추가] 버튼으로 직접 내역을 추가하거나, &ldquo;기준일 미입력 건 포함&rdquo; 옵션을 체크해 보세요.
                        </span>
                      </td>
                    </tr>
                  ) : (
                    draftItems.map((row) => (
                      <tr
                        key={row.tempId}
                        className={
                          row.selected
                            ? 'bg-white hover:bg-[#f8fbf9]'
                            : 'bg-[#f8f9f8] opacity-50'
                        }
                      >
                        <td className="px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) => updateRow(row.tempId, { selected: e.target.checked })}
                          />
                        </td>
                        <td className="px-2.5 py-2.5">
                          <input
                            type="text"
                            value={row.customerName}
                            onChange={(e) => updateRow(row.tempId, { customerName: e.target.value })}
                            placeholder="고객명"
                            className="w-full h-8 px-2 border border-[#e0e6e0] rounded-[7px] text-[12px] font-bold text-[#193f39] focus:outline-none focus:border-[#295e52]"
                          />
                        </td>
                        <td className="px-2.5 py-2.5">
                          <input
                            type="text"
                            value={row.customerPhone}
                            onChange={(e) => updateRow(row.tempId, { customerPhone: e.target.value })}
                            placeholder="010-0000-0000"
                            className="w-full h-8 px-2 border border-[#e0e6e0] rounded-[7px] text-[12px] tabular-nums focus:outline-none focus:border-[#295e52]"
                          />
                        </td>
                        <td className="px-2.5 py-2.5">
                          <input
                            type="date"
                            value={row.criteriaDate}
                            onChange={(e) => updateRow(row.tempId, { criteriaDate: e.target.value })}
                            className="w-full h-8 px-2 border border-[#e0e6e0] rounded-[7px] text-[12px] tabular-nums focus:outline-none focus:border-[#295e52]"
                          />
                        </td>
                        <td className="px-2.5 py-2.5">
                          <input
                            type="text"
                            value={row.applianceName}
                            onChange={(e) => updateRow(row.tempId, { applianceName: e.target.value })}
                            placeholder="가전/매트리스/모델명"
                            className="w-full h-8 px-2 border border-[#e0e6e0] rounded-[7px] text-[12px] focus:outline-none focus:border-[#295e52]"
                          />
                        </td>
                        {productType === 'special299' && (
                          <td className="px-2.5 py-2.5">
                            <input
                              type="number"
                              min={1}
                              value={row.accountCount}
                              onChange={(e) =>
                                updateRow(row.tempId, {
                                  accountCount: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="w-16 h-8 px-2 border border-[#e0e6e0] rounded-[7px] text-center font-bold text-[12px] tabular-nums focus:outline-none focus:border-[#295e52]"
                            />
                          </td>
                        )}
                        {productType === 'lg_subscribe' && (
                          <>
                            <td className="px-2.5 py-2.5">
                              <div className="relative">
                                <MoneyInput
                                  value={row.totalSubscriptionFee || 0}
                                  onValueChange={(num) =>
                                    updateRow(row.tempId, { totalSubscriptionFee: num })
                                  }
                                  className="w-full h-8 pl-2 pr-6 border border-[#e0e6e0] rounded-[7px] text-right text-[12px] focus:outline-none focus:border-[#295e52]"
                                />
                                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10.5px] text-[#8a9891]">
                                  원
                                </span>
                              </div>
                            </td>
                            <td className="px-2.5 py-2.5">
                              <input
                                type="number"
                                step="0.1"
                                value={row.commissionRate ?? 0}
                                onChange={(e) =>
                                  updateRow(row.tempId, {
                                    commissionRate: Number(e.target.value) || 0,
                                  })
                                }
                                className="w-16 h-8 px-2 border border-[#e0e6e0] rounded-[7px] text-center font-bold text-[12px] tabular-nums focus:outline-none focus:border-[#295e52]"
                              />
                            </td>
                          </>
                        )}
                        <td className="px-2.5 py-2.5 text-[#5b6f66] whitespace-nowrap">
                          {row.appliedRuleName}
                        </td>
                        <td className="px-2.5 py-2.5">
                          <div className="relative">
                            <MoneyInput
                              value={row.settlementAmount}
                              onValueChange={(num) =>
                                updateRow(row.tempId, { settlementAmount: num })
                              }
                              className="w-full h-8 pl-2 pr-6 border border-[#295e52]/35 bg-[#f7faf8] rounded-[7px] text-right font-extrabold text-[#193f39] text-[12.5px] focus:outline-none focus:border-[#295e52] focus:bg-white"
                            />
                            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10.5px] font-semibold text-[#8a9891]">
                              원
                            </span>
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setDraftItems((prev) => prev.filter((r) => r.tempId !== row.tempId))
                            }
                            className="p-1.5 rounded-md text-[#99a59e] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            title="행 삭제"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Memo */}
          <div className="bg-white rounded-[14px] border border-[#dfe6de] p-4 shrink-0 flex flex-wrap items-center gap-3">
            <label className="text-[12px] font-bold text-[#4a5e56] shrink-0">
              비고 / 특이사항
            </label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="엑셀 하단 안내에 표기할 내용을 입력하세요 (예: 세금계산서 발행 요청, 특수상품 수당 반영 건 등)"
              className="flex-1 min-w-[240px] h-9 px-3 rounded-[8px] border border-[#d6dfd8] text-[12.5px] focus:outline-none focus:border-[#295e52]"
            />
          </div>
        </div>

        {/* Sticky Footer Totals & Submit */}
        <div className="px-6 py-4 bg-white border-t border-[#d8e1d9] flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex flex-wrap items-center gap-5 text-[12px] tabular-nums">
            <div>
              <span className="text-[#788880] font-semibold">선택 건수</span>
              <div className="font-extrabold text-[#193f39] text-[16px]">
                {selectedItems.length}건
              </div>
            </div>
            <div className="h-8 w-px bg-[#e6ebe6]" />
            <div>
              <span className="text-[#788880] font-semibold">공급가액</span>
              <div className="font-bold text-[#2b423b] text-[14.5px]">
                {totals.totalSupplyAmount.toLocaleString('ko-KR')}원
              </div>
            </div>
            <div>
              <span className="text-[#788880] font-semibold">부가세 (10%)</span>
              <div className="font-bold text-[#2b423b] text-[14.5px]">
                {totals.totalVatAmount.toLocaleString('ko-KR')}원
              </div>
            </div>
            {totals.withholdingTaxAmount > 0 && (
              <div>
                <span className="text-[#788880] font-semibold">
                  원천징수 ({withholdingTaxRate}%)
                </span>
                <div className="font-bold text-[#b45309] text-[14.5px]">
                  -{totals.withholdingTaxAmount.toLocaleString('ko-KR')}원
                </div>
              </div>
            )}
            <div className="pl-4 border-l border-[#e3e8e2]">
              <span className="text-[#295e52] font-bold">
                {totals.withholdingTaxAmount > 0 ? '실 지급예정액' : '총 정산금액 (VAT포함)'}
              </span>
              <div className="font-extrabold text-[#193f39] text-[20px] leading-tight">
                {(totals.withholdingTaxAmount > 0
                  ? totals.netPayableAmount
                  : totals.totalAmount
                ).toLocaleString('ko-KR')}
                <span className="text-[13px] ml-0.5 font-bold">원</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="adm-btn">
              취소
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSubmit}
              className="adm-btn primary px-5"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              {scope === 'upstream' ? '정산요청서 저장' : '정산내역서 저장'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
