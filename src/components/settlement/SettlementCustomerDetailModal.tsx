import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { Id } from '../../../convex/_generated/dataModel';
import {
  X,
  Loader2,
  Phone,
  Copy,
  Check,
  Calendar,
  Package,
  MapPin,
  FileText,
  History,
  Edit3,
  Save,
  Building2,
  Tag,
} from 'lucide-react';

interface SettlementCustomerDetailModalProps {
  inquiryId: Id<'inquiries'>;
  sessionToken: string;
  adminToken?: string;
  proxySubdomain?: string;
  isAdmin: boolean;
  onClose: () => void;
}

function getStatusBadgeClass(status?: string): string {
  const s = String(status || '');
  if (s.includes('완료') || s.includes('확정') || s.includes('성공')) {
    return 'bg-[#e8f5ee] text-[#176143] border-[#b9dec9]';
  }
  if (s.includes('취소') || s.includes('거절') || s.includes('불가') || s.includes('해약')) {
    return 'bg-[#fef0ee] text-[#b42318] border-[#f6c7c1]';
  }
  if (s.includes('진행') || s.includes('상담') || s.includes('안내')) {
    return 'bg-[#eef4fb] text-[#1f4e8c] border-[#c8dcf4]';
  }
  return 'bg-[#f3f5f3] text-[#455a52] border-[#d7dfd9]';
}

