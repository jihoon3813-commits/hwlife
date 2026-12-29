import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  PlugZap,
} from 'lucide-react';
import type { DataCollectionStatus } from '../../../convex/landingAdCore';

export interface CardAdSummaryData {
  landingId: string;
  name: string;
  path: string;
  normalizedPath: string;
  isActive: boolean;
  status: DataCollectionStatus;
  coverage: {
    normalizedPath: string;
    channelMode: string;
    inquiryStore: string;
    trackingStatus: 'full' | 'partial' | 'not_installed' | 'external';
    trackingLabel: string;
    unsupportedReason?: string;
  };
  browsers: number;
  visitUv?: number;
  visitPv?: number;
  eventBrowsers?: number;
  sessions: number;
  leads: number;
  uniqueApplicants: number;
  invalidPhoneLeads: number;
  cvr: number | null;
  cvrOver100: boolean;
  lastEventAtKst: string | null;
  hasMixedScope: boolean;
  costRestricted: boolean;
  spend: number | null;
  cpa: number | null;
  costSource: string | null;
  costUpdatedAtKst: string | null;
  hasAllocationConflict: boolean;
}

export function formatWon(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${Math.round(value).toLocaleString('ko-KR')}원`;
}

export function formatCount(value: number | null | undefined, unit = ''): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${Math.round(value).toLocaleString('ko-KR')}${unit}`;
}

export function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value.toFixed(2)}%`;
}

function StatusBadge({ data }: { data: CardAdSummaryData }) {
  if (data.hasAllocationConflict) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-[#fff1f0] text-[#a8382c] border border-[#f5c2bd]">
        <AlertCircle className="w-3 h-3 shrink-0" />
        배분 불가 충돌
      </span>
    );
  }
  if (data.status === 'partial') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-[#fff4dd] text-[#80520a] border border-[#f0d59b]">
        <AlertTriangle className="w-3 h-3 shrink-0" />
        일부 집계
      </span>
    );
  }
  if (data.status === 'not_installed') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-[#f1f3ef] text-[#5e6a64] border border-[#dbe0d6]">
        <PlugZap className="w-3 h-3 shrink-0" />
        설치 필요
      </span>
    );
  }
  if (data.status === 'expired') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-[#f1f3ef] text-[#6d786c] border border-[#dbe0d6]">
        <Clock className="w-3 h-3 shrink-0" />
        보존기간 만료
      </span>
    );
  }
  if (data.costRestricted) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-[#f2f4f8] text-[#4c5b75] border border-[#d6dce6]">
        <Lock className="w-3 h-3 shrink-0" />
        비용 비공개
      </span>
    );
  }
  if (data.hasMixedScope) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-[#eef3f8] text-[#35557a] border border-[#cbd7e6]">
        <AlertTriangle className="w-3 h-3 shrink-0" />
        유료·자연 혼합
      </span>
    );
  }
  if (data.status === 'no_spend') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-[#fff4dd] text-[#80520a] border border-[#f0d59b]">
        <AlertTriangle className="w-3 h-3 shrink-0" />
        비용 미연동
      </span>
    );
  }
  if (data.status === 'zero_data') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-[#f4f6f2] text-[#63706a] border border-[#e0e5dc]">
        <Clock className="w-3 h-3 shrink-0" />
        집계 0건
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-[#e9f4ed] text-[#285b4e] border border-[#c7e0d0]">
      <CheckCircle2 className="w-3 h-3 shrink-0" />
      {data.costSource || '수집 정상'}
    </span>
  );
}

interface LandingAdSummaryStripProps {
  data?: CardAdSummaryData;
  isLoading: boolean;
  includesToday?: boolean;
  asOfKst?: string;
}

export default function LandingAdSummaryStrip({
  data,
  isLoading,
  includesToday,
  asOfKst,
}: LandingAdSummaryStripProps) {
  if (isLoading) {
    return (
      <div className="rounded-xl bg-[#f5f8f6] border border-[#e5ebe7] p-2.5 sm:p-3 animate-pulse">
        <div className="grid grid-cols-3 lg:grid-cols-6 gap-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-1">
              <div className="h-2.5 w-12 rounded bg-[#e1e8e4]" />
              <div className="h-4 w-16 rounded bg-[#d5dfd9]" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl bg-[#f7f8f5] border border-[#e8ece5] px-3 py-2 text-[11px] text-[#75827b] flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1">
          <Lock className="w-3 h-3" />
          광고 통계 세션을 확인 중이거나 권한이 없습니다.
        </span>
      </div>
    );
  }

  const spendText = data.costRestricted
    ? '권한 필요'
    : data.hasMixedScope
      ? '분리 조회'
      : data.spend === null
        ? '미연동'
        : formatWon(data.spend);

  const cpaText = data.costRestricted
    ? '권한 필요'
    : data.hasMixedScope
      ? '분리 조회'
      : data.cpa === null
        ? '—'
        : formatWon(data.cpa);

  const visitSubText =
    data.visitPv !== undefined && data.visitPv > 0
      ? `PV ${formatCount(data.visitPv, '회')}`
      : undefined;

  const cells = [
    { label: '실제 광고비', value: spendText, sub: data.costRestricted ? '비공개' : undefined },
    { label: '방문 (UV)', value: formatCount(data.browsers, '명'), sub: visitSubText },
    { label: '상담 접수', value: formatCount(data.leads, '건') },
    { label: '중복 제외 신청자', value: formatCount(data.uniqueApplicants, '명') },
    {
      label: '전환율',
      value: formatPct(data.cvr),
      warn: data.cvrOver100 ? '100% 초과 확인' : undefined,
    },
    { label: '상담당 비용', value: cpaText },
  ];

  return (
    <div className="rounded-xl bg-[#f5f8f6] border border-[#e5ebe7] p-2.5 sm:p-3 space-y-2">
      <div className="grid grid-cols-3 sm:grid-cols-3 xl:grid-cols-6 gap-x-2 gap-y-2.5">
        {cells.map((c) => (
          <div key={c.label} className="min-w-0">
            <div className="text-[10px] font-medium text-[#667670] truncate">{c.label}</div>
            <div
              className="text-[12.5px] sm:text-[13px] font-bold text-[#1d3932] truncate tabular-nums leading-tight mt-0.5"
              title={c.value}
            >
              {c.value}
            </div>
            {c.sub && !c.warn && (
              <div className="text-[9.5px] font-medium text-[#667670] truncate tabular-nums">{c.sub}</div>
            )}
            {c.warn && (
              <div className="text-[9.5px] font-semibold text-[#9a5c0d] truncate">{c.warn}</div>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-[#e5ece8]">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge data={data} />
          {data.coverage.trackingStatus !== 'full' && (
            <span className="text-[10px] text-[#6d7a74] font-medium">
              ({data.coverage.trackingLabel})
            </span>
          )}
        </div>
        <div className="text-[10px] text-[#6f7d77] font-mono tabular-nums">
          {asOfKst ? `${asOfKst.slice(5, 16)} 집계` : '집계 대기'}
          {includesToday ? ' · 당일 잠정' : ''}
        </div>
      </div>
    </div>
  );
}
