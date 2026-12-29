import React, { useState, useEffect } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { X, Upload, CheckCircle2, AlertTriangle, Plus } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { Id } from '../../../convex/_generated/dataModel';

interface LandingOption {
  _id: string;
  name: string;
  path: string;
}

interface LandingAdSpendModalProps {
  open: boolean;
  onClose: () => void;
  sessionToken?: string;
  landings: LandingOption[];
}

const SAMPLE_CSV_HEADER =
  'date_kst,platform,account_id,campaign_id,adset_id,ad_id,landing_path,channel_code,utm_source,utm_medium,utm_campaign,utm_content,currency,spend,impressions,link_clicks,lpv';

export default function LandingAdSpendModal({
  open,
  onClose,
  sessionToken,
  landings,
}: LandingAdSpendModalProps) {
  const [mode, setMode] = useState<'csv' | 'manual'>('csv');
  const [csvText, setCsvText] = useState('');
  const [previewRequested, setPreviewRequested] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Manual form state
  const todayKst = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [manual, setManual] = useState({
    dateKst: todayKst,
    platform: 'instagram',
    accountId: '',
    campaignId: '',
    adsetId: '',
    adId: '',
    landingId: landings[0]?._id || '',
    channelCode: '',
    utmCampaign: '',
    utmContent: '',
    currency: 'KRW',
    spend: '',
    impressions: '',
    linkClicks: '',
    lpv: '',
  });

  useEffect(() => {
    if (open && !manual.landingId && landings[0]?._id) {
      setManual((m) => ({ ...m, landingId: landings[0]._id }));
    }
  }, [open, landings, manual.landingId]);

  useEffect(() => {
    if (!open) {
      setStatusMessage(null);
      setPreviewRequested(false);
    }
  }, [open]);

  const preview = useQuery(
    api.landingAdAnalytics.previewSpendCsvImport,
    open && sessionToken && mode === 'csv' && previewRequested && csvText.trim()
      ? { sessionToken, csvText }
      : 'skip'
  );

  const commitCsv = useMutation(api.landingAdAnalytics.commitSpendCsvImport);
  const upsertManual = useMutation(api.landingAdAnalytics.upsertManualSpend);

  if (!open) return null;

  const parseOptNum = (raw: string): number | undefined => {
    const trimmed = raw.trim().replace(/,/g, '');
    if (trimmed === '') return undefined;
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
      setPreviewRequested(true);
      setStatusMessage(null);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleCommitCsv = async () => {
    if (!sessionToken || submitting || !csvText.trim()) return;
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const res = await commitCsv({ sessionToken, csvText });
      setStatusMessage({
        kind: 'ok',
        text: `반영 완료: 신규 ${res.inserted}건, 갱신 ${res.updated}건${res.unallocatable ? `, 배분 불가 분리 ${res.unallocatable}건` : ''}`,
      });
    } catch (err: any) {
      setStatusMessage({ kind: 'err', text: err?.message || 'CSV 반영 중 오류가 발생했습니다.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken || submitting) return;
    if (!manual.accountId.trim() || !manual.landingId) {
      setStatusMessage({ kind: 'err', text: '광고계정 ID와 대상 랜딩을 입력해 주세요.' });
      return;
    }
    setSubmitting(true);
    setStatusMessage(null);
    try {
      const res = await upsertManual({
        sessionToken,
        dateKst: manual.dateKst,
        platform: manual.platform,
        accountId: manual.accountId.trim(),
        campaignId: manual.campaignId.trim() || undefined,
        adsetId: manual.adsetId.trim() || undefined,
        adId: manual.adId.trim() || undefined,
        landingId: manual.landingId as Id<'landings'>,
        channelCode: manual.channelCode.trim() || undefined,
        utmCampaign: manual.utmCampaign.trim() || undefined,
        utmContent: manual.utmContent.trim() || undefined,
        currency: manual.currency || 'KRW',
        spend: parseOptNum(manual.spend),
        impressions: parseOptNum(manual.impressions),
        linkClicks: parseOptNum(manual.linkClicks),
        lpv: parseOptNum(manual.lpv),
      });
      setStatusMessage({
        kind: 'ok',
        text: `${res.updated ? '기존 행을 갱신' : '신규 행을 등록'}했습니다. (상태: ${
          res.allocationStatus === 'unallocatable' ? '배분 불가 충돌 분리' : '정상 귀속'
        })`,
      });
    } catch (err: any) {
      setStatusMessage({ kind: 'err', text: err?.message || '수동 저장 중 오류가 발생했습니다.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#102a24]/55 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spend-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full h-[100dvh] sm:h-auto sm:max-h-[90vh] sm:max-w-[740px] sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#e8ede5] flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 id="spend-modal-title" className="text-[17px] font-bold text-[#193f39]">
              실제 광고비 입력 · CSV 가져오기
            </h2>
            <p className="text-[12px] text-[#667670] mt-0.5">
              예산을 지출로 복사하지 마세요. 빈칸은 미제공, 0은 관측된 0으로 구분 저장됩니다.
            </p>
          </div>
          <button type="button" onClick={onClose} className="adm-icon-btn !p-2" aria-label="닫기">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-3 pb-2.5 border-b border-[#e8ede5] bg-[#f9fbf8] flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMode('csv');
              setStatusMessage(null);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-bold ${
              mode === 'csv' ? 'bg-[#215b4c] text-white' : 'bg-white border border-[#dce4de] text-[#2c4b42]'
            }`}
          >
            CSV 일괄 가져오기
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('manual');
              setStatusMessage(null);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-bold ${
              mode === 'manual' ? 'bg-[#215b4c] text-white' : 'bg-white border border-[#dce4de] text-[#2c4b42]'
            }`}
          >
            단건 수동 입력
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {statusMessage && (
            <div
              className={`rounded-xl p-3 text-[12px] font-semibold flex items-center gap-2 ${
                statusMessage.kind === 'ok'
                  ? 'bg-[#eaf5ee] border border-[#c3dfc9] text-[#1e503d]'
                  : 'bg-[#fff1f0] border border-[#f5c2bd] text-[#9b3125]'
              }`}
            >
              {statusMessage.kind === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {mode === 'csv' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="adm-btn sage small cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>CSV 파일 선택</span>
                  <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
                </label>
                <span className="text-[11px] text-[#667670]">
                  필수 컬럼: date_kst, platform, account_id, currency (ID는 문자열 보존)
                </span>
              </div>

              <textarea
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setPreviewRequested(false);
                }}
                rows={7}
                placeholder={`${SAMPLE_CSV_HEADER}\n2026-12-29,instagram,1838659110520087,camp_1,set_1,ad_1,/lg-special/,,instagram,paid_social,lg_special_5d,home,KRW,2369,119,7,7`}
                className="adm-textarea font-mono text-[11.5px] leading-relaxed w-full"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={!csvText.trim()}
                  onClick={() => setPreviewRequested(true)}
                  className="adm-btn small"
                >
                  검사 · 미리보기
                </button>
                <button
                  type="button"
                  disabled={!preview || preview.errors.length > 0 || submitting}
                  onClick={handleCommitCsv}
                  className="adm-btn primary small"
                >
                  {submitting ? '반영 중...' : '검증 결과 반영하기'}
                </button>
              </div>

              {preview && (
                <div className="rounded-xl border border-[#dce4de] bg-[#f8faf8] p-3.5 space-y-2 text-[12px]">
                  <div className="font-bold text-[#193f39]">
                    미리보기: 총 {preview.totalRows}행 (신규 {preview.insertCount} · 갱신 {preview.updateCount} · 충돌/배분불가 {preview.conflictCount})
                  </div>
                  {preview.errors.length > 0 && (
                    <div className="text-[#9b3125] space-y-0.5 text-[11.5px]">
                      {preview.errors.map((e, i) => (
                        <div key={i}>• {e}</div>
                      ))}
                    </div>
                  )}
                  {preview.duplicateKeys.length > 0 && (
                    <div className="text-[#80520a] text-[11.5px]">
                      ※ 동일 키 중복 행 {preview.duplicateKeys.length}건 감지: 마지막 행 값으로 갱신됩니다.
                    </div>
                  )}
                  {preview.conflictCount > 0 && (
                    <div className="text-[#9b3125] text-[11.5px]">
                      ※ 서로 다른 랜딩에 걸친 광고비 충돌 {preview.conflictCount}건은 이중 계산 방지를 위해 ‘배분 불가’로 분리 저장됩니다.
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleManualSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="adm-field">
                  <label>지출일 (KST) *</label>
                  <input
                    type="date"
                    required
                    value={manual.dateKst}
                    onChange={(e) => setManual({ ...manual, dateKst: e.target.value })}
                    className="adm-input"
                  />
                </div>
                <div className="adm-field">
                  <label>매체 *</label>
                  <select
                    value={manual.platform}
                    onChange={(e) => setManual({ ...manual, platform: e.target.value })}
                    className="adm-select"
                  >
                    <option value="instagram">instagram</option>
                    <option value="facebook">facebook</option>
                    <option value="naver">naver</option>
                    <option value="daangn">daangn</option>
                    <option value="other">other</option>
                  </select>
                </div>
                <div className="adm-field">
                  <label>대상 랜딩 *</label>
                  <select
                    value={manual.landingId}
                    onChange={(e) => setManual({ ...manual, landingId: e.target.value })}
                    className="adm-select"
                  >
                    {landings.map((l) => (
                      <option key={l._id} value={l._id}>
                        {l.name} ({l.path})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="adm-field">
                  <label>광고계정 ID (문자열 보존) *</label>
                  <input
                    type="text"
                    required
                    value={manual.accountId}
                    onChange={(e) => setManual({ ...manual, accountId: e.target.value })}
                    placeholder="예: 1838659110520087"
                    className="adm-input font-mono"
                  />
                </div>
                <div className="adm-field">
                  <label>광고 ID (선택)</label>
                  <input
                    type="text"
                    value={manual.adId}
                    onChange={(e) => setManual({ ...manual, adId: e.target.value })}
                    placeholder="소재 단위 구분 시 입력"
                    className="adm-input font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="adm-field">
                  <label>utm_campaign (선택)</label>
                  <input
                    type="text"
                    value={manual.utmCampaign}
                    onChange={(e) => setManual({ ...manual, utmCampaign: e.target.value })}
                    placeholder="예: lg_special_5d"
                    className="adm-input font-mono"
                  />
                </div>
                <div className="adm-field">
                  <label>utm_content (소재 태그, 선택)</label>
                  <input
                    type="text"
                    value={manual.utmContent}
                    onChange={(e) => setManual({ ...manual, utmContent: e.target.value })}
                    placeholder="예: home"
                    className="adm-input font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="adm-field">
                  <label>실제 지출 (원)</label>
                  <input
                    type="number"
                    min="0"
                    value={manual.spend}
                    onChange={(e) => setManual({ ...manual, spend: e.target.value })}
                    placeholder="빈칸=미제공"
                    className="adm-input"
                  />
                </div>
                <div className="adm-field">
                  <label>노출</label>
                  <input
                    type="number"
                    min="0"
                    value={manual.impressions}
                    onChange={(e) => setManual({ ...manual, impressions: e.target.value })}
                    placeholder="빈칸=미제공"
                    className="adm-input"
                  />
                </div>
                <div className="adm-field">
                  <label>링크 클릭</label>
                  <input
                    type="number"
                    min="0"
                    value={manual.linkClicks}
                    onChange={(e) => setManual({ ...manual, linkClicks: e.target.value })}
                    placeholder="빈칸=미제공"
                    className="adm-input"
                  />
                </div>
                <div className="adm-field">
                  <label>매체 LPV</label>
                  <input
                    type="number"
                    min="0"
                    value={manual.lpv}
                    onChange={(e) => setManual({ ...manual, lpv: e.target.value })}
                    placeholder="빈칸=미제공"
                    className="adm-input"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="submit" disabled={submitting} className="adm-btn primary small">
                  <Plus className="w-3.5 h-3.5" />
                  <span>{submitting ? '저장 중...' : '광고비 저장/갱신'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
