import React from 'react';
import { Calendar, Filter, ArrowUpDown, Upload } from 'lucide-react';
import type { LandingSortKey, MediaFilter, PeriodPreset } from '../../../convex/landingAdCore';

interface LandingAdFilterBarProps {
  period: PeriodPreset;
  onPeriodChange: (next: PeriodPreset) => void;
  customStart: string;
  customEnd: string;
  onCustomStartChange: (next: string) => void;
  onCustomEndChange: (next: string) => void;
  mediaFilter: MediaFilter;
  onMediaFilterChange: (next: MediaFilter) => void;
  adSortKey: LandingSortKey;
  onAdSortKeyChange: (next: LandingSortKey) => void;
  canReadCost: boolean;
  canWriteCost: boolean;
  onOpenSpendModal: () => void;
  rangeLabel?: string;
  includesToday?: boolean;
  unattributedCount?: number;
  externalLeadFormCount?: number;
}

const PERIOD_OPTIONS: Array<{ value: PeriodPreset; label: string }> = [
  { value: 'today', label: '오늘' },
  { value: 'yesterday', label: '어제' },
  { value: '7d', label: '최근 7일' },
  { value: '30d', label: '최근 30일' },
  { value: 'custom', label: '직접 지정' },
];

const MEDIA_OPTIONS: Array<{ value: MediaFilter; label: string }> = [
  { value: 'paid_all', label: '전체 유료' },
  { value: 'instagram', label: '인스타그램' },
  { value: 'facebook', label: '페이스북' },
  { value: 'naver', label: '네이버' },
  { value: 'daangn', label: '당근' },
  { value: 'other', label: '기타' },
  { value: 'all', label: '전체 유입' },
];

export default function LandingAdFilterBar({
  period,
  onPeriodChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  mediaFilter,
  onMediaFilterChange,
  adSortKey,
  onAdSortKeyChange,
  canReadCost,
  canWriteCost,
  onOpenSpendModal,
  rangeLabel,
  includesToday,
  unattributedCount,
  externalLeadFormCount,
}: LandingAdFilterBarProps) {
  return (
    <div className="px-4 py-3 bg-[#f9fbf8] border-b border-[#e8ede5] space-y-2.5">
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {/* Period */}
          <label className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#314a42]">
            <Calendar className="w-3.5 h-3.5 text-[#295e52] shrink-0" />
            <span className="sr-only">기간</span>
            <select
              value={period}
              onChange={(e) => onPeriodChange(e.target.value as PeriodPreset)}
              className="adm-select !py-1.5 !px-2.5 !text-[12px] !min-h-[34px] font-semibold"
              aria-label="조회 기간"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {period === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => onCustomStartChange(e.target.value)}
                className="adm-input !py-1 !px-2 !text-[11.5px] !min-h-[34px] w-[132px]"
                aria-label="시작일 (KST)"
              />
              <span className="text-[11px] text-[#7a8780]">~</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => onCustomEndChange(e.target.value)}
                className="adm-input !py-1 !px-2 !text-[11.5px] !min-h-[34px] w-[132px]"
                aria-label="종료일 (KST)"
              />
            </div>
          )}

          {/* Media Filter */}
          <label className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#314a42]">
            <Filter className="w-3.5 h-3.5 text-[#295e52] shrink-0" />
            <span className="sr-only">매체</span>
            <select
              value={mediaFilter}
              onChange={(e) => onMediaFilterChange(e.target.value as MediaFilter)}
              className="adm-select !py-1.5 !px-2.5 !text-[12px] !min-h-[34px] font-semibold"
              aria-label="유입 매체"
            >
              {MEDIA_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {/* Ad Sort */}
          <label className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#314a42]">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#295e52] shrink-0" />
            <span className="sr-only">정렬</span>
            <select
              value={adSortKey}
              onChange={(e) => onAdSortKeyChange(e.target.value as LandingSortKey)}
              className="adm-select !py-1.5 !px-2.5 !text-[12px] !min-h-[34px] font-semibold"
              aria-label="광고 성과 정렬"
            >
              <option value="default">기본 정렬</option>
              {canReadCost && <option value="spend">비용 높은순</option>}
              <option value="leads">상담 수 높은순</option>
              <option value="cvr">전환율 높은순</option>
              {canReadCost && <option value="cpa">상담당 비용 낮은순</option>}
            </select>
          </label>
        </div>

        {canWriteCost && (
          <button
            type="button"
            onClick={onOpenSpendModal}
            className="adm-btn sage small !min-h-[34px] shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>광고비 입력 · CSV</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#667670]">
        <span>
          기준: <strong className="text-[#263d36]">한국 시간(KST)</strong>
          {rangeLabel ? ` · ${rangeLabel}` : ''}
          {includesToday ? ' · 당일 잠정' : ''}
        </span>
        {typeof externalLeadFormCount === 'number' && externalLeadFormCount > 0 && (
          <span className="text-[#80520a] font-medium">
            외부 리드폼 {externalLeadFormCount}건 분리됨
          </span>
        )}
        {typeof unattributedCount === 'number' && unattributedCount > 0 && (
          <span className="text-[#5e6a64] font-medium">
            미귀속 접수 {unattributedCount}건 분리됨
          </span>
        )}
        {mediaFilter === 'all' && (
          <span className="text-[#35557a] font-medium">
            전체 유입 선택 시 유료 전용 효율(비용·CPA)은 분리됩니다.
          </span>
        )}
      </div>
    </div>
  );
}
