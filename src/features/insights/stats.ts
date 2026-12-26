import { addDaysToKey } from '@/lib/dateKey';

export interface Streaks {
  current: number;
  best: number;
}

/** Runs of consecutive reading days. Today does not break a streak until it is over. */
export function streaks(dateKeys: Iterable<string>, todayKey: string): Streaks {
  const days = new Set(dateKeys);
  let best = 0;
  for (const d of days) {
    if (days.has(addDaysToKey(d, -1))) continue;
    let n = 1;
    while (days.has(addDaysToKey(d, n))) n++;
    best = Math.max(best, n);
  }
  let cursor = days.has(todayKey) ? todayKey : addDaysToKey(todayKey, -1);
  let current = 0;
  while (days.has(cursor)) {
    current++;
    cursor = addDaysToKey(cursor, -1);
  }
  return { current, best };
}

/** Counts for the last `n` days, oldest first, with zeros for days without reading. */
export function lastDays(counts: Map<string, number>, todayKey: string, n: number): { key: string; count: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const key = addDaysToKey(todayKey, i - n + 1);
    return { key, count: counts.get(key) ?? 0 };
  });
}
