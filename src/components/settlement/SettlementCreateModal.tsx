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
  RotateCcw,
  Pencil,
  ExternalLink,
  HelpCircle,
  Link2,
  Tags,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react';
import {
  SettlementProductType,
  SettlementScope,
  calculateSettlementTotals,
  computeSettlementSchedule,
  getProductDisplayName,
} from '../../../convex/settlementCore';
import MoneyInput from './MoneyInput';
import SettlementCustomerDetailModal from './SettlementCustomerDetailModal';

type CriteriaDateField =
  | 'default'
  | 'delivery_date'
  | 'new_reg_date'
  | 'created_at'
  | 'sangjo_contract_date'
  | 'rental_contract_date'
  | 'card_payment_date';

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
  modelName: string;
  criteriaDate: string;
  accountCount: number;
  subscriptionMonths?: number;
  monthlySubscriptionFee?: number;
  totalSubscriptionFee?: number;
  commissionRate?: number;
  unitAmount?: number;
  appliedRuleName: string;
  settlementAmount: number;
  upstreamSettlementAmount?: number;
  dateMissing?: boolean;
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

function getDefaultDateFieldLabel(productType: SettlementProductType): string {
  if (productType === 'special299') return '배송완료일';
  if (productType === 'living144') return '신규접수일';
  return '설치완료일';
}

