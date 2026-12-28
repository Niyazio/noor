import type { SqlDb } from '@/db/types';
import { firstUnread, KHATM_AYAHS, portionFor, type KhatmPlan, type Portion } from './plan';

export interface KhatmStatus {
  plan: KhatmPlan;
  /** Distinct ayahs read since the plan started. */
  read: number;
  percent: number;
  /** Null once every ayah has been read. */
  next: { surah: number; ayah: number; page: number } | null;
  /** Null when the whole Quran was already finished before today. */
  portion: Portion | null;
  doneToday: boolean;
}

async function locate(content: SqlDb, id: number | null) {
  return id == null ? null : content.getFirstAsync<{ surah: number; ayah: number; page: number }>('SELECT surah, ayah, page FROM ayahs WHERE id = ?', id);
}

export async function khatmStatus(user: SqlDb, content: SqlDb, plan: KhatmPlan, todayKey: string): Promise<KhatmStatus> {
  const rows = await user.getAllAsync<{ ayah_id: number; first: string }>(
    'SELECT ayah_id, MIN(date_key) AS first FROM ayah_reads WHERE date_key >= ? GROUP BY ayah_id', plan.startKey,
  );
  const all = new Set(rows.map((r) => r.ayah_id));
  const beforeToday = new Set(rows.filter((r) => r.first < todayKey).map((r) => r.ayah_id));
  const next = await locate(content, firstUnread(all));
  const start = await locate(content, firstUnread(beforeToday));
  const portion = start ? portionFor(plan, todayKey, start.page) : null;
  return {
    plan,
    read: all.size,
    percent: Math.floor((all.size / KHATM_AYAHS) * 1000) / 10,
    next,
    portion,
    doneToday: !next || (!!portion && next.page > portion.toPage),
  };
}
