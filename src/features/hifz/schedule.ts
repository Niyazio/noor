import { addDaysToKey } from '@/lib/dateKey';

/**
 * Review spacing for memorised passages. Each successful review moves a passage one step
 * further out; forgetting it starts again from tomorrow.
 */
export const INTERVALS = [1, 3, 7, 14, 30, 60, 90] as const;
export const MAX_LEVEL = INTERVALS.length;

export type Grade = 'again' | 'hard' | 'good';

export interface Progress {
  /** 0 = new or forgotten … MAX_LEVEL = strongest. */
  level: number;
  dueKey: string;
}

export function review(level: number, grade: Grade, todayKey: string): Progress {
  const current = Math.min(MAX_LEVEL, Math.max(0, Math.floor(level)));
  if (grade === 'again') return { level: 0, dueKey: addDaysToKey(todayKey, 1) };
  if (grade === 'hard') {
    const base = INTERVALS[Math.max(0, current - 1)];
    return { level: current, dueKey: addDaysToKey(todayKey, Math.max(1, Math.ceil(base / 2))) };
  }
  const next = Math.min(MAX_LEVEL, current + 1);
  return { level: next, dueKey: addDaysToKey(todayKey, INTERVALS[next - 1]) };
}

/** Splits an ayah range into consecutive passages of at most `size` ayahs. */
export function splitPassage(from: number, to: number, size: number): { from: number; to: number }[] {
  if (size < 1) throw new RangeError('size must be at least 1');
  const out: { from: number; to: number }[] = [];
  for (let a = from; a <= to; a += size) out.push({ from: a, to: Math.min(to, a + size - 1) });
  return out;
}
