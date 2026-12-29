import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { Id } from '../../../convex/_generated/dataModel';
import {
  X,
  Download,
  Mail,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  Save,
  Loader2,
  History,
  AlertTriangle,
  Edit3,
  Building2,
  CalendarDays,
  FileSpreadsheet,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';
import {
  SettlementStatus,
  getProductDisplayName,
  getStatusLabel,
} from '../../../convex/settlementCore';
import { downloadSettlementExcel } from '../../utils/settlementExcel';
import MoneyInput from './MoneyInput';
import SettlementCustomerDetailModal from './SettlementCustomerDetailModal';

interface SettlementDetailModalProps {
  settlementId: Id<'settlements'>;
  sessionToken: string;
  adminToken?: string;
  proxySubdomain?: string;
  isAdmin: boolean;
  footer?: any;
  onClose: () => void;
  onOpenEmail: (settlement: any) => void;
}

const ITEM_STATUS_STYLE: Record<string, string> = {
  completed: 'bg-[#e8f5ee] text-[#176143] border-[#b9dec9]',
  hold: 'bg-[#fef6e7] text-[#9a6511] border-[#f0d399]',
  excluded: 'bg-[#f4f5f4] text-[#7c8782] border-[#d9dfdc]',
  pending: 'bg-[#f5f7f6] text-[#3e544c] border-[#d6e0da]',
};

export default function SettlementDetailModal({
  settlementId,
  sessionToken,
  adminToken,
  proxySubdomain,
  isAdmin,
  footer,
  onClose,
  onOpenEmail,
}: SettlementDetailModalProps) {
  const detail = useQuery(api.settlements.getSettlementDetail, {
    sessionToken,
    proxySubdomain,
    settlementId,
  });

  const updateStatus = useMutation(api.settlements.updateSettlementStatus);
  const updateMeta = useMutation(api.settlements.updateSettlementMeta);
  const addItem = useMutation(api.settlements.addSettlementItem);
  const updateItem = useMutation(api.settlements.updateSettlementItem);
  const bulkDeleteItems = useMutation(api.settlements.bulkDeleteSettlementItems);
  const logExcelDownload = useMutation(api.settlements.logExcelDownload);

  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [statusVal, setStatusVal] = useState<SettlementStatus>('draft');
  const [paidAt, setPaidAt] = useState('');
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [statusMemo, setStatusMemo] = useState('');
  const [syncItemsCompleted, setSyncItemsCompleted] = useState(true);
  const [savingStatus, setSavingStatus] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [editingMeta, setEditingMeta] = useState(false);
  const [metaTitle, setMetaTitle] = useState('');
  const [metaPayer, setMetaPayer] = useState('');
  const [metaPayee, setMetaPayee] = useState('');
  const [metaScheduledPayDate, setMetaScheduledPayDate] = useState('');
  const [metaBank, setMetaBank] = useState('');
  const [metaMemo, setMetaMemo] = useState('');

  const [showAddItem, setShowAddItem] = useState(false);
  const [newItem, setNewItem] = useState({
    customerName: '',
    customerPhone: '',
    applianceName: '',
    modelName: '',
    criteriaDate: '',
    accountCount: 1,
    totalSubscriptionFee: 0,
    commissionRate: 9,
    settlementAmount: 480000,
    memo: '',
  });
  const [downloading, setDownloading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [detailInquiryId, setDetailInquiryId] = useState<Id<'inquiries'> | null>(null);

  useEffect(() => {
    if (!detail?.settlement) return;
    const s = detail.settlement;
    setStatusVal(s.status);
    setPaidAt(s.paidAt || '');
    setPaidAmount(
      s.paidAmount !== undefined ? String(s.paidAmount) : String(s.netPayableAmount ?? s.totalAmount)
    );
    setStatusMemo(s.memo || '');
    setMetaTitle(s.title);
    setMetaPayer(s.payerCompany);
    setMetaPayee(s.payeeCompany);
    setMetaScheduledPayDate(s.scheduledPayDate);
    setMetaBank(s.bankAccountInfo || '');
    setMetaMemo(s.memo || '');
    setNewItem((prev) => ({
      ...prev,
      criteriaDate: prev.criteriaDate || s.periodEnd,
      settlementAmount:
        s.productType === 'special299' ? 480000 : s.productType === 'living144' ? 1950000 : 0,
      commissionRate: s.productType === 'lg_subscribe' ? 9 : 0,
    }));
  }, [detail?.settlement]);

  if (detail === undefined) {
    return (
      <div className="fixed inset-0 z-[70] bg-[#0e1f1b]/45 backdrop-blur-[2px] flex items-center justify-center">
        <div className="bg-white rounded-2xl px-8 py-6 flex items-center gap-3 shadow-2xl border border-[#dce3db]">
          <Loader2 className="w-5 h-5 animate-spin text-[#295e52]" />
          <span className="text-[13.5px] font-semibold text-[#1f352e]">
            정산서를 불러오는 중입니다...
          </span>
        </div>
      </div>
    );
  }

  if (!detail) return null;

  const { settlement, items, histories } = detail;
  const isUpstream = settlement.scope === 'upstream';
  const isLg = settlement.productType === 'lg_subscribe';
  const isSpecial = settlement.productType === 'special299';
  const activeItems = items.filter((i) => i.itemStatus !== 'excluded');
  const activeSum = activeItems.reduce((acc, i) => acc + (i.settlementAmount || 0), 0);

  const handleDownloadExcel = async () => {
    setDownloading(true);
    try {
      const fileName = await downloadSettlementExcel({
        settlement,
        items,
        footer,
      });
      await logExcelDownload({
        sessionToken,
        proxySubdomain,
        settlementId: settlement._id,
        fileName,
      });
    } catch (err: any) {
      alert(err?.message || '엑셀 생성 중 오류가 발생했습니다.');
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveStatus = async () => {
    if (!adminToken) return;
    setSavingStatus(true);
    try {
      await updateStatus({
        adminToken,
        settlementId: settlement._id,
        status: statusVal,
        paidAt: paidAt || undefined,
        paidAmount: paidAmount !== '' ? Number(paidAmount) : undefined,
        memo: statusMemo,
        syncItemsCompleted,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2200);
    } catch (err: any) {
      alert(err?.message || '상태 저장 중 오류가 발생했습니다.');
    } finally {
      setSavingStatus(false);
    }
  };

  const handleSaveMeta = async () => {
    if (!adminToken) return;
    try {
      await updateMeta({
        adminToken,
        settlementId: settlement._id,
        title: metaTitle,
        payerCompany: metaPayer,
        payeeCompany: metaPayee,
        scheduledPayDate: metaScheduledPayDate,
        bankAccountInfo: metaBank,
        memo: metaMemo,
      });
      setEditingMeta(false);
    } catch (err: any) {
      alert(err?.message || '기본정보 저장 중 오류가 발생했습니다.');
    }
  };

  const handleAddItem = async () => {
    if (!adminToken || !newItem.customerName.trim()) {
      alert('고객명을 입력해 주세요.');
      return;
    }
    try {
      await addItem({
        adminToken,
        settlementId: settlement._id,
        item: {
          customerName: newItem.customerName.trim(),
          customerPhone: newItem.customerPhone.trim() || undefined,
          channelName: settlement.partnerName || '본사',
          productName: getProductDisplayName(settlement.productType),
          applianceName: newItem.applianceName.trim() || undefined,
          modelName: newItem.modelName.trim() || undefined,
          criteriaDate: newItem.criteriaDate || settlement.periodEnd,
          accountCount: isSpecial ? newItem.accountCount : undefined,
          totalSubscriptionFee: isLg ? newItem.totalSubscriptionFee : undefined,
          commissionRate: isLg ? newItem.commissionRate : undefined,
          appliedRuleName: isLg ? `총 구독료 × ${newItem.commissionRate}%` : '수동 추가',
          settlementAmount: Number(newItem.settlementAmount) || 0,
          memo: newItem.memo.trim() || undefined,
        },
      });
      setShowAddItem(false);
      setNewItem({
        customerName: '',
        customerPhone: '',
        applianceName: '',
        modelName: '',
        criteriaDate: settlement.periodEnd,
        accountCount: 1,
        totalSubscriptionFee: 0,
        commissionRate: 9,
        settlementAmount: isSpecial ? 480000 : settlement.productType === 'living144' ? 1950000 : 0,
        memo: '',
      });
    } catch (err: any) {
      alert(err?.message || '항목 추가 중 오류가 발생했습니다.');
    }
  };

  const handleBulkDeleteItems = async () => {
    if (!adminToken || selectedItemIds.length === 0) return;
    if (!window.confirm(`선택한 정산 항목 ${selectedItemIds.length}건을 삭제하시겠습니까?`)) return;
    try {
      await bulkDeleteItems({
        adminToken,
        settlementId: settlement._id,
        itemIds: selectedItemIds as Id<'settlement_items'>[],
      });
      setSelectedItemIds([]);
    } catch (err: any) {
      alert(err?.message || '삭제 중 오류가 발생했습니다.');
    }
  };

  const toggleAllItems = () => {
    if (selectedItemIds.length === items.length) {
      setSelectedItemIds([]);
    } else {
      setSelectedItemIds(items.map((i) => String(i._id)));
    }
  };

  const statusTone =
    settlement.status === 'completed'
      ? 'green'
      : settlement.status === 'requested' || settlement.status === 'sent'
        ? 'blue'
        : settlement.status === 'partial'
          ? 'teal'
          : settlement.status === 'hold'
            ? 'orange'
            : 'gray';

  return (
    <>
    <div className="fixed inset-0 z-[70] bg-[#0e1f1b]/50 backdrop-blur-[3px] flex items-center justify-center p-2 sm:p-3">
      <div className="bg-[#f5f6f3] rounded-[18px] border border-[#cbd6ce] shadow-[0_24px_60px_-15px_rgba(15,35,30,0.4)] w-full max-w-[1280px] h-[95vh] max-h-[96vh] flex flex-col overflow-hidden">
        {/* Refined Header */}
        <div className="bg-[#193f39] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3 shrink-0 border-b border-[#112c27]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="px-2 py-0.5 rounded-md bg-white/12 text-[#e8f0ec] tracking-wide">
                {settlement.documentType === 'request' ? '정산요청서' : '정산내역서'}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#295e52] text-[#dcebe4]">
                {getProductDisplayName(settlement.productType)}
                {settlement.productType === 'living144' ? ` · ${settlement.round}회차` : ''}
              </span>
              <span className="font-mono text-[#9eb7ac]">{settlement.statementNo}</span>
              {settlement.sourceStatementNo && (
                <span className="px-2 py-0.5 rounded-md bg-[#2a506f] text-[#dcebf7] font-mono text-[10.5px]">
                  원청 기준: {settlement.sourceStatementNo}
                </span>
              )}
            </div>
            <h2 className="text-[19px] font-extrabold tracking-tight mt-1.5 truncate">
              {settlement.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={downloading}
              className="h-9 px-3.5 rounded-[9px] bg-white/10 hover:bg-white/18 border border-white/15 text-white text-[12.5px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {downloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4 text-[#a8e2c2]" />
              )}
              엑셀 다운로드
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onOpenEmail(settlement)}
                className="h-9 px-4 rounded-[9px] bg-[#b99a61] hover:bg-[#a6874e] text-white text-[12.5px] font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <Mail className="w-4 h-4" />
                이메일 발송
              </button>
            )}
            <div className="w-px h-5 bg-white/15 mx-1" />
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-[9px] text-[#b7cbc1] hover:text-white hover:bg-white/12 transition-colors cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 flex flex-col">
          {/* Unified Executive Summary Strip */}
          <div className="bg-white rounded-[14px] border border-[#dfe6de] shadow-[0_1px_2px_rgba(25,63,57,0.03)] overflow-hidden grid grid-cols-2 lg:grid-cols-12 shrink-0">
            <div className="lg:col-span-3 p-4 border-b lg:border-b-0 lg:border-r border-[#edf1ec] flex flex-col justify-between">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#75867e]">
                <Building2 className="w-3.5 h-3.5 text-[#295e52]" />
                거래처 (지급 → 수령)
              </div>
              <div className="mt-2">
                <div className="flex items-center gap-1.5 text-[13px] font-bold text-[#193f39] flex-wrap">
                  <span>{settlement.payerCompany}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#8ea097]" />
                  <span>{settlement.payeeCompany}</span>
                </div>
                <div className="text-[11px] text-[#7a8b83] mt-1 tabular-nums">
                  대상기간: {settlement.periodStart} ~ {settlement.periodEnd}
                </div>
                {settlement.criteriaSummary && (
                  <div className="text-[10.5px] text-[#5e736a] mt-0.5 truncate" title={settlement.criteriaSummary}>
                    {settlement.criteriaSummary}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-2 p-4 border-b lg:border-b-0 border-l lg:border-l-0 lg:border-r border-[#edf1ec] flex flex-col justify-between">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#75867e]">
                <CalendarDays className="w-3.5 h-3.5 text-[#295e52]" />
                지급 예정일
              </div>
              <div className="mt-2">
                <div className="text-[16px] font-extrabold text-[#193f39] tabular-nums">
                  {settlement.scheduledPayDate}
                </div>
                {settlement.holidayAdjustedNote ? (
                  <div className="text-[10.5px] text-[#946218] font-semibold mt-0.5 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    직전 영업일 보정
                  </div>
                ) : (
                  <div className="text-[11px] text-[#7a8b83] mt-0.5">정상 영업일 기준</div>
                )}
              </div>
            </div>

            <div className="lg:col-span-2 p-4 border-b sm:border-b-0 lg:border-r border-[#edf1ec] flex flex-col justify-between">
              <div className="text-[11px] font-bold text-[#75867e]">공급가액 / 부가세</div>
              <div className="mt-2">
                <div className="text-[15px] font-bold text-[#1f352e] tabular-nums">
                  {settlement.totalSupplyAmount.toLocaleString('ko-KR')}원
                </div>
                <div className="text-[11px] text-[#7a8b83] mt-0.5 tabular-nums">
                  VAT {settlement.totalVatAmount.toLocaleString('ko-KR')}원 (
                  {settlement.vatIncluded ? '포함' : '별도'})
                </div>
              </div>
            </div>

            <div className="lg:col-span-2 p-4 border-l sm:border-l-0 lg:border-r border-[#edf1ec] flex flex-col justify-between">
              <div className="text-[11px] font-bold text-[#75867e]">
                {isUpstream ? '입금(수령) 상태' : '지급 상태'}
              </div>
              <div className="mt-2">
                <span className={`adm-pill ${statusTone} font-bold`}>
                  {getStatusLabel(settlement.status, settlement.scope)}
                </span>
                <div className="text-[11px] text-[#7a8b83] mt-1 tabular-nums">
                  {settlement.paidAt
                    ? `${isUpstream ? '입금' : '지급'}: ${settlement.paidAt}`
                    : '일자 미기록'}
                </div>
              </div>
            </div>

            <div className="col-span-2 lg:col-span-3 p-4 bg-[#193f39] text-white flex flex-col justify-between">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#adc4b9]">
                <span>총 정산금액</span>
                <span className="px-2 py-0.5 rounded-full bg-white/12 text-white text-[10.5px] font-bold tabular-nums">
                  유효 {settlement.itemCount}건
                </span>
              </div>
              <div className="mt-1.5">
                <div className="text-[22px] font-extrabold tracking-tight tabular-nums leading-tight">
                  {settlement.totalAmount.toLocaleString('ko-KR')}
                  <span className="text-[14px] font-semibold ml-1 text-[#cfe0d7]">원</span>
                </div>
                {(settlement.withholdingTaxAmount || 0) > 0 ? (
                  <div className="text-[11px] text-[#f3d9a4] mt-0.5 tabular-nums">
                    실지급예정 {(settlement.netPayableAmount ?? settlement.totalAmount).toLocaleString('ko-KR')}원
                  </div>
                ) : (
                  <div className="text-[11px] text-[#9eb7ac] mt-0.5">
                    {settlement.bankAccountInfo ? settlement.bankAccountInfo : '입금 계좌 미등록'}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Admin Status & Payment Recording Bar */}
          {isAdmin && (
            <div className="bg-white rounded-[14px] border border-[#dfe6de] shadow-[0_1px_2px_rgba(25,63,57,0.03)] overflow-hidden shrink-0">
              <div className="px-5 py-3 bg-[#f9faf8] border-b border-[#edf1ec] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12.5px] font-bold text-[#193f39]">
                  <CheckCircle2 className="w-4 h-4 text-[#295e52]" />
                  {isUpstream ? '수령(입금) 상태 및 입금일 관리' : '지급 상태 및 지급일 관리'}
                  {savedNotice && (
                    <span className="ml-2 px-2 py-0.5 rounded-full bg-[#e6f4ec] text-[#176143] text-[11px] font-bold">
                      저장되었습니다
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingMeta((v) => !v)}
                  className="text-[11.5px] font-bold text-[#295e52] hover:bg-[#eaf1ec] px-2.5 py-1 rounded-md inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {editingMeta ? '기본정보 편집 닫기' : '문서정보 · 계좌 수정'}
                </button>
              </div>

              {editingMeta && (
                <div className="px-5 py-4 bg-[#f2f6f3] border-b border-[#dde5de] grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">문서 제목</label>
                    <input
                      value={metaTitle}
                      onChange={(e) => setMetaTitle(e.target.value)}
                      className="w-full h-9 px-3 rounded-[8px] border border-[#cfd9d2] bg-white text-[12.5px] focus:outline-none focus:border-[#295e52]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">지급 업체</label>
                    <input
                      value={metaPayer}
                      onChange={(e) => setMetaPayer(e.target.value)}
                      className="w-full h-9 px-3 rounded-[8px] border border-[#cfd9d2] bg-white text-[12.5px] focus:outline-none focus:border-[#295e52]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">받는 업체</label>
                    <input
                      value={metaPayee}
                      onChange={(e) => setMetaPayee(e.target.value)}
                      className="w-full h-9 px-3 rounded-[8px] border border-[#cfd9d2] bg-white text-[12.5px] focus:outline-none focus:border-[#295e52]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">지급 예정일</label>
                    <input
                      type="date"
                      value={metaScheduledPayDate}
                      onChange={(e) => setMetaScheduledPayDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-[8px] border border-[#cfd9d2] bg-white text-[12.5px] focus:outline-none focus:border-[#295e52]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">입금/지급 계좌</label>
                    <input
                      value={metaBank}
                      onChange={(e) => setMetaBank(e.target.value)}
                      placeholder="은행 / 계좌번호 / 예금주"
                      className="w-full h-9 px-3 rounded-[8px] border border-[#cfd9d2] bg-white text-[12.5px] focus:outline-none focus:border-[#295e52]"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={handleSaveMeta}
                      className="adm-btn primary w-full justify-center h-9"
                    >
                      <Save className="w-3.5 h-3.5" /> 문서정보 저장
                    </button>
                  </div>
                </div>
              )}

              <div className="p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-bold text-[#5d6f67] mb-1">진행 상태</label>
                  <select
                    value={statusVal}
                    onChange={(e) => setStatusVal(e.target.value as SettlementStatus)}
                    className="w-full h-9 px-2.5 rounded-[8px] border border-[#d4ddd6] bg-white text-[12.5px] font-bold text-[#1f352e] focus:outline-none focus:border-[#295e52]"
                  >
                    <option value="draft">작성중</option>
                    <option value={isUpstream ? 'requested' : 'sent'}>
                      {isUpstream ? '정산요청완료' : '내역서발송'}
                    </option>
                    <option value="partial">{isUpstream ? '일부입금' : '일부지급'}</option>
                    <option value="completed">{isUpstream ? '입금완료' : '지급완료'}</option>
                    <option value="hold">보류</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-bold text-[#5d6f67] mb-1">
                    {isUpstream ? '실제 입금일' : '실제 지급일'}
                  </label>
                  <input
                    type="date"
                    value={paidAt}
                    onChange={(e) => setPaidAt(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-[8px] border border-[#d4ddd6] bg-white text-[12.5px] tabular-nums focus:outline-none focus:border-[#295e52]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-bold text-[#5d6f67] mb-1">
                    {isUpstream ? '실 입금액' : '실 지급액'}
                  </label>
                  <div className="relative">
                    <MoneyInput
                      value={paidAmount}
                      allowEmpty
                      onValueChange={(num, formatted) =>
                        setPaidAmount(formatted === '' ? '' : String(num))
                      }
                      placeholder="0"
                      className="w-full h-9 pl-2.5 pr-7 rounded-[8px] border border-[#d4ddd6] bg-white text-right text-[13px] font-extrabold text-[#193f39] focus:outline-none focus:border-[#295e52]"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11.5px] font-semibold text-[#86968e]">
                      원
                    </span>
                  </div>
                </div>
                <div className="md:col-span-4">
                  <label className="block text-[11px] font-bold text-[#5d6f67] mb-1">
                    상태 · 입금 메모
                  </label>
                  <input
                    type="text"
                    value={statusMemo}
                    onChange={(e) => setStatusMemo(e.target.value)}
                    placeholder="예: 기업은행 계좌 입금 확인"
                    className="w-full h-9 px-3 rounded-[8px] border border-[#d4ddd6] bg-white text-[12.5px] focus:outline-none focus:border-[#295e52]"
                  />
                </div>
                <div className="md:col-span-2">
                  <button
                    type="button"
                    disabled={savingStatus}
                    onClick={handleSaveStatus}
                    className="adm-btn primary w-full justify-center h-9"
                  >
                    {savingStatus ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    상태 저장
                  </button>
                </div>
              </div>

              {statusVal === 'completed' && (
                <div className="px-4 pb-3 -mt-1">
                  <label className="inline-flex items-center gap-1.5 text-[11.5px] text-[#51675e] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={syncItemsCompleted}
                      onChange={(e) => setSyncItemsCompleted(e.target.checked)}
                    />
                    완료 저장 시 대기 중인 상세 항목도 함께 완료({paidAt || '오늘'}) 처리
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Detail Items Table */}
          <div className="bg-white rounded-[14px] border border-[#dfe6de] shadow-[0_1px_2px_rgba(25,63,57,0.03)] overflow-hidden flex-1 min-h-[320px] flex flex-col">
            <div className="px-5 py-3.5 border-b border-[#edf1ec] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <h3 className="text-[14px] font-extrabold text-[#193f39]">상세 정산 내역</h3>
                <span className="px-2 py-0.5 rounded-full bg-[#edf3ef] text-[#295e52] text-[11px] font-bold tabular-nums">
                  {items.length}건
                </span>
                {isAdmin && (
                  <span className="text-[11px] text-[#8a9891] hidden sm:inline">
                    · 고객명 클릭 시 상세 모달 · 금액 클릭 시 수정 후 자동 저장
                  </span>
                )}
              </div>
              {isAdmin && (
                <div className="flex items-center gap-2">
                  {selectedItemIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleBulkDeleteItems}
                      className="adm-btn small danger"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> 선택 삭제 ({selectedItemIds.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAddItem((v) => !v)}
                    className="adm-btn small primary"
                  >
                    <Plus className="w-3.5 h-3.5" /> 항목 추가
                  </button>
                </div>
              )}
            </div>

            {isAdmin && showAddItem && (
              <div className="p-4 bg-[#f2f6f3] border-b border-[#dde5de] grid grid-cols-2 md:grid-cols-7 gap-2.5 items-end shrink-0">
                <div>
                  <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">고객명 *</label>
                  <input
                    value={newItem.customerName}
                    onChange={(e) => setNewItem({ ...newItem, customerName: e.target.value })}
                    placeholder="홍길동"
                    className="w-full h-9 px-2.5 rounded-[8px] border border-[#cfd9d2] bg-white text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">연락처</label>
                  <input
                    value={newItem.customerPhone}
                    onChange={(e) => setNewItem({ ...newItem, customerPhone: e.target.value })}
                    placeholder="010-0000-0000"
                    className="w-full h-9 px-2.5 rounded-[8px] border border-[#cfd9d2] bg-white text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">결합/구독 제품</label>
                  <input
                    value={newItem.applianceName}
                    onChange={(e) => setNewItem({ ...newItem, applianceName: e.target.value })}
                    placeholder="제품명"
                    className="w-full h-9 px-2.5 rounded-[8px] border border-[#cfd9d2] bg-white text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">모델명</label>
                  <input
                    value={newItem.modelName}
                    onChange={(e) => setNewItem({ ...newItem, modelName: e.target.value })}
                    placeholder="예: WD523AWB"
                    className="w-full h-9 px-2.5 rounded-[8px] border border-[#cfd9d2] bg-white text-[12px] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">기준일</label>
                  <input
                    type="date"
                    value={newItem.criteriaDate}
                    onChange={(e) => setNewItem({ ...newItem, criteriaDate: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-[8px] border border-[#cfd9d2] bg-white text-[12px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#4a5e56] mb-1">정산금액</label>
                  <div className="relative">
                    <MoneyInput
                      value={newItem.settlementAmount}
                      onValueChange={(num) => setNewItem({ ...newItem, settlementAmount: num })}
                      className="w-full h-9 pl-2.5 pr-7 rounded-[8px] border border-[#cfd9d2] bg-white text-right font-bold text-[12.5px]"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[#86968e]">
                      원
                    </span>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="adm-btn small primary flex-1 justify-center h-9"
                  >
                    추가
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddItem(false)}
                    className="adm-btn small h-9"
                  >
                    취소
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-auto flex-1">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead className="bg-[#f4f7f4] text-[#495e56] border-b border-[#e3e9e2] sticky top-0 z-10 text-[11.5px]">
                  <tr>
                    {isAdmin && (
                      <th className="px-3 py-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={items.length > 0 && selectedItemIds.length === items.length}
                          onChange={toggleAllItems}
                        />
                      </th>
                    )}
                    <th className="px-2.5 py-3 w-10 text-center font-bold">No</th>
                    <th className="px-3 py-3 font-bold">고객명</th>
                    <th className="px-3 py-3 font-bold">연락처</th>
                    <th className="px-3 py-3 font-bold">기준일</th>
                    <th className="px-3 py-3 font-bold">채널</th>
                    <th className="px-3 py-3 font-bold">결합제품명 / 모델명</th>
                    {isSpecial && <th className="px-2.5 py-3 text-center font-bold">구좌</th>}
                    {isLg && (
                      <>
                        <th className="px-3 py-3 text-right font-bold">총 구독료</th>
                        <th className="px-2.5 py-3 text-center font-bold">비율</th>
                      </>
                    )}
                    <th className="px-3 py-3 font-bold">적용 정산기준</th>
                    <th className="px-3 py-3 text-right font-bold w-36">정산금액</th>
                    <th className="px-3 py-3 text-center font-bold w-28">항목상태</th>
                    <th className="px-3 py-3 font-bold">비고</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eff2ee]">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={14} className="py-14 text-center text-[#86938c] text-[13px]">
                        등록된 상세 정산 내역이 없습니다.
                      </td>
                    </tr>
                  ) : (
                    items.map((item, idx) => {
                      const isSelected = selectedItemIds.includes(String(item._id));
                      const isExcluded = item.itemStatus === 'excluded';
                      return (
                        <tr
                          key={item._id}
                          className={`transition-colors ${
                            isSelected
                              ? 'bg-[#eff6f2]'
                              : isExcluded
                                ? 'bg-[#fafafa] opacity-60'
                                : 'hover:bg-[#f8fbf9]'
                          }`}
                        >
                          {isAdmin && (
                            <td className="px-3 py-3 text-center">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  const idStr = String(item._id);
                                  setSelectedItemIds((prev) =>
                                    e.target.checked
                                      ? [...prev, idStr]
                                      : prev.filter((x) => x !== idStr)
                                  );
                                }}
                              />
                            </td>
                          )}
                          <td className="px-2.5 py-3 text-center text-[#8b9992] tabular-nums text-[12px]">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-3 font-bold text-[#193f39] whitespace-nowrap">
                            {item.inquiryId ? (
                              <button
                                type="button"
                                onClick={() => setDetailInquiryId(item.inquiryId!)}
                                className="inline-flex items-center gap-1 hover:text-[#295e52] hover:underline cursor-pointer group"
                                title="클릭하여 고객 상세 정보 보기"
                              >
                                <span>{item.customerName}</span>
                                <ExternalLink className="w-3 h-3 text-[#7fa092] group-hover:text-[#295e52]" />
                              </button>
                            ) : (
                              item.customerName
                            )}
                          </td>
                          <td className="px-3 py-3 text-[#52655d] tabular-nums whitespace-nowrap">
                            {item.customerPhone || '-'}
                          </td>
                          <td className="px-3 py-3 text-[#52655d] tabular-nums whitespace-nowrap">
                            {item.criteriaDate || (
                              <span className="inline-flex px-1.5 py-0.5 rounded bg-[#fff3da] text-[#9a6511] text-[11px] font-bold">
                                미입력
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span className="inline-flex px-2 py-0.5 rounded-md bg-[#f1f4f1] text-[#455a52] text-[11px] font-semibold">
                              {item.channelName || '본사'}
                            </span>
                          </td>
                          <td className="px-3 py-3 max-w-[280px] text-[#263d36]">
                            <div
                              className="font-semibold text-[#1f352e] truncate"
                              title={item.applianceName || item.productName}
                            >
                              {item.applianceName || item.productName}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                              {item.modelName && (
                                <span
                                  className="inline-flex px-1.5 py-0.2 rounded bg-[#eef3ef] text-[#355348] font-mono text-[10.5px] font-semibold"
                                  title={`모델명: ${item.modelName}`}
                                >
                                  {item.modelName}
                                </span>
                              )}
                              {item.applianceName &&
                                item.productName &&
                                item.applianceName !== item.productName && (
                                  <span className="text-[10.5px] text-[#7b8b83] truncate max-w-[160px]">
                                    {item.productName}
                                  </span>
                                )}
                            </div>
                          </td>
                          {isSpecial && (
                            <td className="px-2.5 py-3 text-center font-bold text-[#295e52] whitespace-nowrap">
                              {item.accountCount || 1}구좌
                            </td>
                          )}
                          {isLg && (
                            <>
                              <td className="px-3 py-3 text-right tabular-nums text-[#435850]">
                                {(item.totalSubscriptionFee || 0).toLocaleString('ko-KR')}원
                              </td>
                              <td className="px-2.5 py-3 text-center font-bold text-[#295e52] tabular-nums">
                                {item.commissionRate ?? 0}%
                              </td>
                            </>
                          )}
                          <td className="px-3 py-3 text-[#63766e] text-[12px] whitespace-nowrap">
                            {item.appliedRuleName || '-'}
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap">
                            {isAdmin ? (
                              <div className="relative inline-flex items-center">
                                <MoneyInput
                                  value={item.settlementAmount}
                                  onCommit={(v) => {
                                    if (
                                      Number.isFinite(v) &&
                                      v !== item.settlementAmount &&
                                      adminToken
                                    ) {
                                      void updateItem({
                                        adminToken,
                                        itemId: item._id,
                                        settlementAmount: v,
                                      });
                                    }
                                  }}
                                  className="w-32 h-8 pl-2.5 pr-6 rounded-[7px] border border-transparent hover:border-[#cfd9d2] focus:border-[#295e52] focus:bg-white bg-[#f6f8f6] text-right font-extrabold text-[#193f39] text-[12.5px] focus:outline-none transition-colors"
                                />
                                <span className="pointer-events-none absolute right-2 text-[11px] font-medium text-[#8a9891]">
                                  원
                                </span>
                              </div>
                            ) : (
                              <span className="font-extrabold text-[#193f39] tabular-nums">
                                {item.settlementAmount.toLocaleString('ko-KR')}원
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            {isAdmin ? (
                              <select
                                value={item.itemStatus}
                                onChange={(e) => {
                                  if (!adminToken) return;
                                  void updateItem({
                                    adminToken,
                                    itemId: item._id,
                                    itemStatus: e.target.value as any,
                                    itemPaidAt:
                                      e.target.value === 'completed'
                                        ? new Date(Date.now() + 9 * 60 * 60 * 1000)
                                            .toISOString()
                                            .slice(0, 10)
                                        : undefined,
                                  });
                                }}
                                className={`h-7 px-2 rounded-full border text-[11px] font-bold cursor-pointer focus:outline-none ${
                                  ITEM_STATUS_STYLE[item.itemStatus] || ITEM_STATUS_STYLE.pending
                                }`}
                              >
                                <option value="pending">대기</option>
                                <option value="completed">
                                  {isUpstream ? '입금완료' : '지급완료'}
                                </option>
                                <option value="hold">보류</option>
                                <option value="excluded">제외</option>
                              </select>
                            ) : (
                              <span
                                className={`adm-pill ${
                                  item.itemStatus === 'completed'
                                    ? 'green'
                                    : item.itemStatus === 'hold'
                                      ? 'orange'
                                      : 'gray'
                                }`}
                              >
                                {item.itemStatus === 'completed'
                                  ? '지급완료'
                                  : item.itemStatus === 'hold'
                                    ? '보류'
                                    : item.itemStatus === 'excluded'
                                      ? '제외'
                                      : '대기'}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-[#778780] max-w-[140px] truncate">
                            {item.memo || '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Clean Table Summary Footer */}
            {items.length > 0 && (
              <div className="px-5 py-3 bg-[#f4f7f4] border-t border-[#e0e8e1] flex flex-wrap items-center justify-between gap-2 text-[12.5px] shrink-0">
                <span className="text-[#52655d] font-semibold tabular-nums">
                  합계 (유효 <b className="text-[#193f39]">{activeItems.length}건</b>
                  {items.length !== activeItems.length && (
                    <span className="text-[#8a9891] ml-1">
                      / 제외 {items.length - activeItems.length}건
                    </span>
                  )}
                  )
                </span>
                <div className="flex items-center gap-4 tabular-nums">
                  <span className="text-[#6a7d75] text-[12px]">
                    공급가 {settlement.totalSupplyAmount.toLocaleString('ko-KR')}원 · VAT{' '}
                    {settlement.totalVatAmount.toLocaleString('ko-KR')}원
                  </span>
                  <span className="text-[15px] font-extrabold text-[#193f39]">
                    총 {activeSum.toLocaleString('ko-KR')}원
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Sleek Collapsible History Timeline */}
          <div className="bg-white rounded-[14px] border border-[#dfe6de] shadow-[0_1px_2px_rgba(25,63,57,0.03)] overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              className="w-full px-5 py-3 flex items-center justify-between hover:bg-[#f9faf8] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#193f39]">
                <History className="w-4 h-4 text-[#295e52]" />
                처리 히스토리
                <span className="px-2 py-0.5 rounded-full bg-[#edf3ef] text-[#295e52] text-[11px] font-bold tabular-nums">
                  {histories.length}건
                </span>
              </div>
              {historyOpen ? (
                <ChevronUp className="w-4 h-4 text-[#7c8c84]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#7c8c84]" />
              )}
            </button>

            {historyOpen && (
              <div className="px-5 pb-4 pt-1 border-t border-[#eff2ee]">
                {histories.length === 0 ? (
                  <div className="text-[12px] text-[#86938c] py-3">기록된 히스토리가 없습니다.</div>
                ) : (
                  <div className="max-h-[200px] overflow-y-auto pr-1 pt-2 relative">
                    <div className="absolute left-[7px] top-4 bottom-4 w-px bg-[#e0e8e1]" />
                    <div className="space-y-2.5">
                      {histories.map((h) => (
                        <div
                          key={h._id}
                          className="relative pl-6 flex items-start justify-between gap-4 text-[12px]"
                        >
                          <span className="absolute left-[3px] top-1.5 w-[9px] h-[9px] rounded-full bg-[#295e52] ring-4 ring-white" />
                          <div className="min-w-0">
                            <div className="font-bold text-[#1f352e]">{h.title}</div>
                            <div className="text-[#63766e] mt-0.5 break-all">{h.detail}</div>
                          </div>
                          <div className="text-right text-[11px] text-[#83928a] shrink-0 tabular-nums">
                            <span className="inline-flex px-1.5 py-0.5 rounded bg-[#f1f5f2] text-[#3a5249] font-semibold">
                              {h.actor}
                            </span>
                            <div className="flex items-center gap-1 justify-end mt-0.5">
                              <Clock className="w-3 h-3" />
                              {new Date(h.createdAt + 9 * 60 * 60 * 1000)
                                .toISOString()
                                .replace('T', ' ')
                                .slice(0, 16)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>

    {detailInquiryId && (
      <SettlementCustomerDetailModal
        inquiryId={detailInquiryId}
        sessionToken={sessionToken}
        adminToken={adminToken}
        proxySubdomain={proxySubdomain}
        isAdmin={isAdmin}
        onClose={() => setDetailInquiryId(null)}
      />
    )}
    </>
  );
}
