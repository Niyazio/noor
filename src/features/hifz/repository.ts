import { SURAHS } from '@/content/generated/surahs';
import type { SqlDb } from '@/db/types';
import { review, type Grade } from './schedule';

export interface Passage {
  id: number;
  surah: number;
  fromAyah: number;
  toAyah: number;
  level: number;
  dueKey: string;
  lastReviewKey: string | null;
  reviews: number;
}

interface Row {
  id: number; surah: number; from_ayah: number; to_ayah: number; level: number; due_key: string; last_review_key: string | null; reviews: number;
}

const map = (r: Row): Passage => ({
  id: r.id, surah: r.surah, fromAyah: r.from_ayah, toAyah: r.to_ayah, level: r.level, dueKey: r.due_key, lastReviewKey: r.last_review_key, reviews: r.reviews,
});

export async function listPassages(db: SqlDb): Promise<Passage[]> {
  return (await db.getAllAsync<Row>('SELECT * FROM hifz_passages ORDER BY due_key, surah, from_ayah')).map(map);
}

export async function getPassage(db: SqlDb, id: number): Promise<Passage | null> {
  const r = await db.getFirstAsync<Row>('SELECT * FROM hifz_passages WHERE id = ?', id);
  return r ? map(r) : null;
}

/** Adds passages, due today. Ones that are already in the list keep their progress. Returns how many were new. */
export async function addPassages(db: SqlDb, surah: number, ranges: { from: number; to: number }[], todayKey: string, now = Date.now()): Promise<number> {
  const info = SURAHS[surah - 1];
  if (!info || ranges.some((r) => r.from < 1 || r.to < r.from || r.to > info.ayahCount)) throw new RangeError('Invalid passage');
  let added = 0;
  await db.withTransactionAsync(async () => {
    for (const r of ranges) {
      const exists = await db.getFirstAsync('SELECT 1 AS x FROM hifz_passages WHERE surah = ? AND from_ayah = ? AND to_ayah = ?', surah, r.from, r.to);
      if (exists) continue;
      await db.runAsync('INSERT INTO hifz_passages (surah, from_ayah, to_ayah, level, due_key, reviews, created_at) VALUES (?, ?, ?, 0, ?, 0, ?)', surah, r.from, r.to, todayKey, now);
      added++;
    }
  });
  return added;
}

export async function recordReview(db: SqlDb, id: number, grade: Grade, todayKey: string): Promise<Passage | null> {
  const p = await getPassage(db, id);
  if (!p) return null;
  const next = review(p.level, grade, todayKey);
  await db.runAsync('UPDATE hifz_passages SET level = ?, due_key = ?, last_review_key = ?, reviews = reviews + 1 WHERE id = ?', next.level, next.dueKey, todayKey, id);
  return getPassage(db, id);
}

export async function removePassage(db: SqlDb, id: number): Promise<void> {
  await db.runAsync('DELETE FROM hifz_passages WHERE id = ?', id);
}
