import React, { useState, useEffect, useMemo } from 'react';
import { X, Send, Loader2, RotateCcw, CheckCircle2, MessageSquareText, AlertCircle } from 'lucide-react';
import { useAction } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { Id } from '../../convex/_generated/dataModel';
import { formatPhoneNumber } from '../utils/phone';

export const LG_DISCOUNT_SMS_TYPE = '구독할인안내';
export const LG_DISCOUNT_SMS_DEFAULT_TITLE = '[효원상조] LG 가전구독 매월 10% 할인 대상 안내';

export function buildLgDiscountInviteSmsMessage(customerName: string, companyPhone?: string): string {
  const safeName = (customerName || '고객').trim() || '고객';
  const contact = (companyPhone || '').trim() || '{대표번호}';
  return `[효원상조] ${safeName}님, LG 가전구독 매월 10% 할인 대상 안내

${safeName}님께만 적용되는 효원 회원 전용 혜택 안내드립니다!
정수기·냉장고·세탁기·식기세척기 등 LG전자 가전구독을 일반회원가 대비 매월 10% 할인된 금액으로 만나보실 수 있습니다.

▶ 제품 보러 가기 / 신청하기
https://hyowon-life.com/lg-members
(성함 + 휴대폰 번호 입력으로 간편 로그인)

· 5년·6년 구독 전 기간 매월 10% 할인 적용
· 제휴카드 결합 시 추가 할인 혜택 비교 가능
· 목록 외 LG전자 공식 홈페이지 모델도 상담 시 신청 가능
· 아직 제품을 못 고르셨다면 ‘빠른 상담 신청하기’만 남겨 주세요

궁금하신 점은 언제든 편하게 문의해 주세요.
문의: 효원상조 ${contact}`;
}

function estimateLmsBytes(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    bytes += text.charCodeAt(i) > 127 ? 2 : 1;
  }
  return bytes;
}

export function formatSmsSentShort(ts?: number): string {
  if (!ts) return '';
  const d = new Date(ts + 9 * 60 * 60 * 1000);
  const yy = String(d.getUTCFullYear()).slice(-2);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return `${yy}.${mm}.${dd} ${hh}:${min}`;
}

