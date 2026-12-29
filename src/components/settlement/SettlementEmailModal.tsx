import React, { useMemo, useState } from 'react';
import { useAction, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import {
  X,
  Mail,
  Send,
  Paperclip,
  Loader2,
  CheckCircle2,
  AlertCircle,
  BookUser,
  Download,
  FileSpreadsheet,
} from 'lucide-react';
import { getProductDisplayName } from '../../../convex/settlementCore';
import { downloadSettlementExcel } from '../../utils/settlementExcel';

interface SettlementEmailModalProps {
  adminToken: string;
  settlement: any;
  contacts: any[];
  footer?: any;
  onClose: () => void;
  onOpenEmailSettings: () => void;
}

export default function SettlementEmailModal({
  adminToken,
  settlement,
  contacts,
  footer,
  onClose,
  onOpenEmailSettings,
}: SettlementEmailModalProps) {
  const isRequest = settlement.documentType === 'request';
  const prodLabel = getProductDisplayName(settlement.productType);

  const defaultRecipients = useMemo(() => {
    const matched = contacts.filter((c) => {
      if (settlement.scope === 'partner' && settlement.partnerSubdomain) {
        return c.partnerSubdomain === settlement.partnerSubdomain;
      }
      return (
        c.category === 'upstream' &&
        (c.company.includes(settlement.payerCompany.replace('(주)', '')) ||
          settlement.payerCompany.includes(c.company.replace('(주)', '')))
      );
    });
    return matched.map((c) => c.email).join(', ');
  }, [contacts, settlement]);

  const defaultCc = useMemo(
    () =>
      contacts
        .filter((c) => c.defaultCc)
        .map((c) => c.email)
        .join(', '),
    [contacts]
  );

  const [toInput, setToInput] = useState(defaultRecipients);
  const [ccInput, setCcInput] = useState(defaultCc);
  const [subject, setSubject] = useState(
    `[${footer?.companyName || '(주)라이프앤조이'}] ${settlement.title} (${settlement.statementNo})`
  );
  const [body, setBody] = useState(
    isRequest
      ? `안녕하세요, ${settlement.payerCompany} 정산 담당자님.\n${settlement.payeeCompany}입니다.\n\n${settlement.periodYear}년 ${settlement.periodMonth}월 ${prodLabel} 정산요청서를 첨부 엑셀 파일로 송부드립니다.\n\n• 정산 대상 기간: ${settlement.periodStart} ~ ${settlement.periodEnd}\n• 정산 건수: ${settlement.itemCount}건\n• 총 정산요청금액: ${Number(settlement.totalAmount || 0).toLocaleString('ko-KR')}원 (${settlement.vatIncluded ? '부가세 포함' : '부가세 별도'})\n• 지급 예정일: ${settlement.scheduledPayDate}${settlement.holidayAdjustedNote ? ` (${settlement.holidayAdjustedNote})` : ''}\n\n내역 확인 후 지급 일정에 맞춰 정산 진행 부탁드립니다.\n감사합니다.`
      : `안녕하세요, ${settlement.payeeCompany} 담당자님.\n${settlement.payerCompany} 정산관리팀입니다.\n\n${settlement.periodYear}년 ${settlement.periodMonth}월 ${prodLabel} 파트너 정산내역서를 첨부 엑셀 파일로 전달드립니다.\n\n• 정산 대상 기간: ${settlement.periodStart} ~ ${settlement.periodEnd}\n• 정산 건수: ${settlement.itemCount}건\n• 총 정산금액: ${Number(settlement.totalAmount || 0).toLocaleString('ko-KR')}원 (${settlement.vatIncluded ? '부가세 포함' : '부가세 별도'})\n• 지급 예정일: ${settlement.scheduledPayDate}${settlement.holidayAdjustedNote ? ` (${settlement.holidayAdjustedNote})` : ''}\n\n첨부된 상세 내역을 확인해 주시기 바라며, 문의사항이 있으시면 회신 부탁드립니다.\n감사합니다.`
  );
  const [attachExcel, setAttachExcel] = useState(true);
  const [autoMarkSent, setAutoMarkSent] = useState(true);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const sendSettlementEmail = useAction(api.settlementEmail.sendSettlementEmail);
  const detail = useQuery(api.settlements.getSettlementDetail, {
    sessionToken: adminToken,
    settlementId: settlement._id,
  });

  const appendEmail = (target: 'to' | 'cc', email: string) => {
    const current = (target === 'to' ? toInput : ccInput)
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!current.includes(email)) {
      current.push(email);
    }
    const joined = current.join(', ');
    if (target === 'to') setToInput(joined);
    else setCcInput(joined);
  };

  const handleSend = async () => {
    const toList = toInput
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const ccList = ccInput
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (toList.length === 0) {
      alert('수신자 이메일을 1개 이상 입력하거나 주소록에서 선택해 주세요.');
      return;
    }

    setSending(true);
    setResult(null);
    try {
      const res = await sendSettlementEmail({
        adminToken,
        settlementId: settlement._id,
        to: toList,
        cc: ccList,
        subject,
        body,
        attachExcel,
        autoMarkSent,
      });
      if (res.ok) {
        setResult({
          ok: true,
          message: `이메일 발송 완료!${res.attachmentName ? ` (첨부: ${res.attachmentName})` : ''}`,
        });
      } else {
        setResult({
          ok: false,
          message: res.error || '이메일 발송에 실패했습니다.',
        });
      }
    } catch (err: any) {
      setResult({
        ok: false,
        message: err?.message || '이메일 발송 중 오류가 발생했습니다.',
      });
    } finally {
      setSending(false);
    }
  };

  const handlePreviewExcel = async () => {
    if (!detail) return;
    await downloadSettlementExcel({
      settlement: detail.settlement,
      items: detail.items,
      footer,
    });
  };

  return (
    <div className="fixed inset-0 z-[80] bg-[#0e1f1b]/55 backdrop-blur-[3px] flex items-center justify-center p-2 sm:p-3">
      <div className="bg-[#f5f6f3] rounded-[18px] border border-[#cbd6ce] shadow-[0_24px_60px_-15px_rgba(15,35,30,0.45)] w-full max-w-[820px] max-h-[96vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#193f39] text-white px-6 py-4 flex items-center justify-between shrink-0 border-b border-[#112c27]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[10px] bg-white/12 flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5 text-[#dcebe4]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[16.5px] font-extrabold tracking-tight">
                {isRequest ? '정산요청서 이메일 발송' : '파트너 정산내역서 이메일 발송'}
              </h3>
              <p className="text-[11.5px] text-[#a6beb2] truncate">
                {settlement.title} · 총 {Number(settlement.totalAmount || 0).toLocaleString('ko-KR')}원
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-[9px] text-[#b7cbc1] hover:text-white hover:bg-white/12 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Address Book Quick Pick */}
          <div className="bg-white rounded-[13px] border border-[#dfe6de] p-4">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#193f39]">
                <BookUser className="w-4 h-4 text-[#295e52]" />
                메일 주소록 빠른 추가
              </div>
              <span className="text-[11px] font-semibold text-[#7c8c84] tabular-nums">
                총 {contacts.length}명 등록
              </span>
            </div>
            {contacts.length === 0 ? (
              <div className="text-[12px] text-[#86938c] bg-[#f8faf8] rounded-lg px-3 py-2.5 border border-[#edf1ec]">
                등록된 주소록이 없습니다. [메일 주소록 · 발송설정] 탭에서 자주 보내는 담당자를 등록해 보세요.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-[110px] overflow-y-auto">
                {contacts.map((c) => (
                  <div
                    key={c._id}
                    className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full bg-[#f4f7f4] border border-[#dce4dd] text-[11.5px]"
                  >
                    <span className="font-bold text-[#193f39]">{c.company}</span>
                    <span className="text-[#5a6f66]">{c.name}</span>
                    <button
                      type="button"
                      onClick={() => appendEmail('to', c.email)}
                      className="ml-1 px-2 py-0.5 rounded-full bg-[#295e52] text-white text-[10px] font-bold hover:bg-[#193f39] cursor-pointer"
                    >
                      수신
                    </button>
                    <button
                      type="button"
                      onClick={() => appendEmail('cc', c.email)}
                      className="px-2 py-0.5 rounded-full bg-white border border-[#c5d2ca] text-[#40574f] text-[10px] font-bold hover:bg-[#eef3ef] cursor-pointer"
                    >
                      참조
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Composer Card */}
          <div className="bg-white rounded-[13px] border border-[#dfe6de] p-5 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#52655d] mb-1">
                  받는 사람 (TO) *{' '}
                  <span className="font-normal text-[#84948c]">쉼표 구분</span>
                </label>
                <input
                  type="text"
                  value={toInput}
                  onChange={(e) => setToInput(e.target.value)}
                  placeholder="example@company.co.kr"
                  className="w-full h-9 px-3 rounded-[8px] border border-[#d4ddd6] text-[12.5px] focus:outline-none focus:border-[#295e52]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#52655d] mb-1">
                  참조 (CC)
                </label>
                <input
                  type="text"
                  value={ccInput}
                  onChange={(e) => setCcInput(e.target.value)}
                  placeholder="선택 입력"
                  className="w-full h-9 px-3 rounded-[8px] border border-[#d4ddd6] text-[12.5px] focus:outline-none focus:border-[#295e52]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#52655d] mb-1">메일 제목 *</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full h-9 px-3 rounded-[8px] border border-[#d4ddd6] text-[13px] font-bold text-[#193f39] focus:outline-none focus:border-[#295e52]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#52655d] mb-1">메일 본문</label>
              <textarea
                rows={11}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full p-3.5 rounded-[9px] border border-[#d4ddd6] text-[12.5px] leading-relaxed focus:outline-none focus:border-[#295e52]"
              />
            </div>

            {/* Excel attachment card */}
            <div className="rounded-[10px] bg-[#edf4f0] border border-[#cfe0d7] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-[12.5px] font-bold text-[#193f39] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={attachExcel}
                  onChange={(e) => setAttachExcel(e.target.checked)}
                />
                <FileSpreadsheet className="w-4 h-4 text-[#295e52]" />
                정산서 엑셀 파일(.xlsx) 자동 첨부
                <Paperclip className="w-3.5 h-3.5 text-[#5b776b]" />
              </label>
              <button
                type="button"
                disabled={!detail}
                onClick={handlePreviewExcel}
                className="text-[12px] font-bold text-[#295e52] hover:bg-white/70 px-2.5 py-1 rounded-md inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> 첨부 파일 미리보기
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-[12px] text-[#52655d] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoMarkSent}
                onChange={(e) => setAutoMarkSent(e.target.checked)}
              />
              발송 성공 시 상태를 자동으로 &ldquo;{isRequest ? '정산요청완료' : '내역서발송'}&rdquo;으로 변경
            </label>
          </div>

          {result && (
            <div
              className={`rounded-[11px] p-3.5 text-[12.5px] flex items-start gap-2.5 border ${
                result.ok
                  ? 'bg-[#eaf6f0] border-[#b7dec9] text-[#19543c]'
                  : 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
              }`}
            >
              {result.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <div className="font-bold">{result.message}</div>
                {!result.ok && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenEmailSettings();
                    }}
                    className="mt-1.5 text-[12px] font-bold underline cursor-pointer"
                  >
                    → 메일 발송(SMTP / Resend) 설정 화면으로 이동
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-white border-t border-[#d8e1d9] flex items-center justify-end gap-2 shrink-0">
          <button type="button" onClick={onClose} className="adm-btn">
            닫기
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={handleSend}
            className="adm-btn primary px-5"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {sending ? '발송 중...' : '이메일 발송하기'}
          </button>
        </div>
      </div>
    </div>
  );
}
