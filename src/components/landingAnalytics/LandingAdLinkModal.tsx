import React, { useState, useMemo, useEffect, useRef } from 'react';
import { X, Copy, Check, Link2, ShieldAlert } from 'lucide-react';
import { buildSafeAdUrl } from '../../../convex/landingAdCore';

interface LandingAdLinkModalProps {
  open: boolean;
  onClose: () => void;
  landingName: string;
  landingPath: string;
  channelSubdomain?: string;
}

const SOURCE_OPTIONS = [
  { value: 'instagram', label: '인스타그램 (instagram)', defaultMedium: 'paid_social' },
  { value: 'facebook', label: '페이스북 (facebook)', defaultMedium: 'paid_social' },
  { value: 'naver', label: '네이버 (naver)', defaultMedium: 'cpc' },
  { value: 'daangn', label: '당근 (daangn)', defaultMedium: 'paid_social' },
  { value: 'other', label: '기타 (custom)', defaultMedium: 'paid_social' },
];

export default function LandingAdLinkModal({
  open,
  onClose,
  landingName,
  landingPath,
  channelSubdomain,
}: LandingAdLinkModalProps) {
  const [utmSource, setUtmSource] = useState('instagram');
  const [customSource, setCustomSource] = useState('');
  const [utmMedium, setUtmMedium] = useState('paid_social');
  const [utmCampaign, setUtmCampaign] = useState('sample_campaign');
  const [utmContent, setUtmContent] = useState('creative_a');
  const [utmTerm, setUtmTerm] = useState('');
  const [existingQuery, setExistingQuery] = useState('');
  const [existingHash, setExistingHash] = useState('');
  const [copied, setCopied] = useState(false);
  const [copyFallbackText, setCopyFallbackText] = useState('');
  const outputRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    setCopyFallbackText('');
  }, [open, landingPath, channelSubdomain]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const effectiveSource = utmSource === 'other' ? customSource.trim() : utmSource;

  const baseOrigin = useMemo(() => {
    if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
      return window.location.origin.includes('localhost')
        ? 'https://hyowon-life.com'
        : window.location.origin;
    }
    return 'https://hyowon-life.com';
  }, []);

  const result = useMemo(
    () =>
      buildSafeAdUrl({
        baseOrigin,
        landingPath,
        channelSubdomain,
        existingQuery,
        existingHash,
        utmSource: effectiveSource,
        utmMedium,
        utmCampaign,
        utmContent: utmContent.trim() || undefined,
        utmTerm: utmTerm.trim() || undefined,
        allowedOrigins: [baseOrigin, 'https://hyowon-life.com'],
      }),
    [baseOrigin, landingPath, channelSubdomain, existingQuery, existingHash, effectiveSource, utmMedium, utmCampaign, utmContent, utmTerm]
  );

  if (!open) return null;

  const handleCopy = async () => {
    if (!result.ok || !result.url) return;
    try {
      await navigator.clipboard.writeText(result.url);
      setCopied(true);
      setCopyFallbackText('');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      if (outputRef.current) {
        const range = document.createRange();
        range.selectNodeContents(outputRef.current);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
      setCopyFallbackText('자동 복사가 차단되었습니다. 선택된 주소를 복사(Ctrl+C)해 주세요.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#102a24]/55 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-link-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full h-[100dvh] sm:h-auto sm:max-h-[90vh] sm:max-w-[560px] sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#e8ede5] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id="ad-link-modal-title" className="text-[17px] font-bold text-[#193f39] flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#295e52] shrink-0" />
              광고 링크 만들기
            </h2>
            <p className="text-[12px] text-[#667670] mt-0.5 truncate">
              {landingName} · {channelSubdomain ? `채널 /${channelSubdomain}` : '본사 기본'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="adm-icon-btn !p-2 shrink-0"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3.5 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="adm-field">
              <label>매체 (utm_source) *</label>
              <select
                value={utmSource}
                onChange={(e) => {
                  const next = e.target.value;
                  setUtmSource(next);
                  const found = SOURCE_OPTIONS.find((o) => o.value === next);
                  if (found) setUtmMedium(found.defaultMedium);
                }}
                className="adm-select w-full"
              >
                {SOURCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="adm-field">
              <label>매체 유형 (utm_medium) *</label>
              <input
                type="text"
                value={utmMedium}
                onChange={(e) => setUtmMedium(e.target.value)}
                placeholder="paid_social / cpc"
                className="adm-input font-mono"
              />
            </div>
          </div>

          {utmSource === 'other' && (
            <div className="adm-field">
              <label>기타 매체 코드 *</label>
              <input
                type="text"
                value={customSource}
                onChange={(e) => setCustomSource(e.target.value)}
                placeholder="예: youtube, kakao"
                className="adm-input font-mono"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="adm-field">
              <label>캠페인 (utm_campaign) *</label>
              <input
                type="text"
                value={utmCampaign}
                onChange={(e) => setUtmCampaign(e.target.value)}
                maxLength={64}
                placeholder="예: lg_special_5d"
                className="adm-input font-mono"
              />
            </div>
            <div className="adm-field">
              <label>소재 (utm_content)</label>
              <input
                type="text"
                value={utmContent}
                onChange={(e) => setUtmContent(e.target.value)}
                maxLength={64}
                placeholder="예: home, kitchen"
                className="adm-input font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="adm-field">
              <label>기존 업무용 쿼리 (선택)</label>
              <input
                type="text"
                value={existingQuery}
                onChange={(e) => setExistingQuery(e.target.value)}
                placeholder="예: ref=partner1"
                className="adm-input font-mono text-[12px]"
              />
            </div>
            <div className="adm-field">
              <label>해시 #앵커 (선택)</label>
              <input
                type="text"
                value={existingHash}
                onChange={(e) => setExistingHash(e.target.value)}
                placeholder="예: #products"
                className="adm-input font-mono text-[12px]"
              />
            </div>
          </div>

          <div className="adm-field">
            <label>검색어/세부태그 (utm_term, 선택)</label>
            <input
              type="text"
              value={utmTerm}
              onChange={(e) => setUtmTerm(e.target.value)}
              maxLength={64}
              placeholder="예: lg_fridge"
              className="adm-input font-mono text-[12px]"
            />
          </div>

          {/* Preview box */}
          <div className={`rounded-xl p-3.5 border ${result.ok ? 'bg-[#edf5f0] border-[#cce0d3]' : 'bg-[#fff2f0] border-[#f5c7c2]'}`}>
            <div className="text-[11px] font-bold mb-1.5 flex items-center gap-1.5 text-[#234d41]">
              {!result.ok && <ShieldAlert className="w-3.5 h-3.5 text-[#b3382a]" />}
              {result.ok ? '생성된 광고 링크 미리보기 (새 창을 열지 않음)' : '입력값 확인 필요'}
            </div>
            {result.ok ? (
              <div
                ref={outputRef}
                className="font-mono text-[12px] text-[#17362e] break-all leading-relaxed select-all bg-white/80 p-2.5 rounded-lg border border-[#d6e6dc]"
              >
                {result.url}
              </div>
            ) : (
              <div className="text-[12px] text-[#a33124] font-medium">{result.error}</div>
            )}
            {copyFallbackText && (
              <div className="text-[11px] text-[#80520a] mt-2 font-medium">{copyFallbackText}</div>
            )}
          </div>

          <p className="text-[11px] text-[#6d7a74] leading-relaxed">
            ※ URL API로 안전하게 인코딩되며, 중복 UTM은 자동 제거됩니다. 개인정보·인증 토큰·외부 도메인은 포함할 수 없으며 기존 집행 광고의 URL은 변경하지 않습니다.
          </p>
        </div>

        <div className="px-5 py-3.5 border-t border-[#e8ede5] bg-[#fafbf9] flex items-center justify-end gap-2 shrink-0">
          <button type="button" onClick={onClose} className="adm-btn">
            닫기
          </button>
          <button
            type="button"
            disabled={!result.ok}
            onClick={handleCopy}
            className="adm-btn primary"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? '복사 완료' : '주소 복사'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