export function formatSmsSentFull(ts?: number): string {
  if (!ts) return '';
  const d = new Date(ts + 9 * 60 * 60 * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

interface LgDiscountSmsCellProps {
  customer: {
    _id: Id<'inquiries'>;
    name: string;
    phone: string;
    lgDiscountSmsSentAt?: number;
    lgDiscountSmsSentCount?: number;
  };
  onOpen: (customer: any) => void;
  compact?: boolean;
  hideMeta?: boolean;
}

export function LgDiscountSmsCell({
  customer,
  onOpen,
  compact = false,
  hideMeta = false,
}: LgDiscountSmsCellProps) {
  const sentAt = customer.lgDiscountSmsSentAt;
  const sentCount = customer.lgDiscountSmsSentCount || (sentAt ? 1 : 0);

  return (
    <div
      className={
        compact
          ? 'inline-flex items-center gap-2 min-w-0'
          : 'flex flex-col items-center gap-1 py-0.5'
      }
      onClick={(e) => e.stopPropagation()}
    >
      {compact &&
        !hideMeta &&
        (sentAt ? (
          <span
            className="inline-flex items-center gap-1 text-[10.5px] text-[#295e52] font-semibold tabular-nums whitespace-nowrap"
            title={`최근 발송일시: ${formatSmsSentFull(sentAt)} (총 ${sentCount}회)`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#2b8a5e] shrink-0" />
            {formatSmsSentShort(sentAt)}
            {sentCount > 1 ? ` (${sentCount})` : ''}
          </span>
        ) : (
          <span className="text-[10.5px] text-[#9aa59e] whitespace-nowrap">미발송</span>
        ))}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpen(customer);
        }}
        className={`inline-flex items-center gap-1 h-[28px] px-2.5 rounded-[6px] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap border ${
          sentAt
            ? 'bg-[#f4f7f5] border-[#d3dfd8] text-[#295e52] hover:bg-[#e7efe9]'
            : 'bg-[#fff7e6] border-[#eed49b] text-[#9a6506] hover:bg-[#ffefc9]'
        }`}
        title={
          sentAt
            ? `구독할인 안내 문자 재발송 (최근: ${formatSmsSentFull(sentAt)})`
            : 'LG 가전구독 10% 할인 안내 문자 발송'
        }
      >
        <Send className="w-3 h-3 shrink-0" />
        {sentAt ? '문자 재발송' : '문자 발송'}
      </button>
      {!compact &&
        !hideMeta &&
        (sentAt ? (
          <span
            className="inline-flex items-center gap-1 text-[10px] text-[#295e52] font-semibold tabular-nums whitespace-nowrap"
            title={`최근 발송일시: ${formatSmsSentFull(sentAt)} (총 ${sentCount}회)`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#2b8a5e] shrink-0" />
            {formatSmsSentShort(sentAt)}
            {sentCount > 1 ? ` (${sentCount})` : ''}
          </span>
        ) : (
          <span className="text-[10px] text-[#9aa59e] whitespace-nowrap">미발송</span>
        ))}
    </div>
  );
}

interface LgDiscountInviteSmsModalProps {
  customer: {
    _id: Id<'inquiries'>;
    name: string;
    phone: string;
    lgDiscountSmsSentAt?: number;
    lgDiscountSmsSentCount?: number;
  } | null;
  companyPhone?: string;
  senderName: string;
  onClose: () => void;
  onSent?: (info: { inquiryId: string; sentAt: number; message: string }) => void;
}

export default function LgDiscountInviteSmsModal({
  customer,
  companyPhone,
  senderName,
  onClose,
  onSent,
}: LgDiscountInviteSmsModalProps) {
  const sendCustomGuideSms = useAction(api.sms.sendCustomGuideSms);

  const [title, setTitle] = useState(LG_DISCOUNT_SMS_DEFAULT_TITLE);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentResult, setSentResult] = useState<string | null>(null);

  const defaultMessage = useMemo(
    () => (customer ? buildLgDiscountInviteSmsMessage(customer.name, companyPhone) : ''),
    [customer?._id, customer?.name, companyPhone]
  );

  useEffect(() => {
    if (!customer) return;
    setTitle(LG_DISCOUNT_SMS_DEFAULT_TITLE);
    setMessage(buildLgDiscountInviteSmsMessage(customer.name, companyPhone));
    setError(null);
    setSentResult(null);
    setSending(false);
  }, [customer?._id, customer?.name, companyPhone]);

  useEffect(() => {
    if (!customer) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) {
        e.preventDefault();
        e.stopPropagation();
        if (!sending) onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [customer, sending, onClose]);

  if (!customer) return null;

  const byteCount = estimateLmsBytes(message);
  const formattedPhone = formatPhoneNumber(customer.phone || '');
  const sentAt = customer.lgDiscountSmsSentAt;
  const sentCount = customer.lgDiscountSmsSentCount || (sentAt ? 1 : 0);

  const handleSend = async () => {
    const trimmedTitle = title.trim();
    const trimmedMsg = message.trim();
    if (!trimmedMsg) {
      setError('발송할 문자 내용을 입력해 주세요.');
      return;
    }
    if ((customer.phone || '').replace(/\D/g, '').length < 10) {
      setError('수신자 휴대폰 번호가 유효하지 않습니다.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      const res = await sendCustomGuideSms({
        inquiryId: customer._id,
        customerName: customer.name,
        customerPhone: customer.phone,
        smsType: LG_DISCOUNT_SMS_TYPE,
        senderName,
        title: trimmedTitle || LG_DISCOUNT_SMS_DEFAULT_TITLE,
        message: trimmedMsg,
      });
      const okMsg = res?.message || '구독할인 안내 문자를 발송했습니다.';
      setSentResult(okMsg);
      onSent?.({ inquiryId: String(customer._id), sentAt: Date.now(), message: okMsg });
    } catch (err: any) {
      setError(err?.message || '문자 발송 중 오류가 발생했습니다.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[160] bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-white rounded-[16px] w-full max-w-[820px] max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#e6eae3] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <MessageSquareText className="w-4.5 h-4.5 text-[#295e52] shrink-0" />
              <h3 className="text-[16px] font-bold text-[#263d36]">구독할인 안내 문자 발송</h3>
              <span className="px-2 py-0.5 rounded-full bg-[#eef4f0] text-[#295e52] text-[11px] font-bold tabular-nums">
                {customer.name} · {formattedPhone}
              </span>
            </div>
            <p className="text-[11.5px] text-[#6a7870] mt-0.5">
              발송 전 우측 미리보기로 확인하고 문구를 자유롭게 수정할 수 있습니다. (LMS 자동 발송)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#f2f4f0] text-[#45554e] cursor-pointer shrink-0"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 bg-[#eef2ef]">
          {sentAt && !sentResult && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-[10px] bg-[#eef5f0] border border-[#cde0d3] text-[12px] text-[#264b3c]">
              <CheckCircle2 className="w-4 h-4 text-[#295e52] shrink-0" />
              <span>
                이전 발송 이력: <strong className="tabular-nums">{formatSmsSentFull(sentAt)}</strong> (총{' '}
                <strong>{sentCount}회</strong> 발송됨)
              </span>
            </div>
          )}

          {sentResult && (
            <div className="flex items-center gap-2 px-3.5 py-3 rounded-[10px] bg-[#eaf7f0] border border-[#a9dbb9] text-[12.5px] font-semibold text-[#175e38]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{sentResult}</span>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-[10px] bg-[#fdf0ef] border border-[#f0c7c3] text-[12px] font-semibold text-[#a93b32]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_300px] gap-5 items-start">
            {/* Left: Editable Form */}
            <div className="space-y-3 rounded-[14px] bg-white border border-[#d6dfd8] p-4 shadow-sm">
              <label className="block space-y-1">
                <span className="text-[12px] font-bold text-[#344940]">문자 제목 (LMS)</span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={Boolean(sentResult)}
                  placeholder="문자 제목을 입력해 주세요"
                  className="w-full px-3 py-2 border border-[#d6ddd4] rounded-[8px] text-[13px] outline-none focus:border-[#295e52] disabled:bg-[#f6f7f5]"
                />
              </label>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold text-[#344940]">문자 내용 (직접 수정 가능)</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[#7a877f] tabular-nums">
                      {byteCount.toLocaleString('ko-KR')} byte · {byteCount > 90 ? 'LMS' : 'SMS'}
                    </span>
                    {!sentResult && (
                      <button
                        type="button"
                        onClick={() => {
                          setTitle(LG_DISCOUNT_SMS_DEFAULT_TITLE);
                          setMessage(defaultMessage);
                          setError(null);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] border border-[#d6ddd4] bg-white hover:bg-[#f4f6f3] text-[11px] font-semibold text-[#45554e] cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        기본 문구
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  disabled={Boolean(sentResult)}
                  rows={14}
                  className="w-full px-3.5 py-2.5 border border-[#d6ddd4] rounded-[10px] text-[12.5px] leading-relaxed outline-none focus:border-[#295e52] resize-y disabled:bg-[#f6f7f5]"
                />
              </div>
            </div>

            {/* Right: Live Phone Preview */}
            <div className="rounded-[20px] border-[6px] border-[#26312d] bg-[#eef2f5] p-3 shadow-inner space-y-2.5">
              <div className="text-center pb-1.5 border-b border-[#d9e0e6]">
                <div className="text-[11px] font-bold text-[#2d3740]">미리보기</div>
                <div className="text-[10.5px] text-[#6d7882] tabular-nums mt-0.5">
                  수신: {customer.name} ({formattedPhone})
                </div>
              </div>
              <div className="max-h-[340px] overflow-y-auto pr-0.5">
                <div className="rounded-[14px] rounded-tl-[4px] bg-white border border-[#dfe5eb] p-3 shadow-sm space-y-2">
                  {title.trim() && (
                    <div className="text-[11.5px] font-extrabold text-[#1f2933] pb-1.5 border-b border-[#eef2f5] break-keep">
                      {title.trim()}
                    </div>
                  )}
                  <div className="text-[11.5px] text-[#2f3942] whitespace-pre-wrap leading-[1.55] break-words">
                    {message || '내용을 입력해 주세요.'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#e6eae3] bg-[#f9faf8] flex items-center justify-end gap-2 shrink-0">
          {sentResult ? (
            <button type="button" onClick={onClose} className="adm-btn primary">
              닫기
            </button>
          ) : (
            <>
              <button type="button" onClick={onClose} disabled={sending} className="adm-btn">
                취소
              </button>
              <button
                type="button"
                onClick={handleSend}
                disabled={sending || !message.trim()}
                className="adm-btn primary inline-flex items-center gap-1.5"
              >
                {sending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    발송 중...
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    {sentAt ? '다시 발송하기' : '문자 발송하기'}
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
