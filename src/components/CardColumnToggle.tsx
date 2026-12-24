import React, { useEffect, useState } from 'react';

export type CardColumnCount = 1 | 2 | 3;

const STORAGE_KEY = 'admin_customer_card_columns_v2';

function readStoredColumns(): CardColumnCount {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === '1') return 1;
    if (raw === '2') return 2;
    if (raw === '3') return 3;
  } catch {
    // ignore storage errors
  }
  return 1;
}

export function useCardColumns(): [CardColumnCount, (cols: CardColumnCount) => void] {
  const [columns, setColumnsState] = useState<CardColumnCount>(() => readStoredColumns());

  const setColumns = (cols: CardColumnCount) => {
    setColumnsState(cols);
    try {
      localStorage.setItem(STORAGE_KEY, String(cols));
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent('adm-card-columns-change', { detail: cols }));
  };

  useEffect(() => {
    const handleSync = (e: Event) => {
      const next = (e as CustomEvent<CardColumnCount>).detail;
      if (next === 1 || next === 2 || next === 3) {
        setColumnsState(next);
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setColumnsState(readStoredColumns());
      }
    };
    window.addEventListener('adm-card-columns-change', handleSync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('adm-card-columns-change', handleSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return [columns, setColumns];
}

interface CardColumnToggleProps {
  value: CardColumnCount;
  onChange: (cols: CardColumnCount) => void;
}

export default function CardColumnToggle({ value, onChange }: CardColumnToggleProps) {
  return (
    <div
      className="adm-segmented !p-0.5 shrink-0"
      role="group"
      aria-label="카드 열 수 선택"
    >
      {([1, 2, 3] as CardColumnCount[]).map((col) => (
        <button
          key={col}
          type="button"
          onClick={() => onChange(col)}
          className={`!px-2.5 !py-1 !text-[11.5px] font-bold ${value === col ? 'active' : ''}`}
          aria-pressed={value === col}
          title={`${col}열 보기로 전환`}
        >
          {col}열
        </button>
      ))}
    </div>
  );
}
