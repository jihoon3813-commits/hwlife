import React, { useState, useEffect } from 'react';
import { useQuery, useConvex } from 'convex/react';
import {
  X,
  Download,
  AlertTriangle,
  Info,
  BarChart3,
  Layers,
  GitFork,
  ArrowLeft,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { Id } from '../../../convex/_generated/dataModel';
import { FUNNEL_STAGE_LABELS, NON_SUCCESS_BEHAVIORS, MediaFilter, PeriodPreset } from '../../../convex/landingAdCore';
import { formatCount, formatPct, formatWon } from './LandingAdSummaryStrip';

interface LandingAdDetailModalProps {
  open: boolean;
  onClose: () => void;
  sessionToken?: string;
  landingId: string;
  landingName: string;
  landingPath: string;
  period: PeriodPreset;
  customStart: string;
  customEnd: string;
  mediaFilter: MediaFilter;
  channelSubdomain?: string;
  userType: string;
}

type DetailTab = 'summary' | 'breakdown' | 'funnel';

interface FunnelNarrowFilter {
  platform?: string;
  utmCampaign?: string;
  adsetId?: string;
  utmContent?: string;
}

export default function LandingAdDetailModal({
  open,
  onClose,
  sessionToken,
  landingId,
  landingName,
  landingPath,
  period,
  customStart,
  customEnd,
  mediaFilter,
  channelSubdomain,
  userType,
}: LandingAdDetailModalProps) {
  const convex = useConvex();
  const [activeTab, setActiveTab] = useState<DetailTab>('summary');
  const [funnelFilter, setFunnelFilter] = useState<FunnelNarrowFilter | null>(null);
  const [csvDownloading, setCsvDownloading] = useState(false);

  useEffect(() => {
    if (!open) {
      setFunnelFilter(null);
      setActiveTab('summary');
    }
  }, [open, landingId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const detail = useQuery(
    api.landingAdAnalytics.getLandingDetail,
    open && sessionToken && landingId
      ? {
          sessionToken,
          landingId: landingId as Id<'landings'>,
          period,
          customStart: period === 'custom' ? customStart : undefined,
          customEnd: period === 'custom' ? customEnd : undefined,
          mediaFilter,
          channelSubdomain,
          funnelFilter: funnelFilter || undefined,
        }
      : 'skip'
  );

  const isLgSpecial = landingPath.replace(/\/+$/, '').toLowerCase() === '/lg-special';
  const campaign5d = useQuery(
    api.landingAdAnalytics.getCampaign5dComparison,
    open && sessionToken && userType === 'admin' && isLgSpecial && activeTab === 'summary'
      ? { sessionToken }
      : 'skip'
  );

  if (!open) return null;

  const handleExportCsv = async () => {
    if (!sessionToken || csvDownloading) return;
    setCsvDownloading(true);
    try {
      const res = await convex.query(api.landingAdAnalytics.exportLandingCsv, {
        sessionToken,
        landingId: landingId as Id<'landings'>,
        period,
        customStart: period === 'custom' ? customStart : undefined,
        customEnd: period === 'custom' ? customEnd : undefined,
        mediaFilter,
        channelSubdomain,
      });
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = res.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(err?.message || 'CSV 내보내기 중 오류가 발생했습니다.');
    } finally {
      setCsvDownloading(false);
    }
  };

  const maxDailyLeads = Math.max(1, ...(detail?.dailyTrend.map((d) => d.leads) || [1]));
  const maxDailySpend = Math.max(1, ...(detail?.dailyTrend.map((d) => d.spend || 0) || [1]));
  const baseFunnelCount = Math.max(1, detail?.funnel.stages[0]?.count || 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#102a24]/60 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-detail-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full h-[100dvh] sm:h-auto sm:max-h-[92vh] sm:max-w-[920px] sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#e8ede5] bg-white flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
              <span className="adm-pill green !text-[10.5px]">광고효과 상세</span>
              <span className="adm-pill teal font-mono !text-[10.5px]">{landingPath}</span>
              {detail?.range.includesToday && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#fff4dd] text-[#80520a] border border-[#f0d59b]">
                  당일 잠정
                </span>
              )}
              {detail?.partial && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#fff1f0] text-[#a8382c] border border-[#f5c2bd]">
                  일부 집계
                </span>
              )}
            </div>
            <h2 id="ad-detail-modal-title" className="text-[16px] sm:text-[18px] font-bold text-[#193f39] truncate">
              {landingName}
            </h2>
            <p className="text-[11.5px] text-[#667670] mt-0.5">
              {detail
                ? `${detail.range.startDay} ~ ${detail.range.endDay} (KST) · 집계 ${detail.asOfKst.slice(5, 16)}`
                : '집계 데이터를 불러오는 중...'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="adm-icon-btn !p-2 shrink-0"
            aria-label="상세 패널 닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 sm:px-6 pt-3 pb-2.5 bg-[#f9fbf8] border-b border-[#e8ede5] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="grid grid-cols-3 gap-1.5 w-full sm:w-auto sm:flex">
            {[
              { id: 'summary' as DetailTab, label: '요약', icon: BarChart3 },
              { id: 'breakdown' as DetailTab, label: '유입·소재', icon: Layers },
              { id: 'funnel' as DetailTab, label: '이탈', icon: GitFork },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12.5px] font-bold transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#215b4c] text-white'
                      : 'bg-white text-[#2f4e45] border border-[#dce4de] hover:bg-[#edf5f0]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!detail || csvDownloading}
            className="adm-btn small w-full sm:w-auto justify-center"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{csvDownloading ? '생성 중...' : '집계 CSV 내보내기'}</span>
          </button>
        </div>

        {/* Content Scroll */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-[#fcfdfb]">
          {!detail ? (
            <div className="py-16 text-center text-[13px] text-[#667670]">
              {!sessionToken
                ? '인증 세션이 확인되지 않았습니다. 다시 로그인해 주세요.'
                : '광고효과 데이터를 집계하고 있습니다...'}
            </div>
          ) : (
            <>
              {/* Coverage & status banner */}
              {detail.coverage.trackingStatus !== 'full' && (
                <div className="rounded-xl p-3.5 bg-[#fff8e8] border border-[#efd9a6] text-[#70490b] text-[12px] flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">추적 적용 범위: {detail.coverage.trackingLabel}</div>
                    <div className="mt-0.5 text-[11.5px] opacity-90">
                      {detail.coverage.unsupportedReason || `저장소: ${detail.coverage.inquiryStore}`}
                    </div>
                  </div>
                </div>
              )}

              {detail.unallocatableCount > 0 && (
                <div className="rounded-xl p-3.5 bg-[#fff1f0] border border-[#f5c2bd] text-[#9b3125] text-[12px] flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">배분 불가 광고비 {detail.unallocatableCount}건 ({formatWon(detail.unallocatableSpend)})</div>
                    <div className="mt-0.5 text-[11.5px]">
                      동일 광고 ID가 여러 랜딩 또는 채널에 연결되어 비용을 중복 합산하지 않고 별도로 분리했습니다.
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: SUMMARY */}
              {activeTab === 'summary' && (
                <div className="space-y-5">
                  {/* Primary KPI Grid */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <h3 className="text-[14px] font-bold text-[#193f39]">핵심 운영 지표</h3>
                      <span className="text-[11px] text-[#667670]">
                        {detail.canReadCost
                          ? detail.costSource
                            ? `비용 출처: ${detail.costSource}${detail.costUpdatedAtKst ? ` (${detail.costUpdatedAtKst.slice(5, 16)})` : ''}`
                            : '비용 미연동'
                          : '비용 열람 권한 없음 (서버 제거됨)'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                      {[
                        {
                          label: '실제 광고비',
                          val: !detail.canReadCost
                            ? '권한 필요'
                            : mediaFilter === 'all'
                              ? '분리 조회'
                              : detail.summary.spend === null
                                ? '미연동'
                                : formatWon(detail.summary.spend),
                        },
                        {
                          label: '방문 (UV)',
                          val: formatCount(detail.summary.browsers, '명'),
                          note:
                            detail.visitPv > 0
                              ? `PV ${formatCount(detail.visitPv, '회')}`
                              : undefined,
                        },
                        { label: '상담 접수', val: formatCount(detail.summary.leads, '건') },
                        { label: '중복 제외 신청자', val: formatCount(detail.summary.uniqueApplicants, '명') },
                        {
                          label: '방문 → 상담 전환율',
                          val: formatPct(detail.summary.cvr),
                          note: detail.summary.cvrOver100 ? '100% 초과: 귀속·시차 확인' : undefined,
                        },
                        {
                          label: '상담당 비용',
                          val: !detail.canReadCost
                            ? '권한 필요'
                            : mediaFilter === 'all'
                              ? '분리 조회'
                              : formatWon(detail.summary.cpa),
                        },
                      ].map((kpi) => (
                        <div key={kpi.label} className="rounded-xl bg-[#f4f7f5] border border-[#e3eae5] p-3">
                          <div className="text-[11px] text-[#60736f]">{kpi.label}</div>
                          <div className="text-[15px] sm:text-[16px] font-bold text-[#193f39] tabular-nums mt-0.5 truncate">
                            {kpi.val}
                          </div>
                          {kpi.note && (
                            <div className="text-[10px] font-semibold text-[#9a5c0d] mt-0.5">{kpi.note}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Media Report Metrics (Strictly separated from site browser count!) */}
                  <div>
                    <h3 className="text-[14px] font-bold text-[#193f39] mb-2.5">매체 보고서 지표 (사이트 방문과 분리)</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                      {[
                        { label: '노출', val: formatCount(detail.summary.impressions) },
                        { label: '링크 클릭', val: formatCount(detail.summary.linkClicks) },
                        { label: 'CTR (클릭률)', val: formatPct(detail.summary.ctr) },
                        { label: 'CPC (클릭당 비용)', val: detail.canReadCost ? formatWon(detail.summary.cpc) : '권한 필요' },
                        { label: '매체 LPV (조회)', val: formatCount(detail.summary.lpv, '회') },
                        { label: '방문당 비용', val: detail.canReadCost ? formatWon(detail.summary.costPerVisit) : '권한 필요' },
                      ].map((m) => (
                        <div key={m.label} className="rounded-xl bg-white border border-[#e3eae5] p-3">
                          <div className="text-[11px] text-[#60736f]">{m.label}</div>
                          <div className="text-[14px] sm:text-[15px] font-bold text-[#254b41] tabular-nums mt-0.5 truncate">
                            {m.val}
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#667670] mt-2 flex items-start gap-1.5">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#295e52]" />
                      <span>
                        매체 LPV는 조회 횟수이며, 방문 (UV)는 통계 페이지와 동일하게 봇을 제외한 순방문자(IP 기준 {formatCount(detail.visitUv, '명')} · PV {formatCount(detail.visitPv, '회')})입니다. 퍼널 탭의 브라우저 수({formatCount(detail.eventBrowsers, '개')})는 이벤트 추적 기준이며 두 수치는 합산하지 않습니다.
                      </span>
                    </p>
                  </div>

                  {/* Daily Trend (CSS bars) */}
                  <div>
                    <h3 className="text-[14px] font-bold text-[#193f39] mb-2.5">일별 추이 (한국 시간 기준)</h3>
                    <div className="rounded-xl border border-[#e3eae5] bg-white p-4 overflow-x-auto">
                      <div className="flex items-end gap-2 sm:gap-3 min-w-[280px] h-[140px]">
                        {detail.dailyTrend.map((d) => {
                          const leadPct = Math.round((d.leads / maxDailyLeads) * 100);
                          const spendPct = detail.canReadCost && d.spend ? Math.round((d.spend / maxDailySpend) * 100) : 0;
                          return (
                            <div key={d.dateKst} className="flex-1 min-w-[38px] flex flex-col items-center gap-1 h-full justify-end">
                              <div className="text-[9.5px] font-bold text-[#1e4a3f] tabular-nums">
                                {d.uniqueApplicants}명
                              </div>
                              <div className="w-full flex items-end justify-center gap-1 h-[84px]">
                                {detail.canReadCost && (
                                  <div
                                    className="w-2.5 sm:w-3 bg-[#cbd8d1] rounded-t"
                                    style={{ height: `${Math.max(d.spend ? 6 : 0, spendPct)}%` }}
                                    title={`지출: ${formatWon(d.spend)}`}
                                  />
                                )}
                                <div
                                  className="w-2.5 sm:w-3 bg-[#215b4c] rounded-t"
                                  style={{ height: `${Math.max(d.leads ? 8 : 2, leadPct)}%` }}
                                  title={`접수: ${d.leads}건 / 순신청: ${d.uniqueApplicants}명`}
                                />
                              </div>
                              <div className="text-[9.5px] text-[#667670] font-mono whitespace-nowrap">
                                {d.dateKst.slice(5)}
                                {d.isProvisional ? '*' : ''}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 mt-3 pt-2.5 border-t border-[#eef2ee] text-[10.5px] text-[#667670]">
                        {detail.canReadCost && (
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2.5 h-2.5 rounded-sm bg-[#cbd8d1]" /> 실제 광고비
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-sm bg-[#215b4c]" /> 상담 접수/순신청
                        </span>
                        <span>* 당일 잠정 · 자정 전후 접수 시차가 발생할 수 있습니다.</span>
                      </div>
                    </div>
                  </div>

                  {/* Legacy 5-day campaign comparison (Admin + /lg-special only) */}
                  {isLgSpecial && campaign5d && (
                    <div className="rounded-xl bg-[#eef4f1] border border-[#cde0d6] p-4 space-y-2">
                      <div className="text-[12.5px] font-bold text-[#1d463b] flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        기존 5일 캠페인 보고서(lg_special_funnel) 대조 (이중 합산 없음)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11.5px]">
                        <div className="bg-white rounded-lg p-3 border border-[#dae6df]">
                          <div className="font-bold text-[#2f4e45] mb-1">기존 내부 보고서 (campaignReport)</div>
                          <div className="text-[#566863] space-y-0.5 tabular-nums">
                            <div>집계 시각(KST): {campaign5d.legacyReport.asOfKST}</div>
                            <div>브라우저: {campaign5d.legacyReport.total.browsers}개 · 접수: {campaign5d.legacyReport.total.leads}건 · 순신청: {campaign5d.legacyReport.total.uniqueApplicants}명</div>
                            <div>미귀속(special): {campaign5d.legacyReport.unattributedSpecial}건 · 부분집계: {campaign5d.legacyReport.partial ? '예' : '아니오'} · 만료: {campaign5d.legacyReport.expired ? '예' : '아니오'}</div>
                          </div>
                        </div>
                        {campaign5d.newSummary && (
                          <div className="bg-white rounded-lg p-3 border border-[#dae6df]">
                            <div className="font-bold text-[#2f4e45] mb-1">신규 공통 통계 ({campaign5d.newSummary.windowKst})</div>
                            <div className="text-[#566863] space-y-0.5 tabular-nums">
                              <div>브라우저: {campaign5d.newSummary.browsers}개</div>
                              <div>접수: {campaign5d.newSummary.leads}건 · 순신청: {campaign5d.newSummary.uniqueApplicants}명</div>
                              <div className="text-[10.5px] text-[#6d7a74]">{campaign5d.note}</div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: BREAKDOWN */}
              {activeTab === 'breakdown' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[14px] font-bold text-[#193f39]">매체 · 캠페인 · 광고세트 · 소재별 실적</h3>
                    <span className="text-[11px] text-[#667670]">행을 클릭하면 해당 조건으로 이탈 단계를 좁힙니다.</span>
                  </div>

                  <div className="rounded-xl border border-[#e3eae5] bg-white overflow-x-auto">
                    <table className="w-full text-[12px] whitespace-nowrap">
                      <thead className="bg-[#f2f6f3] text-[#2c4b42] border-b border-[#dde5df]">
                        <tr>
                          <th className="text-left px-3 py-2.5 font-bold">매체</th>
                          <th className="text-left px-3 py-2.5 font-bold">캠페인</th>
                          <th className="text-left px-3 py-2.5 font-bold">광고세트</th>
                          <th className="text-left px-3 py-2.5 font-bold">소재</th>
                          {detail.canReadCost && <th className="text-right px-3 py-2.5 font-bold">비용</th>}
                          <th className="text-right px-3 py-2.5 font-bold">클릭</th>
                          <th className="text-right px-3 py-2.5 font-bold">방문</th>
                          <th className="text-right px-3 py-2.5 font-bold">열기</th>
                          <th className="text-right px-3 py-2.5 font-bold">접수</th>
                          <th className="text-right px-3 py-2.5 font-bold">순신청</th>
                          <th className="text-right px-3 py-2.5 font-bold">전환율</th>
                          {detail.canReadCost && <th className="text-right px-3 py-2.5 font-bold">상담당 비용</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef2ee]">
                        {detail.breakdownRows.map((row, idx) => (
                          <tr
                            key={`${row.platform}-${row.utmCampaign}-${row.adsetId}-${row.utmContent}-${idx}`}
                            onClick={() => {
                              setFunnelFilter({
                                platform: row.platform,
                                utmCampaign: row.utmCampaign,
                                adsetId: row.adsetId,
                                utmContent: row.utmContent,
                              });
                              setActiveTab('funnel');
                            }}
                            className="hover:bg-[#f1f7f3] cursor-pointer transition-colors"
                          >
                            <td className="px-3 py-2.5 font-semibold text-[#23433b]">{row.platform}</td>
                            <td className="px-3 py-2.5 font-mono text-[11.5px]">
                              {row.utmCampaign === '미귀속' ? (
                                <span className="text-[#925c16] font-sans font-bold">미귀속</span>
                              ) : (
                                row.utmCampaign
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[11.5px] text-[#556761]">{row.adsetId}</td>
                            <td className="px-3 py-2.5 font-mono text-[11.5px]">
                              {row.utmContent === '미귀속' ? (
                                <span className="text-[#925c16] font-sans font-bold">미귀속</span>
                              ) : (
                                row.utmContent
                              )}
                            </td>
                            {detail.canReadCost && (
                              <td className="px-3 py-2.5 text-right tabular-nums">{formatWon(row.spend)}</td>
                            )}
                            <td className="px-3 py-2.5 text-right tabular-nums">{formatCount(row.linkClicks)}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums">{formatCount(row.browsers)}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums">{formatCount(row.opens)}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums">{formatCount(row.leads)}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums font-semibold">{formatCount(row.uniqueApplicants)}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums">{formatPct(row.cvr)}</td>
                            {detail.canReadCost && (
                              <td className="px-3 py-2.5 text-right tabular-nums font-semibold">{formatWon(row.cpa)}</td>
                            )}
                          </tr>
                        ))}
                        {detail.breakdownRows.length === 0 && (
                          <tr>
                            <td colSpan={detail.canReadCost ? 12 : 10} className="px-4 py-10 text-center text-[#75847e]">
                              선택한 조건에 일치하는 유입·소재 데이터가 없습니다.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[11px] text-[#667670]">
                    ※ 전체 방문 브라우저와 순신청자는 행별 단순 합산이 아니라 전체 조회 범위에서 다시 중복 제거합니다. 개인 단위 원자료는 제공하지 않습니다.
                  </p>
                </div>
              )}

              {/* TAB: FUNNEL */}
              {activeTab === 'funnel' && (
                <div className="space-y-5">
                  {funnelFilter && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#edf5f0] border border-[#cde0d6] text-[12px] text-[#1d473b]">
                      <span>
                        세부 필터 적용: <strong>{funnelFilter.platform}</strong> / {funnelFilter.utmCampaign} / {funnelFilter.utmContent}
                      </span>
                      <button
                        type="button"
                        onClick={() => setFunnelFilter(null)}
                        className="inline-flex items-center gap-1 font-bold underline cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        전체로 복귀
                      </button>
                    </div>
                  )}

                  {/* Sequential Funnel Bars */}
                  <div className="rounded-xl border border-[#e3eae5] bg-white p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[14px] font-bold text-[#193f39]">순차 이탈 퍼널 (브라우저 기준)</h3>
                      <span className="text-[11px] text-[#667670]">이전 단계를 순서대로 거친 브라우저만 집계</span>
                    </div>

                    <div className="space-y-2.5">
                      {detail.funnel.stages.map((st, idx) => {
                        const widthPct = detail.funnel.stages[0].count > 0 ? (st.count / baseFunnelCount) * 100 : 0;
                        return (
                          <div key={st.stage} className="grid grid-cols-[84px_1fr_44px] sm:grid-cols-[100px_1fr_52px_160px] items-center gap-2 sm:gap-3">
                            <span className="text-[12px] font-semibold text-[#23433b] truncate">{st.label}</span>
                            <div className="h-4 rounded bg-[#edf2ef] overflow-hidden">
                              <div
                                className="h-full bg-[#2a7b63] rounded transition-all duration-300"
                                style={{ width: `${Math.max(st.count > 0 ? 3 : 0, widthPct)}%` }}
                              />
                            </div>
                            <span className="text-right font-bold text-[12.5px] text-[#193f39] tabular-nums">
                              {st.count}
                            </span>
                            <span className="col-span-3 sm:col-span-1 text-right text-[11px] text-[#63746e] tabular-nums">
                              {idx === 0
                                ? '기준 단계'
                                : st.dropRate === null
                                  ? '—'
                                  : `이탈 ${st.dropCount}개 (${st.dropRate.toFixed(2)}%)`}
                              {st.skippedRawCount > 0 && ` · 건너뜀 ${st.skippedRawCount}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {detail.funnel.largestDropStage && (
                      <div className="mt-3 p-3.5 rounded-xl bg-[#eef6f1] border border-[#cde0d6] text-[12.5px] text-[#1a4338]">
                        <strong>가장 많이 줄어든 구간:</strong> {detail.funnel.largestDropStage.fromLabel} → {detail.funnel.largestDropStage.toLabel} (이탈 {detail.funnel.largestDropStage.dropCount}개
                        {detail.funnel.largestDropStage.dropRate !== null ? ` · ${detail.funnel.largestDropStage.dropRate.toFixed(2)}%` : ''})
                      </div>
                    )}
                  </div>

                  {/* Non-success overlapping behaviors */}
                  <div className="rounded-xl border border-[#e3eae5] bg-white p-4 space-y-2.5">
                    <h3 className="text-[13.5px] font-bold text-[#193f39]">
                      성공 화면에 도달하지 않은 브라우저 행동 ({detail.funnel.nonSuccessBrowserCount}개 · 중복 가능)
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                      {NON_SUCCESS_BEHAVIORS.map((b) => (
                        <div key={b} className="rounded-lg bg-[#f6f8f6] border border-[#e5ebe7] px-3 py-2">
                          <div className="text-[10.5px] text-[#60736f] truncate">{FUNNEL_STAGE_LABELS[b]}</div>
                          <div className="text-[14px] font-bold text-[#1d3932] tabular-nums">
                            {detail.funnel.nonSuccessBehaviors[b] || 0}개
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#667670]">
                      ※ 동일 브라우저가 여러 행동을 반복할 수 있으므로 항목을 합산하거나 단일 이탈 원인으로 단정하지 않습니다.
                    </p>
                  </div>

                  {/* CRM Reconciliation */}
                  <div className={`rounded-xl border p-4 space-y-2 ${detail.crmReconciliation.mismatch ? 'bg-[#fff8e8] border-[#efd9a6]' : 'bg-[#f4f7f5] border-[#dce4de]'}`}>
                    <h3 className="text-[13.5px] font-bold text-[#193f39]">서버 실제 접수(CRM) 대조</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
                      <div className="bg-white rounded-lg p-2.5 border border-[#e3eae5]">
                        <div className="text-[10.5px] text-[#60736f]">화면 성공 이벤트</div>
                        <div className="text-[15px] font-bold tabular-nums">{detail.crmReconciliation.screenSuccessCount}개</div>
                      </div>
                      <div className="bg-white rounded-lg p-2.5 border border-[#e3eae5]">
                        <div className="text-[10.5px] text-[#60736f]">CRM 실제 접수</div>
                        <div className="text-[15px] font-bold tabular-nums text-[#215b4c]">{detail.crmReconciliation.crmLeads}건</div>
                      </div>
                      <div className="bg-white rounded-lg p-2.5 border border-[#e3eae5]">
                        <div className="text-[10.5px] text-[#60736f]">중복 제외 신청자</div>
                        <div className="text-[15px] font-bold tabular-nums">{detail.crmReconciliation.uniqueApplicants}명</div>
                      </div>
                      <div className="bg-white rounded-lg p-2.5 border border-[#e3eae5]">
                        <div className="text-[10.5px] text-[#60736f]">형식 불명/누락 번호</div>
                        <div className="text-[15px] font-bold tabular-nums">{detail.crmReconciliation.invalidPhoneLeads}건</div>
                      </div>
                    </div>
                    {detail.crmReconciliation.mismatchNotice && (
                      <p className="text-[11.5px] text-[#7a4d09] font-medium pt-1">
                        {detail.crmReconciliation.mismatchNotice}
                      </p>
                    )}
                  </div>

                  {/* Small sample note */}
                  {detail.isSmallSample && (
                    <div className="rounded-xl bg-[#f5f7f9] border border-[#dce2ea] p-3.5 text-[11.5px] text-[#405166] space-y-1">
                      <div className="font-bold">표본 주의 안내 (자동 우승·원인 단정 보류)</div>
                      <div>• 관측 사실: 현재 조건의 방문 브라우저 {detail.summary.browsers}개, 순신청 {detail.summary.uniqueApplicants}명입니다.</div>
                      <div>• 가능한 원인: 표본이 작을 때는 우연 변동이 크며 기기 크기 미측정 시 화면 배치 원인으로 단정하지 않습니다.</div>
                      <div>• 다음 실험: 최소 모수가 쌓일 때까지 동일 기준으로 관찰하거나 소재·메시지를 분리해 A/B 테스트를 이어가세요.</div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
