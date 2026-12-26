import { daysBetweenKeys } from '@/lib/dateKey';

export const KHATM_PAGES = 604;
export const KHATM_AYAHS = 6236;

export interface KhatmPlan {
  startKey: string;
  days: number;
}

/** The first ayah (1-based id) missing from `readIds`, or null when all have been read. */
export function firstUnread(readIds: Iterable<number>, total = KHATM_AYAHS): number | null {
  const read = readIds instanceof Set ? readIds : new Set(readIds);
  for (let id = 1; id <= total; id++) if (!read.has(id)) return id;
  return null;
}

export interface Portion {
  fromPage: number;
  toPage: number;
  /** Days left including today. After the target date this stays at 1. */
  daysLeft: number;
  overdue: boolean;
}

/**
 * Today's pages. `startPage` is where the reader stood when today began, so the portion does not
 * move while they read. Missed days are spread over the days that remain.
 */
export function portionFor(plan: KhatmPlan, todayKey: string, startPage: number): Portion {
  const elapsed = Math.max(0, daysBetweenKeys(plan.startKey, todayKey));
  const daysLeft = Math.max(1, plan.days - elapsed);
  const pages = Math.ceil((KHATM_PAGES - startPage + 1) / daysLeft);
  return { fromPage: startPage, toPage: Math.min(KHATM_PAGES, startPage + pages - 1), daysLeft, overdue: elapsed >= plan.days };
}
