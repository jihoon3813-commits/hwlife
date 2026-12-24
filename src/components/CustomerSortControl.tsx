import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { getInquiryActivityTime } from '../utils/inquiryActivity';

export type CustomerSortField = 'updated' | 'created';
export type CustomerSortDirection = 'desc' | 'asc';

export interface CustomerSortState {
  field: CustomerSortField;
  direction: CustomerSortDirection;
}

const DEFAULT_SORT: CustomerSortState = {
  field: 'updated',
  direction: 'desc',
};

const STORAGE_KEY = 'admin_customer_sort_v1';
const SYNC_EVENT = 'adm-customer-sort-change';

function readStoredSort(): CustomerSortState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SORT;
    const parsed = JSON.parse(raw);
    const field: CustomerSortField = parsed?.field === 'created' ? 'created' : 'updated';
    const direction: CustomerSortDirection = parsed?.direction === 'asc' ? 'asc' : 'desc';
    return { field, direction };
  } catch {
    return DEFAULT_SORT;
  }
}

export function useCustomerSort(): [CustomerSortState, (next: CustomerSortState) => void] {
  const [sortState, setSortStateInternal] = useState<CustomerSortState>(() => readStoredSort());

  const setSortState = (next: CustomerSortState) => {
    setSortStateInternal(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: next }));
  };

  useEffect(() => {
    const handleSync = (e: Event) => {
      const next = (e as CustomEvent<CustomerSortState>).detail;
      if (
        next &&
        (next.field === 'updated' || next.field === 'created') &&
        (next.direction === 'desc' || next.direction === 'asc')
      ) {
        setSortStateInternal(next);
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setSortStateInternal(readStoredSort());
      }
    };
    window.addEventListener(SYNC_EVENT, handleSync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(SYNC_EVENT, handleSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return [sortState, setSortState];
}

export function sortCustomerInquiries(
  a: { createdAt?: number; updatedAt?: number; _creationTime?: number } | null | undefined,
  b: { createdAt?: number; updatedAt?: number; _creationTime?: number } | null | undefined,
  sort: CustomerSortState
): number {
  const aCreated = Number(a?.createdAt || a?._creationTime || 0);
  const bCreated = Number(b?.createdAt || b?._creationTime || 0);
  const aPrimary = sort.field === 'updated' ? getInquiryActivityTime(a) : aCreated;
  const bPrimary = sort.field === 'updated' ? getInquiryActivityTime(b) : bCreated;

  const diff = sort.direction === 'desc' ? bPrimary - aPrimary : aPrimary - bPrimary;
  if (diff !== 0) return diff;

  const aFallback = sort.field === 'updated' ? aCreated : getInquiryActivityTime(a);
  const bFallback = sort.field === 'updated' ? bCreated : getInquiryActivityTime(b);
  return sort.direction === 'desc' ? bFallback - aFallback : aFallback - bFallback;
}

interface CustomerSortControlProps {
  value: CustomerSortState;
  onChange: (next: CustomerSortState) => void;
}

export default function CustomerSortControl({ value, onChange }: CustomerSortControlProps) {
  const toggleDirection = () => {
    onChange({
      ...value,
      direction: value.direction === 'desc' ? 'asc' : 'desc',
    });
  };

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0" role="group" aria-label="고객 정렬 기준">
      <div className="adm-segmented !p-0.5 shrink-0">
        {(
          [
            { key: 'updated', label: '수정순' },
            { key: 'created', label: '등록순' },
          ] as { key: CustomerSortField; label: string }[]
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onChange({ ...value, field: item.key })}
            className={`!px-2.5 !py-1 !text-[11.5px] font-bold ${value.field === item.key ? 'active' : ''}`}
            aria-pressed={value.field === item.key}
            title={`${item.label}으로 정렬`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={toggleDirection}
        className="inline-flex items-center gap-1 h-[28px] px-2 rounded-[8px] border border-[#dce3d8] bg-white hover:bg-[#f2f5f0] text-[#263d36] text-[11.5px] font-bold transition-colors cursor-pointer whitespace-nowrap"
        title={
          value.direction === 'desc'
            ? '현재 내림차순(최신순) · 클릭하여 오름차순(오래된순)으로 전환'
            : '현재 오름차순(오래된순) · 클릭하여 내림차순(최신순)으로 전환'
        }
        aria-label={`정렬 방향: ${value.direction === 'desc' ? '내림차순' : '오름차순'}`}
      >
        {value.direction === 'desc' ? (
          <>
            <ArrowDown className="w-3.5 h-3.5 text-[#295e52]" />
            <span>내림차순</span>
          </>
        ) : (
          <>
            <ArrowUp className="w-3.5 h-3.5 text-[#295e52]" />
            <span>오름차순</span>
          </>
        )}
      </button>
    </div>
  );
}