export default function SettlementCustomerDetailModal({
  inquiryId,
  sessionToken,
  adminToken,
  proxySubdomain,
  isAdmin,
  onClose,
}: SettlementCustomerDetailModalProps) {
  const customer = useQuery(api.settlements.getInquiryDetailForSettlement, {
    sessionToken,
    proxySubdomain,
    inquiryId,
  });

  const quickUpdate = useMutation(api.settlements.quickUpdateInquiryFromSettlement);

  const [copiedPhone, setCopiedPhone] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [form, setForm] = useState({
    deliveryDate: '',
    newRegDate: '',
    appliance: '',
    lgSubscribeModel: '',
    account: '',
    note: '',
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  useEffect(() => {
    if (!customer) return;
    setForm({
      deliveryDate: customer.deliveryDate || '',
      newRegDate: customer.newRegDate || '',
      appliance: customer.appliance || '',
      lgSubscribeModel: customer.lgSubscribeModel || '',
      account: customer.account || '',
      note: customer.note || '',
    });
  }, [customer]);

  const handleCopyPhone = async (phone?: string) => {
    if (!phone) return;
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSave = async () => {
    if (!adminToken) return;
    setSaving(true);
    try {
      await quickUpdate({
        adminToken,
        inquiryId,
        deliveryDate: form.deliveryDate,
        newRegDate: form.newRegDate,
        appliance: form.appliance,
        lgSubscribeModel: form.lgSubscribeModel,
        account: form.account,
        note: form.note,
      });
      setEditing(false);
      setSavedMsg(true);
      setTimeout(() => setSavedMsg(false), 2000);
    } catch (err: any) {
      alert(err?.message || '고객 정보 저장 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-[#0b1815]/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#f5f6f3] rounded-[16px] border border-[#cbd6ce] shadow-[0_28px_64px_-16px_rgba(10,28,24,0.48)] w-full max-w-[760px] max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#193f39] text-white px-5 py-4 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10.5px] uppercase tracking-[0.14em] text-[#9eb7ac] font-bold">
                CUSTOMER DETAIL
              </span>
              {customer && (
                <span
                  className={`inline-flex px-2 py-0.5 rounded-full border text-[11px] font-bold ${getStatusBadgeClass(
                    customer.status
                  )}`}
                >
                  {customer.status}
                </span>
              )}
              {savedMsg && (
                <span className="inline-flex px-2 py-0.5 rounded-full bg-[#e6f4ec] text-[#176143] text-[11px] font-bold">
                  저장됨
                </span>
              )}
            </div>
            {customer ? (
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="text-[19px] font-extrabold tracking-tight">{customer.name}</h3>
                <div className="flex items-center gap-1.5 text-[13px] text-[#d9e7e0] tabular-nums">
                  <Phone className="w-3.5 h-3.5 text-[#9eb7ac]" />
                  <span>{customer.phone || '-'}</span>
                  {customer.phone && (
                    <button
                      type="button"
                      onClick={() => handleCopyPhone(customer.phone)}
                      className="p-1 rounded hover:bg-white/15 text-[#cfe0d7] transition-colors cursor-pointer"
                      title="연락처 복사"
                    >
                      {copiedPhone ? (
                        <Check className="w-3.5 h-3.5 text-[#93e6b8]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <h3 className="text-[17px] font-extrabold mt-1">고객 상세 정보</h3>
            )}
            {customer && (
              <div className="text-[11.5px] text-[#b4c8be] mt-1 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <Building2 className="w-3 h-3" />
                  {customer.channelName}
                </span>
                <span>·</span>
                <span className="tabular-nums">
                  접수일시 {new Date(customer.createdAt).toLocaleString('ko-KR')}
                </span>
                {customer.trafficLabel && (
                  <>
                    <span>·</span>
                    <span>유입: {customer.trafficLabel}</span>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isAdmin && adminToken && customer && (
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="h-8 px-3 rounded-[8px] bg-white/12 hover:bg-white/20 text-white text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                {editing ? '수정 취소' : '일정·제품 수정'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-[8px] text-[#b7cbc1] hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {customer === undefined ? (
            <div className="py-16 flex items-center justify-center gap-2.5 text-[#52655d]">
              <Loader2 className="w-5 h-5 animate-spin text-[#295e52]" />
              <span className="text-[13px] font-semibold">고객 정보를 불러오는 중...</span>
            </div>
          ) : customer === null ? (
            <div className="py-16 text-center text-[#7c8c84] text-[13px]">
              해당 고객 정보를 찾을 수 없거나 삭제되었습니다.
            </div>
          ) : (
            <>
              {/* Quick Edit Form (Admin only) */}
              {editing && isAdmin && adminToken && (
                <div className="bg-[#edf5f0] border border-[#b7d4c4] rounded-[12px] p-4 space-y-3">
                  <div className="text-[12.5px] font-extrabold text-[#193f39]">
                    고객 일정 · 제품 정보 빠른 수정 (고객관리 원본에 즉시 반영)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-[#495e56] mb-1">
                        배송완료 / 설치완료일
                      </label>
                      <input
                        type="date"
                        value={form.deliveryDate}
                        onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })}
                        className="w-full h-9 px-2.5 rounded-[8px] border border-[#c3d6cb] bg-white text-[12.5px] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#495e56] mb-1">
                        신규접수일
                      </label>
                      <input
                        type="date"
                        value={form.newRegDate}
                        onChange={(e) => setForm({ ...form, newRegDate: e.target.value })}
                        className="w-full h-9 px-2.5 rounded-[8px] border border-[#c3d6cb] bg-white text-[12.5px] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#495e56] mb-1">
                        결합제품 / 가전명
                      </label>
                      <input
                        type="text"
                        value={form.appliance}
                        onChange={(e) => setForm({ ...form, appliance: e.target.value })}
                        placeholder="결합 가전/제품명"
                        className="w-full h-9 px-2.5 rounded-[8px] border border-[#c3d6cb] bg-white text-[12.5px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#495e56] mb-1">
                        모델명
                      </label>
                      <input
                        type="text"
                        value={form.lgSubscribeModel}
                        onChange={(e) => setForm({ ...form, lgSubscribeModel: e.target.value })}
                        placeholder="예: WD523AWB"
                        className="w-full h-9 px-2.5 rounded-[8px] border border-[#c3d6cb] bg-white text-[12.5px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#495e56] mb-1">
                        구좌수
                      </label>
                      <input
                        type="text"
                        value={form.account}
                        onChange={(e) => setForm({ ...form, account: e.target.value })}
                        placeholder="예: 1구좌, 2구좌"
                        className="w-full h-9 px-2.5 rounded-[8px] border border-[#c3d6cb] bg-white text-[12.5px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#495e56] mb-1">
                        메모
                      </label>
                      <input
                        type="text"
                        value={form.note}
                        onChange={(e) => setForm({ ...form, note: e.target.value })}
                        placeholder="고객 메모"
                        className="w-full h-9 px-2.5 rounded-[8px] border border-[#c3d6cb] bg-white text-[12.5px]"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="adm-btn small"
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSave}
                      className="adm-btn small primary"
                    >
                      {saving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      저장하기
                    </button>
                  </div>
                </div>
              )}

              {/* Product & Model */}
              <div className="bg-white rounded-[12px] border border-[#dfe6de] p-4 space-y-3">
                <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#193f39]">
                  <Package className="w-4 h-4 text-[#295e52]" />
                  가입 상품 · 결합제품 / 모델 정보
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-[12.5px]">
                  <InfoRow label="가입 상품" value={customer.productName} strong />
                  <InfoRow label="결합/구독 제품명" value={customer.resolvedApplianceName || '-'} strong />
                  <InfoRow
                    label="모델명"
                    value={customer.modelName || '-'}
                    mono={Boolean(customer.modelName)}
                  />
                  <InfoRow
                    label="구좌수 / 공급사"
                    value={
                      [customer.account || customer.bsonAccountCount, customer.supplier]
                        .filter(Boolean)
                        .join(' · ') || '-'
                    }
                  />
                  {(customer.subscriptionPeriod || customer.careCycle || customer.careType) && (
                    <InfoRow
                      label="구독/케어 조건"
                      value={[customer.subscriptionPeriod, customer.careCycle, customer.careType]
                        .filter(Boolean)
                        .join(' / ')}
                    />
                  )}
                  {customer.lgPricing && customer.lgPricing.totalSubscriptionFee > 0 && (
                    <InfoRow
                      label="구독료 정보"
                      value={`월 ${customer.lgPricing.monthlyFee.toLocaleString('ko-KR')}원 × ${customer.lgPricing.months}개월 (총 ${customer.lgPricing.totalSubscriptionFee.toLocaleString('ko-KR')}원)`}
                      strong
                    />
                  )}
                  {customer.selectedGift && (
                    <InfoRow label="선택 사은품" value={customer.selectedGift} />
                  )}
                  {customer.lgSubscribeStatus && (
                    <InfoRow label="LG구독 상태" value={customer.lgSubscribeStatus} />
                  )}
                  {customer.lgOfficialReceiptNo && (
                    <InfoRow label="LG 접수번호" value={customer.lgOfficialReceiptNo} mono />
                  )}
                </div>
              </div>

              {/* Key Schedule Dates */}
              <div className="bg-white rounded-[12px] border border-[#dfe6de] p-4 space-y-3">
                <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#193f39]">
                  <Calendar className="w-4 h-4 text-[#295e52]" />
                  주요 일정 정보
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[12px]">
                  <DateBox label="배송 / 설치완료일" value={customer.deliveryDate || customer.bsonRawStatuses?.sencusfdt} highlight />
                  <DateBox label="신규접수일" value={customer.newRegDate} />
                  <DateBox
                    label="구매동의일"
                    value={customer.purchaseConsentDate}
                    sub={customer.consentStatus}
                  />
                  <DateBox label="카드결제일" value={customer.cardPaymentDate} />
                  <DateBox label="상조계약일" value={customer.sangjoContractDate} />
                  <DateBox label="렌탈계약일" value={customer.rentalContractDate} />
                  {(customer.cancelDate || customer.terminationDate) && (
                    <>
                      <DateBox label="취소일" value={customer.cancelDate} danger />
                      <DateBox label="해지일" value={customer.terminationDate} danger />
                    </>
                  )}
                </div>
              </div>

              {/* Basic & Address */}
              <div className="bg-white rounded-[12px] border border-[#dfe6de] p-4 space-y-3">
                <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#193f39]">
                  <MapPin className="w-4 h-4 text-[#295e52]" />
                  고객 기본 · 주소 정보
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-[12.5px]">
                  <InfoRow
                    label="생년월일 / 성별"
                    value={[customer.birth, customer.gender].filter(Boolean).join(' · ') || '-'}
                  />
                  <InfoRow label="유입 채널" value={customer.channelName} />
                  <div className="sm:col-span-2">
                    <InfoRow
                      label="주소"
                      value={
                        [
                          customer.zipCode ? `[${customer.zipCode}]` : '',
                          customer.address,
                          customer.detailAddress,
                        ]
                          .filter(Boolean)
                          .join(' ') || '-'
                      }
                    />
                  </div>
                </div>
              </div>

              {/* BS-ON Info */}
              {(customer.bsonProductName || customer.bsonProductCode || customer.bsonLastMappedStatus) && (
                <div className="bg-white rounded-[12px] border border-[#dfe6de] p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#193f39]">
                    <Tag className="w-4 h-4 text-[#295e52]" />
                    BS-ON 전산 연동 정보
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-[12.5px]">
                    <InfoRow label="전산 상품명" value={customer.bsonProductName || '-'} />
                    <InfoRow
                      label="전산 상품코드"
                      value={customer.bsonProductCode || '-'}
                      mono={Boolean(customer.bsonProductCode)}
                    />
                    <InfoRow
                      label="전산 상태"
                      value={customer.bsonLastMappedStatus || customer.bsonSubmitResult || '-'}
                    />
                    <InfoRow
                      label="전산 배송완료일"
                      value={customer.bsonRawStatuses?.sencusfdt || '-'}
                    />
                  </div>
                </div>
              )}

              {/* Note & Message */}
              {(customer.note || customer.message) && (
                <div className="bg-white rounded-[12px] border border-[#dfe6de] p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#193f39]">
                    <FileText className="w-4 h-4 text-[#295e52]" />
                    고객 문의 / 관리자 메모
                  </div>
                  {customer.message && (
                    <div className="text-[12.5px] text-[#354c44] bg-[#f6f8f6] rounded-[8px] px-3 py-2">
                      <span className="text-[11px] font-bold text-[#75867e] block mb-0.5">
                        신청 메시지
                      </span>
                      {customer.message}
                    </div>
                  )}
                  {customer.note && (
                    <div className="text-[12.5px] text-[#1f352e] bg-[#fdf9ee] border border-[#efe2bf] rounded-[8px] px-3 py-2 whitespace-pre-wrap">
                      <span className="text-[11px] font-bold text-[#8a6520] block mb-0.5">
                        관리자 메모
                      </span>
                      {customer.note}
                    </div>
                  )}
                </div>
              )}

              {/* Memo History */}
              {customer.memoHistory && customer.memoHistory.length > 0 && (
                <div className="bg-white rounded-[12px] border border-[#dfe6de] p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#193f39]">
                    <History className="w-4 h-4 text-[#295e52]" />
                    상담 · 상태 변경 이력 ({customer.memoHistory.length}건)
                  </div>
                  <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
                    {[...customer.memoHistory].reverse().map((m, idx) => (
                      <div
                        key={idx}
                        className="rounded-[8px] bg-[#f6f8f6] border border-[#e7ede8] px-3 py-2 text-[12px]"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#75867e]">
                          <span className="font-bold text-[#295e52]">{m.status}</span>
                          <span className="tabular-nums">
                            {m.writer ? `${m.writer} · ` : ''}
                            {m.date}
                          </span>
                        </div>
                        <div className="text-[#263d36] mt-0.5 whitespace-pre-wrap">{m.memo}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-white border-t border-[#dfe6de] flex justify-end shrink-0">
          <button type="button" onClick={onClose} className="adm-btn">
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}

function InfoRow({
  label,
  value,
  strong,
  mono,
}: {
  label: string;
  value?: string;
  strong?: boolean;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-bold text-[#75867e]">{label}</div>
      <div
        className={`mt-0.5 break-words ${
          strong ? 'font-bold text-[#193f39]' : 'text-[#2d443c]'
        } ${mono ? 'font-mono text-[12px]' : ''}`}
      >
        {value || '-'}
      </div>
    </div>
  );
}

function DateBox({
  label,
  value,
  sub,
  highlight,
  danger,
}: {
  label: string;
  value?: string;
  sub?: string;
  highlight?: boolean;
  danger?: boolean;
}) {
  return (
    <div
      className={`rounded-[9px] px-3 py-2 border ${
        danger
          ? 'bg-[#fef4f2] border-[#f4cfc9]'
          : highlight
            ? 'bg-[#edf5f0] border-[#c4dfd0]'
            : 'bg-[#f7f9f7] border-[#e5ebe6]'
      }`}
    >
      <div className="text-[10.5px] font-bold text-[#75867e]">{label}</div>
      <div
        className={`mt-0.5 font-bold tabular-nums ${
          danger ? 'text-[#b42318]' : highlight ? 'text-[#193f39]' : 'text-[#314840]'
        }`}
      >
        {value || '미입력'}
      </div>
      {sub && <div className="text-[10.5px] text-[#6d7f76] mt-0.5">{sub}</div>}
    </div>
  );
}
