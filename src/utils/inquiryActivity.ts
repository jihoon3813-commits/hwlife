import { useEffect, useState } from 'react';

export const INQUIRY_RECENT_WINDOW_MS = 24 * 60 * 60 * 1000;

export type InquiryActivityBadge = 'new' | 'updated' | null;

/**
 * 고객 행의 최근 활동 시각 (수정 시각 vs 등록 시각 중 최신값)
 */
export function getInquiryActivityTime(row?: { createdAt?: number; updatedAt?: number } | null): number {
  if (!row) return 0;
  return Math.max(Number(row.updatedAt || 0), Number(row.createdAt || 0));
}

/**
 * 24시간 이내 신규/수정 라벨 판정
 * - 수정(updatedAt > createdAt) 후 24시간 이내: 'updated' (파란띠)
 * - 등록(createdAt) 후 24시간 이내: 'new' (빨간띠)
 * - 24시간 경과: null (라벨 숨김)
 */
export function getInquiryActivityBadge(
  row?: { createdAt?: number; updatedAt?: number } | null,
  now: number = Date.now()
): InquiryActivityBadge {
  if (!row) return null;
  const createdAt = Number(row.createdAt || 0);
  const updatedAt = Number(row.updatedAt || 0);
  if (updatedAt > createdAt && now - updatedAt < INQUIRY_RECENT_WINDOW_MS) {
    return 'updated';
  }
  if (createdAt > 0 && now - createdAt < INQUIRY_RECENT_WINDOW_MS) {
    return 'new';
  }
  return null;
}

/**
 * 메뉴 빨간색 숫자 / 브라우저 탭 카운트용:
 * 24시간 이내에 등록된 신규 '대기' 고객 여부 (24시간 경과 시 자동 제외)
 */
export function isRecentNewWaiting(
  row?: { status?: string; createdAt?: number } | null,
  now: number = Date.now()
): boolean {
  if (!row) return false;
  const isWaiting = !row.status || row.status === '대기';
  const createdAt = Number(row.createdAt || 0);
  return isWaiting && createdAt > 0 && now - createdAt < INQUIRY_RECENT_WINDOW_MS;
}

/**
 * 열린 탭에서도 24시간 경과 시 라벨/배지가 자동 제거되도록 주기적으로 현재 시각을 갱신
 */
export function useNowTick(intervalMs: number = 60_000): number {
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
