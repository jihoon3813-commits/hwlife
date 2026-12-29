import React, { useEffect, useState } from 'react';

export function formatMoneyDisplay(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const digits = String(value).replace(/[^\d-]/g, '');
  if (!digits || digits === '-') return digits;
  const num = Number(digits);
  if (!Number.isFinite(num)) return '';
  return num.toLocaleString('ko-KR');
}

export function parseMoneyValue(raw: string): number {
  const cleaned = String(raw || '').replace(/[^\d-]/g, '');
  if (!cleaned || cleaned === '-') return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

interface MoneyInputProps {
  value: number | string | null | undefined;
  onValueChange?: (numericValue: number, formatted: string) => void;
  onCommit?: (numericValue: number) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  allowEmpty?: boolean;
}

/**
 * 천 단위 콤마가 자동으로 적용되는 금액 입력 컴포넌트
 */
export default function MoneyInput({
  value,
  onValueChange,
  onCommit,
  placeholder = '0',
  className = '',
  disabled = false,
  allowEmpty = false,
}: MoneyInputProps) {
  const [display, setDisplay] = useState<string>(() => formatMoneyDisplay(value));

  useEffect(() => {
    const next = formatMoneyDisplay(value);
    setDisplay((prev) => {
      if (allowEmpty && value === '' && prev === '') return prev;
      return next;
    });
  }, [value, allowEmpty]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const isNegative = raw.trim().startsWith('-');
    const digitsOnly = raw.replace(/\D/g, '');
    if (!digitsOnly) {
      const next = isNegative ? '-' : '';
      setDisplay(next);
      if (onValueChange) {
        onValueChange(0, allowEmpty ? '' : next);
      }
      return;
    }
    const num = Number(isNegative ? `-${digitsOnly}` : digitsOnly);
    const formatted = Number.isFinite(num) ? num.toLocaleString('ko-KR') : '';
    setDisplay(formatted);
    if (onValueChange) {
      onValueChange(Number.isFinite(num) ? num : 0, formatted);
    }
  };

  const handleBlur = () => {
    const num = parseMoneyValue(display);
    if (allowEmpty && display.trim() === '') {
      if (onCommit) onCommit(0);
      return;
    }
    setDisplay(num.toLocaleString('ko-KR'));
    if (onCommit) {
      onCommit(num);
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      value={display}
      onChange={handleChange}
      onBlur={handleBlur}
      placeholder={placeholder}
      disabled={disabled}
      className={`tabular-nums ${className}`}
    />
  );
}