function getCriteriaFieldLabel(
  productType: SettlementProductType,
  field: CriteriaDateField
): string {
  switch (field) {
    case 'delivery_date':
      return productType === 'lg_subscribe' ? '설치완료일' : '배송완료일';
    case 'new_reg_date':
      return '신규접수일';
    case 'created_at':
      return '문의 접수일';
    case 'sangjo_contract_date':
      return '상조계약일';
    case 'rental_contract_date':
      return '렌탈계약일';
    case 'card_payment_date':
      return '카드결제일';
    default:
      return getDefaultDateFieldLabel(productType);
  }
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
  const [criteriaDateField, setCriteriaDateField] = useState<CriteriaDateField>('default');

  const effectiveRound: 1 | 2 = productType === 'living144' ? round : 1;
  const schedule = useMemo(
    () => computeSettlementSchedule(productType, periodYear, periodMonth, effectiveRound),
    [productType, periodYear, periodMonth, effectiveRound]
  );

  // 조회 기간 (기본값은 해당 상품의 표준 정산 기간, 사용자가 직접 수정 가능)
  const [customPeriodStart, setCustomPeriodStart] = useState<string>(schedule.periodStart);
  const [customPeriodEnd, setCustomPeriodEnd] = useState<string>(schedule.periodEnd);

  // 하위 파트너 정산내역서 생성 시 원청 정산요청서 기준 불러오기 옵션
  const [sourceMode, setSourceMode] = useState<'upstream' | 'crm'>('upstream');
  const [sourceSettlementId, setSourceSettlementId] = useState<string>('');

  const [customTitle, setCustomTitle] = useState<string>('');
  const [memo, setMemo] = useState<string>('');
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [saving, setSaving] = useState(false);

  // 고객 상세 모달 / 인라인 고객명 수정 상태
  const [detailInquiryId, setDetailInquiryId] = useState<Id<'inquiries'> | null>(null);
  const [editingNameRowId, setEditingNameRowId] = useState<string | null>(null);

  // 정산 대상 상품 목록(CRM 등록 상품명) 다중 선택 상태
  const [selectedProductNames, setSelectedProductNames] = useState<string[] | null>(null);
  const [productPickerOpen, setProductPickerOpen] = useState<boolean>(true);
  const [productSearch, setProductSearch] = useState<string>('');

  const createSettlement = useMutation(api.settlements.createSettlement);

  const targetProducts = useQuery(api.settlements.listSettlementTargetProducts, {
    adminToken,
  });

  // 정산 구분(productType)이 바뀌거나 최초 로드 시 제품관리 상품군 중 자동 분류된 항목을 기본 선택
  // (매칭되는 상품군이 없는 경우 null로 두어 LG가전구독 등 기본 자동 분류 조회 유지)
  useEffect(() => {
    if (!targetProducts) return;
    const autoMatched = targetProducts
      .filter((p) => p.classifiedType === productType)
      .map((p) => p.productName);
    setSelectedProductNames(autoMatched.length > 0 ? autoMatched : null);
  }, [targetProducts, productType]);

  const filteredTargetProducts = useMemo(() => {
    if (!targetProducts) return [];
    const q = productSearch.trim().toLowerCase();
    if (!q) return targetProducts;
    return targetProducts.filter((p) => p.productName.toLowerCase().includes(q));
  }, [targetProducts, productSearch]);

  const toggleProductName = (name: string) => {
    setSelectedProductNames((prev) => {
      const current = prev ?? [];
      if (current.includes(name)) {
        return current.filter((n) => n !== name);
      }
      return [...current, name];
    });
  };

  // 상품/연도/월/회차 변경 시 기준 조회 기간을 기본 정산 기간으로 맞춤
  useEffect(() => {
    setCustomPeriodStart(schedule.periodStart);
    setCustomPeriodEnd(schedule.periodEnd);
  }, [schedule.periodStart, schedule.periodEnd]);

  const isCustomDateRange =
    customPeriodStart !== schedule.periodStart || customPeriodEnd !== schedule.periodEnd;

  // 원청 정산요청서 목록 조회 (하위 파트너 내역서 생성용)
  const upstreamOptions = useQuery(
    api.settlements.listUpstreamSettlementOptions,
    scope === 'partner' ? { adminToken, productType } : 'skip'
  );

  // 상품/연/월/회차에 맞는 원청 정산요청서 자동 선택
  useEffect(() => {
    if (scope !== 'partner' || !upstreamOptions) return;
    if (upstreamOptions.length === 0) {
      setSourceSettlementId('');
      return;
    }
    const stillExists = upstreamOptions.some((u) => String(u._id) === sourceSettlementId);
    const exactMatch = upstreamOptions.find(
      (u) =>
        u.periodYear === periodYear &&
        u.periodMonth === periodMonth &&
        (productType !== 'living144' || u.round === effectiveRound)
    );
    if (!stillExists) {
      setSourceSettlementId(String((exactMatch || upstreamOptions[0])._id));
    }
  }, [scope, upstreamOptions, periodYear, periodMonth, productType, effectiveRound, sourceSettlementId]);

  const selectedUpstream = useMemo(
    () => upstreamOptions?.find((u) => String(u._id) === sourceSettlementId) || null,
    [upstreamOptions, sourceSettlementId]
  );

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

  const isPartnerUpstreamMode = scope === 'partner' && sourceMode === 'upstream';
  const hasExplicitEmptyProducts =
    !isPartnerUpstreamMode && selectedProductNames !== null && selectedProductNames.length === 0;

  const preview = useQuery(
    api.settlements.previewEligibleInquiries,
    scope === 'partner' && !partnerSubdomain
      ? 'skip'
      : isPartnerUpstreamMode && !sourceSettlementId
        ? 'skip'
        : hasExplicitEmptyProducts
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
              criteriaDateField,
              // 원청 정산요청서 기준 모드에서는 사용자가 직접 기간을 변경한 경우에만 날짜 재필터
              customPeriodStart:
                isPartnerUpstreamMode && !isCustomDateRange ? undefined : customPeriodStart,
              customPeriodEnd:
                isPartnerUpstreamMode && !isCustomDateRange ? undefined : customPeriodEnd,
              sourceMode: scope === 'partner' ? sourceMode : 'crm',
              sourceSettlementId:
                isPartnerUpstreamMode && sourceSettlementId
                  ? (sourceSettlementId as Id<'settlements'>)
                  : undefined,
              selectedProductNames:
                !isPartnerUpstreamMode && selectedProductNames && selectedProductNames.length > 0
                  ? selectedProductNames
                  : undefined,
            }
  );

  useEffect(() => {
    if (hasExplicitEmptyProducts) {
      setDraftItems([]);
      return;
    }
    if (!preview) {
      if (isPartnerUpstreamMode && !sourceSettlementId) {
        setDraftItems([]);
      }
      return;
    }
    setDraftItems(
      preview.candidates.map((c, idx) => ({
        tempId: `${c.inquiryId ? String(c.inquiryId) : 'row'}-${idx}`,
        selected: true,
        inquiryId: c.inquiryId,
        customerName: c.customerName,
        customerPhone: c.customerPhone || '',
        channelId: c.channelId,
        channelName: c.channelName || '본사',
        productName: c.productName,
        applianceName: c.applianceName,
        modelName: c.modelName || '',
        criteriaDate: c.criteriaDate,
        accountCount: c.accountCount,
        subscriptionMonths: c.subscriptionMonths,
        monthlySubscriptionFee: c.monthlySubscriptionFee,
        totalSubscriptionFee: c.totalSubscriptionFee,
        commissionRate: c.commissionRate,
        unitAmount: c.unitAmount,
        appliedRuleName: c.appliedRuleName,
        settlementAmount: c.settlementAmount,
        upstreamSettlementAmount: c.upstreamSettlementAmount,
        dateMissing: c.dateMissing,
        memo: '',
      }))
    );
  }, [preview, isPartnerUpstreamMode, sourceSettlementId, hasExplicitEmptyProducts]);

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

  const activeDateFieldLabel = getCriteriaFieldLabel(productType, criteriaDateField);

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
        modelName: '',
        criteriaDate: customPeriodEnd || schedule.periodEnd,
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
        customPeriodStart: customPeriodStart || undefined,
        customPeriodEnd: customPeriodEnd || undefined,
        criteriaDateField,
        sourceSettlementId:
          isPartnerUpstreamMode && sourceSettlementId
            ? (sourceSettlementId as Id<'settlements'>)
            : undefined,
        items: selectedItems.map((i) => ({
          inquiryId: i.inquiryId,
          customerName: i.customerName.trim(),
          customerPhone: i.customerPhone.trim() || undefined,
          channelId: i.channelId,
          channelName: i.channelName,
          productName: i.productName,
          applianceName: i.applianceName.trim() || undefined,
          modelName: i.modelName.trim() || undefined,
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
    <>
      <div className="fixed inset-0 z-[70] bg-[#0e1f1b]/50 backdrop-blur-[3px] flex items-center justify-center p-2 sm:p-3">
        <div className="bg-[#f5f6f3] rounded-[18px] border border-[#cbd6ce] shadow-[0_24px_60px_-15px_rgba(15,35,30,0.4)] w-full max-w-[1320px] h-[95vh] max-h-[96vh] flex flex-col overflow-hidden">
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
                    정산 구분 · 대상 기간 · 기준 옵션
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

              {/* 제품관리 상품군(구좌·상품군 목록) 다중 선택 (CRM 직접 조회 모드) */}
              {!isPartnerUpstreamMode && (
                <div className="rounded-[12px] bg-[#f8faf8] border border-[#dce6de] overflow-hidden">
                  <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-[#f1f6f2] border-b border-[#e0e9e2]">
                    <button
                      type="button"
                      onClick={() => setProductPickerOpen((v) => !v)}
                      className="flex items-center gap-2 text-[12px] font-extrabold text-[#193f39] cursor-pointer"
                    >
                      <Tags className="w-3.5 h-3.5 text-[#295e52]" />
                      <span>정산 대상 상품군 선택 (제품관리 목록)</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#193f39] text-white text-[10.5px] font-bold tabular-nums">
                        {selectedProductNames ? selectedProductNames.length : 0} /{' '}
                        {targetProducts?.length ?? 0}개 선택
                      </span>
                      {productPickerOpen ? (
                        <ChevronUp className="w-3.5 h-3.5 text-[#647870]" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-[#647870]" />
                      )}
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!targetProducts) return;
                          const matched = targetProducts
                            .filter((p) => p.classifiedType === productType)
                            .map((p) => p.productName);
                          setSelectedProductNames(matched.length > 0 ? matched : null);
                        }}
                        className="h-7 px-2.5 rounded-md bg-white border border-[#cddbd2] text-[#295e52] text-[11px] font-bold hover:bg-[#edf5f0] cursor-pointer"
                      >
                        자동 분류만
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!targetProducts) return;
                          setSelectedProductNames(targetProducts.map((p) => p.productName));
                        }}
                        className="h-7 px-2.5 rounded-md bg-white border border-[#cddbd2] text-[#295e52] text-[11px] font-bold hover:bg-[#edf5f0] cursor-pointer"
                      >
                        전체 선택
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedProductNames([])}
                        className="h-7 px-2.5 rounded-md bg-white border border-[#d7dfd9] text-[#5e7068] text-[11px] font-bold hover:bg-[#f2f4f2] cursor-pointer"
                      >
                        선택 해제
                      </button>
                    </div>
                  </div>

                  {productPickerOpen && (
                    <div className="p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5c7067]">
                        <span>
                          <b>제품관리 → 구좌 · 상품군 목록</b> 기준으로 표시됩니다. (위 <b>{getProductDisplayName(productType)}</b>은(는) 정산 단가·규칙·양식 기준)
                        </span>
                        {(targetProducts?.length ?? 0) > 10 && (
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-[#8a9891] absolute left-2 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={productSearch}
                              onChange={(e) => setProductSearch(e.target.value)}
                              placeholder="상품군 검색..."
                              className="h-7 w-40 pl-7 pr-2 rounded-md border border-[#d4ddd6] bg-white text-[11.5px] focus:outline-none focus:border-[#295e52]"
                            />
                          </div>
                        )}
                      </div>

                      {targetProducts === undefined ? (
                        <div className="flex items-center gap-1.5 text-[11.5px] text-[#7c8c84] py-1">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          제품관리 상품군 목록을 불러오는 중...
                        </div>
                      ) : filteredTargetProducts.length === 0 ? (
                        <div className="text-[11.5px] text-[#86938c] py-1">
                          일치하는 제품관리 상품군이 없습니다.
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 max-h-[132px] overflow-y-auto pr-1">
                          {filteredTargetProducts.map((p) => {
                            const checked = selectedProductNames?.includes(p.productName) ?? false;
                            const isAutoMatch = p.classifiedType === productType;
                            return (
                              <button
                                key={String(p.planId)}
                                type="button"
                                onClick={() => toggleProductName(p.productName)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-semibold transition-all cursor-pointer ${
                                  checked
                                    ? 'bg-[#193f39] text-white border-[#193f39] shadow-xs'
                                    : isAutoMatch
                                      ? 'bg-[#edf5f0] text-[#1f4d3f] border-[#b7d3c4] hover:border-[#295e52]'
                                      : 'bg-white text-[#4c6158] border-[#d6dfd8] hover:border-[#295e52]'
                                }`}
                                title={
                                  p.classifiedType
                                    ? `${p.accountCount ? `${p.accountCount} · ` : ''}자동 분류: ${getProductDisplayName(p.classifiedType)}`
                                    : `${p.accountCount ? `${p.accountCount} · ` : ''}클릭해 정산 대상에 포함`
                                }
                              >
                                <span>{p.productName}</span>
                                <span
                                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                                    checked
                                      ? 'bg-white/20 text-white'
                                      : 'bg-[#eef2ef] text-[#52655d]'
                                  }`}
                                >
                                  {p.count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {hasExplicitEmptyProducts && (
                        <div className="text-[11.5px] font-semibold text-[#9a6511] bg-[#fff7e6] border border-[#f2d08b] rounded-[8px] px-3 py-1.5">
                          선택된 상품군이 없습니다. 위 목록에서 정산에 포함할 상품군을 1개 이상 선택해 주세요.
                        </div>
                      )}
                      {selectedProductNames === null && targetProducts && targetProducts.length > 0 && (
                        <div className="text-[11px] text-[#5c7067]">
                          현재 <b>{getProductDisplayName(productType)}</b>과 일치하는 제품관리 상품군이 없어 기본 자동 분류로 조회 중입니다.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Partner Source Selector: 원청 정산요청서 기준 vs CRM 직접 조회 */}
              {scope === 'partner' && (
                <div className="rounded-[12px] bg-[#f4f8f5] border border-[#cfe0d7] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[12.5px] font-extrabold text-[#193f39]">
                      <Link2 className="w-4 h-4 text-[#295e52]" />
                      대상 고객 불러오기 기준
                    </div>
                    <div className="inline-flex rounded-[8px] bg-white p-0.5 border border-[#cddbd3]">
                      <button
                        type="button"
                        onClick={() => setSourceMode('upstream')}
                        className={`px-3 py-1 rounded-[6px] text-[11.5px] font-bold transition-all cursor-pointer ${
                          sourceMode === 'upstream'
                            ? 'bg-[#295e52] text-white'
                            : 'text-[#52655d] hover:text-[#193f39]'
                        }`}
                      >
                        원청 정산요청서 기준 (권장)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSourceMode('crm')}
                        className={`px-3 py-1 rounded-[6px] text-[11.5px] font-bold transition-all cursor-pointer ${
                          sourceMode === 'crm'
                            ? 'bg-[#295e52] text-white'
                            : 'text-[#52655d] hover:text-[#193f39]'
                        }`}
                      >
                        CRM 직접 조회
                      </button>
                    </div>
                  </div>

                  {sourceMode === 'upstream' && (
                    <div className="space-y-2.5">
                      {upstreamOptions === undefined ? (
                        <div className="flex items-center gap-2 text-[12px] text-[#60736b]">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          원청 정산요청서 목록을 불러오는 중...
                        </div>
                      ) : upstreamOptions.length === 0 ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] bg-[#fff7e6] border border-[#f2d08b] px-3 py-2 text-[12px] text-[#8a5d10]">
                          <span className="flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            아직 생성된 <b>{getProductDisplayName(productType)}</b> 원청 정산요청서가 없습니다. 먼저 원청 요청서를 생성하거나 CRM 직접 조회를 이용하세요.
                          </span>
                          <button
                            type="button"
                            onClick={() => setSourceMode('crm')}
                            className="px-2.5 py-1 rounded-md bg-white border border-[#e3bf76] text-[#7a500c] font-bold text-[11.5px] hover:bg-[#fef3d8] cursor-pointer"
                          >
                            CRM 직접 조회로 전환
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="text-[11.5px] font-bold text-[#3f564e] shrink-0">
                              기준 원청 정산요청서:
                            </label>
                            <select
                              value={sourceSettlementId}
                              onChange={(e) => setSourceSettlementId(e.target.value)}
                              className="flex-1 min-w-[280px] h-9 px-3 rounded-[8px] border border-[#bfd3c8] bg-white text-[12.5px] font-semibold text-[#193f39] focus:outline-none focus:border-[#295e52]"
                            >
                              {upstreamOptions.map((u) => (
                                <option key={String(u._id)} value={String(u._id)}>
                                  [{u.statementNo}] {u.title} ({u.itemCount}건 ·{' '}
                                  {u.totalAmount.toLocaleString('ko-KR')}원)
                                </option>
                              ))}
                            </select>
                          </div>

                          {preview?.partnerBreakdown && preview.partnerBreakdown.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                              <span className="text-[#566a62] font-semibold mr-1">
                                이 원청 내역({preview.upstreamTotalCount}건)의 채널별 고객:
                              </span>
                              {preview.partnerBreakdown.map((b) => {
                                const isActive = b.subdomain === partnerSubdomain;
                                const isHq = b.subdomain === '본사';
                                return (
                                  <button
                                    key={b.subdomain}
                                    type="button"
                                    disabled={isHq}
                                    onClick={() => {
                                      if (!isHq) setPartnerSubdomain(b.subdomain);
                                    }}
                                    className={`px-2 py-0.5 rounded-full border font-bold transition-colors ${
                                      isHq
                                        ? 'bg-[#f1f3f1] text-[#7a8982] border-[#dde3de] cursor-default'
                                        : isActive
                                          ? 'bg-[#193f39] text-white border-[#193f39] cursor-pointer'
                                          : 'bg-white text-[#295e52] border-[#c4d8cd] hover:bg-[#e8f2ec] cursor-pointer'
                                    }`}
                                    title={isHq ? '본사 직접 유입 고객' : '클릭하면 이 파트너로 전환합니다'}
                                  >
                                    {b.name} {b.count}건
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          {selectedUpstream &&
                            preview &&
                            preview.candidates.length === 0 &&
                            preview.upstreamTotalCount > 0 && (
                              <div className="text-[11.5px] text-[#9a6511]">
                                선택하신 파트너({selectedPartnerConfig?.partnerName || partnerSubdomain})에 해당하는 고객이 이 원청 정산요청서에 없습니다. 위의 채널별 고객 버튼을 클릭해 보세요.
                              </div>
                            )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Basic Year / Month / Partner / Title */}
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

              {/* Editable Criteria Options Bar */}
              <div className="rounded-[10px] bg-[#edf4f0] border border-[#cfe0d7] px-4 py-3 space-y-2.5 text-[12px]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 text-[#193f39]">
                    <Calendar className="w-4 h-4 text-[#295e52] shrink-0" />
                    <span className="font-bold">정산 기준 옵션:</span>

                    <select
                      value={criteriaDateField}
                      onChange={(e) => setCriteriaDateField(e.target.value as CriteriaDateField)}
                      className="h-8 px-2.5 rounded-[7px] border border-[#b9d0c4] bg-white text-[12px] font-bold text-[#193f39] focus:outline-none focus:border-[#295e52]"
                      title="정산 대상 건을 조회할 기준 날짜 항목"
                    >
                      <option value="default">
                        기본 기준 ({getDefaultDateFieldLabel(productType)})
                      </option>
                      <option value="delivery_date">
                        {productType === 'lg_subscribe' ? '설치완료일 기준' : '배송완료일 기준'}
                      </option>
                      <option value="new_reg_date">신규접수일 기준</option>
                      <option value="sangjo_contract_date">상조계약일 기준</option>
                      <option value="rental_contract_date">렌탈계약일 기준</option>
                      <option value="card_payment_date">카드결제일 기준</option>
                      <option value="created_at">문의 접수일 기준</option>
                    </select>

                    <div className="flex items-center gap-1.5 tabular-nums">
                      <input
                        type="date"
                        value={customPeriodStart}
                        onChange={(e) => setCustomPeriodStart(e.target.value)}
                        className="h-8 px-2 rounded-[7px] border border-[#b9d0c4] bg-white text-[12px] font-semibold text-[#193f39] focus:outline-none focus:border-[#295e52]"
                      />
                      <span className="text-[#698076] font-bold">~</span>
                      <input
                        type="date"
                        value={customPeriodEnd}
                        onChange={(e) => setCustomPeriodEnd(e.target.value)}
                        className="h-8 px-2 rounded-[7px] border border-[#b9d0c4] bg-white text-[12px] font-semibold text-[#193f39] focus:outline-none focus:border-[#295e52]"
                      />
                    </div>

                    {isCustomDateRange && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomPeriodStart(schedule.periodStart);
                          setCustomPeriodEnd(schedule.periodEnd);
                        }}
                        className="h-7 px-2 rounded-md bg-white border border-[#b9d0c4] text-[#295e52] text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#f4f8f5] cursor-pointer"
                        title={`기본 정산 기간(${schedule.periodStart} ~ ${schedule.periodEnd})으로 복원`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        기본기간 복원
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[#193f39] tabular-nums">
                    <span>
                      <b>지급예정일:</b>{' '}
                      <span className="font-extrabold">{schedule.scheduledPayDate}</span>
                    </span>
                    {schedule.holidayAdjustedNote && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#faf0df] text-[#8a6022] text-[11px] font-bold">
                        <AlertTriangle className="w-3 h-3" />
                        {schedule.holidayAdjustedNote}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#d6e4dc] text-[11.5px] text-[#455c53]">
                  <span className="flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 text-[#5b7a6c] shrink-0" />
                    {isPartnerUpstreamMode && !isCustomDateRange ? (
                      <span>
                        현재 <b>원청 정산요청서 전체 기준</b>으로 파트너 고객을 불러옵니다. (기간을 수정하면 해당 기간으로 재필터됩니다.)
                      </span>
                    ) : (
                      <span>
                        <b>{activeDateFieldLabel}</b>이 <b>{customPeriodStart} ~ {customPeriodEnd}</b> 범위인 건을 조회합니다.
                        {isCustomDateRange && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#dcece3] text-[#193f39] font-bold text-[10.5px]">
                            기간 직접 수정됨
                          </span>
                        )}
                      </span>
                    )}
                  </span>

                  <label
                    className="inline-flex items-center gap-1.5 font-semibold text-[#2e483e] cursor-pointer select-none"
                    title="배송완료일(또는 선택한 기준일)이 아직 비어 있는 고객 건도 함께 목록에 포함합니다."
                  >
                    <input
                      type="checkbox"
                      checked={includeWithoutDate}
                      onChange={(e) => setIncludeWithoutDate(e.target.checked)}
                    />
                    <span>기준일 미입력 건 포함</span>
                    <span className="text-[11px] font-normal text-[#657b71]">
                      ({activeDateFieldLabel} 비어있는 건)
                    </span>
                  </label>
                </div>
              </div>

              {partnerProductDisabled && (
                <div className="rounded-[10px] bg-[#fff7e6] border border-[#f2d08b] px-4 py-2.5 text-[12px] text-[#8a5d10] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  선택하신 파트너는 <b>{getProductDisplayName(productType)}</b> 정산이 아직 비활성화되어 있습니다. (생성은 가능하며 수당을 직접 수정하거나 [파트너별 정산 설정]에서 지정할 수 있습니다.)
                </div>
              )}
            </div>

            {/* Step 2: Eligible Line Items */}
            <div className="bg-white rounded-[14px] border border-[#dfe6de] shadow-[0_1px_2px_rgba(25,63,57,0.03)] overflow-hidden flex-1 min-h-[290px] flex flex-col">
              <div className="px-5 py-3.5 border-b border-[#edf1ec] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-2.5">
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
                  {isPartnerUpstreamMode && preview?.sourceStatementNo && (
                    <span className="px-2 py-0.5 rounded-full bg-[#e8f0fa] text-[#1f4e8c] text-[11px] font-bold">
                      원청 기준: {preview.sourceStatementNo}
                    </span>
                  )}
                  <span className="text-[11px] text-[#7c8c84] hidden md:inline">
                    · 고객명 클릭 시 고객 상세 모달 열기
                  </span>
                  {preview === undefined &&
                    !(isPartnerUpstreamMode && !sourceSettlementId) &&
                    !(scope === 'partner' && !partnerSubdomain) && (
                      <span className="inline-flex items-center gap-1 text-[11.5px] text-[#7c8c84]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> 조회중...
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
                      <th className="px-2.5 py-3 min-w-[110px] font-bold">고객명</th>
                      <th className="px-2.5 py-3 min-w-[115px] font-bold">연락처</th>
                      <th className="px-2.5 py-3 min-w-[125px] font-bold">
                        {activeDateFieldLabel}
                      </th>
                      <th className="px-2.5 py-3 min-w-[215px] font-bold">
                        결합제품명 / 모델명
                      </th>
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
                          {hasExplicitEmptyProducts
                            ? '선택된 정산 대상 상품이 없습니다.'
                            : isPartnerUpstreamMode && !sourceSettlementId
                              ? '먼저 기준이 될 원청 정산요청서를 선택해 주세요.'
                              : isPartnerUpstreamMode
                                ? '선택한 원청 정산요청서에서 해당 파트너 소속 고객이 없습니다.'
                                : '해당 조건에 자동 추출된 CRM 고객 건이 없습니다.'}
                          <br />
                          <span className="text-[11.5px] mt-1 inline-block">
                            {hasExplicitEmptyProducts
                              ? '위 [정산 대상 상품 목록 선택]에서 포함할 상품명을 1개 이상 선택해 주세요.'
                              : isPartnerUpstreamMode
                                ? '다른 파트너/원청 요청서를 선택하거나 [CRM 직접 조회] 또는 [항목 수동 추가]를 이용해 보세요.'
                                : '다른 상품명을 선택하거나 조회 기간 변경, “기준일 미입력 건 포함” 체크 또는 [항목 수동 추가]를 이용해 보세요.'}
                          </span>
                        </td>
                      </tr>
                    ) : (
                      draftItems.map((row) => {
                        const isEditingName = !row.inquiryId || editingNameRowId === row.tempId;
                        return (
                          <tr
                            key={row.tempId}
                            className={
                              row.selected
                                ? 'bg-white hover:bg-[#f8fbf9]'
                                : 'bg-[#f8f9f8] opacity-50'
                            }
                          >
                            <td className="px-3 py-2.5 text-center align-middle">
                              <input
                                type="checkbox"
                                checked={row.selected}
                                onChange={(e) =>
                                  updateRow(row.tempId, { selected: e.target.checked })
                                }
                              />
                            </td>
                            <td className="px-2.5 py-2.5 align-middle">
                              {isEditingName ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={row.customerName}
                                    onChange={(e) =>
                                      updateRow(row.tempId, { customerName: e.target.value })
                                    }
                                    onBlur={() => {
                                      if (row.inquiryId) setEditingNameRowId(null);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' && row.inquiryId) {
                                        setEditingNameRowId(null);
                                      }
                                    }}
                                    autoFocus={editingNameRowId === row.tempId}
                                    placeholder="고객명"
                                    className="w-full h-8 px-2 border border-[#295e52]/50 rounded-[7px] text-[12px] font-bold text-[#193f39] focus:outline-none focus:border-[#295e52]"
                                  />
                                </div>
                              ) : (
                                <div className="flex items-center gap-1 group">
                                  <button
                                    type="button"
                                    onClick={() => setDetailInquiryId(row.inquiryId!)}
                                    className="text-left font-extrabold text-[#193f39] hover:text-[#295e52] hover:underline inline-flex items-center gap-1 cursor-pointer truncate max-w-[92px]"
                                    title="클릭하여 고객 상세 정보 보기"
                                  >
                                    <span className="truncate">{row.customerName}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0 text-[#7fa092] group-hover:text-[#295e52]" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingNameRowId(row.tempId)}
                                    className="p-0.5 rounded text-[#b0bbb5] hover:text-[#193f39] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                    title="고객명 직접 수정"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                            </td>
                            <td className="px-2.5 py-2.5 align-middle">
                              <input
                                type="text"
                                value={row.customerPhone}
                                onChange={(e) =>
                                  updateRow(row.tempId, { customerPhone: e.target.value })
                                }
                                placeholder="010-0000-0000"
                                className="w-full h-8 px-2 border border-[#e0e6e0] rounded-[7px] text-[12px] tabular-nums focus:outline-none focus:border-[#295e52]"
                              />
                            </td>
                            <td className="px-2.5 py-2.5 align-middle">
                              <input
                                type="date"
                                value={row.criteriaDate}
                                onChange={(e) =>
                                  updateRow(row.tempId, {
                                    criteriaDate: e.target.value,
                                    dateMissing: !e.target.value,
                                  })
                                }
                                className={`w-full h-8 px-2 border rounded-[7px] text-[12px] tabular-nums focus:outline-none focus:border-[#295e52] ${
                                  !row.criteriaDate
                                    ? 'border-[#e5c98a] bg-[#fffaf0]'
                                    : 'border-[#e0e6e0]'
                                }`}
                              />
                              {(row.dateMissing || !row.criteriaDate) && (
                                <span className="mt-0.5 inline-block px-1.5 py-0.2 rounded bg-[#fff3da] text-[#9a6511] text-[10px] font-bold">
                                  기준일 미입력
                                </span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 align-middle">
                              <div className="space-y-1">
                                <input
                                  type="text"
                                  value={row.applianceName}
                                  onChange={(e) =>
                                    updateRow(row.tempId, { applianceName: e.target.value })
                                  }
                                  placeholder="결합제품 / 가전명"
                                  className="w-full h-7 px-2 border border-[#e0e6e0] rounded-[6px] text-[12px] text-[#1f352e] font-medium focus:outline-none focus:border-[#295e52]"
                                />
                                <input
                                  type="text"
                                  value={row.modelName}
                                  onChange={(e) =>
                                    updateRow(row.tempId, { modelName: e.target.value })
                                  }
                                  placeholder="모델명 (예: WD523AWB)"
                                  className="w-full h-6 px-2 border border-[#eaefea] bg-[#f8faf8] rounded-[5px] text-[11px] font-mono text-[#52655d] focus:outline-none focus:border-[#295e52] focus:bg-white"
                                />
                              </div>
                            </td>
                            {productType === 'special299' && (
                              <td className="px-2.5 py-2.5 align-middle text-center">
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
                                <td className="px-2.5 py-2.5 align-middle">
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
                                <td className="px-2.5 py-2.5 align-middle text-center">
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
                            <td className="px-2.5 py-2.5 align-middle text-[#5b6f66] whitespace-nowrap">
                              {row.appliedRuleName}
                            </td>
                            <td className="px-2.5 py-2.5 align-middle">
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
                              {row.upstreamSettlementAmount !== undefined && (
                                <div className="text-[10.5px] text-[#75867e] text-right mt-0.5 tabular-nums">
                                  원청 {row.upstreamSettlementAmount.toLocaleString('ko-KR')}원
                                </div>
                              )}
                            </td>
                            <td className="px-2.5 py-2.5 align-middle text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftItems((prev) =>
                                    prev.filter((r) => r.tempId !== row.tempId)
                                  )
                                }
                                className="p-1.5 rounded-md text-[#99a59e] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                title="현재 정산서 목록에서만 제외 (고객관리 원본은 유지)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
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

      {/* 고객 상세 모달 */}
      {detailInquiryId && (
        <SettlementCustomerDetailModal
          inquiryId={detailInquiryId}
          sessionToken={adminToken}
          adminToken={adminToken}
          isAdmin={true}
          onClose={() => setDetailInquiryId(null)}
        />
      )}
    </>
  );
}
