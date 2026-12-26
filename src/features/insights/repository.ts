import type { SqlDb } from '@/db/types';

export interface ReadingInsights {
  counts: Map<string, number>;
  /** Share of each juz read at least once, index 0 = juz 1. */
  juz: number[];
  distinct: number;
}

export async function readingInsights(user: SqlDb, content: SqlDb): Promise<ReadingInsights> {
  const days = await user.getAllAsync<{ date_key: string; n: number }>('SELECT date_key, COUNT(*) AS n FROM ayah_reads GROUP BY date_key');
  const ids = await user.getAllAsync<{ ayah_id: number }>('SELECT DISTINCT ayah_id FROM ayah_reads ORDER BY ayah_id');
  const bounds = await content.getAllAsync<{ first: number; last: number }>('SELECT MIN(id) AS first, MAX(id) AS last FROM ayahs GROUP BY juz ORDER BY juz');
  return {
    counts: new Map(days.map((d) => [d.date_key, d.n])),
    juz: bounds.map((b) => ids.filter((r) => r.ayah_id >= b.first && r.ayah_id <= b.last).length / (b.last - b.first + 1)),
    distinct: ids.length,
  };
}
