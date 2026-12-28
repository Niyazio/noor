import { SURAHS } from '@/content/generated/surahs';
import type { SqlDb, SqlParam } from '@/db/types';
import { KHATM_AYAHS, type KhatmPlan } from '@/features/khatm/plan';
import { isDateKey } from '@/lib/dateKey';

/**
 * A backup is a plain JSON file of the user's own data. Restoring merges it into what is already on
 * the device. Every value is checked first, because the file may have been edited or damaged.
 */
export const BACKUP_FORMAT = 1;
export class BackupError extends Error {}

type Check = (v: unknown) => boolean;
const int = (min: number, max = Number.MAX_SAFE_INTEGER): Check => (v) => Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;
const text = (max: number): Check => (v) => typeof v === 'string' && v.length <= max;
const orNull = (c: Check): Check => (v) => v === null || c(v);
const oneOf = (...values: string[]): Check => (v) => values.includes(v as string);
const ayahId = int(1, KHATM_AYAHS);
const surah = int(1, 114);
const ayah = int(1, 286);
const time = int(0);
const refs = { ayah_id: ayahId, surah, ayah };

/** Columns that are saved, and the columns that identify a row (used to skip what is already there). */
const TABLES: Record<string, { columns: Record<string, Check>; key: string[]; valid?: (r: Record<string, unknown>) => boolean }> = {
  bookmarks: { columns: { ...refs, collection: text(200), created_at: time, updated_at: time }, key: ['ayah_id', 'collection'] },
  notes: { columns: { ...refs, body: text(100_000), created_at: time, updated_at: time }, key: ['ayah_id'] },
  reading_history: { columns: { ...refs, read_at: time }, key: ['ayah_id', 'read_at'] },
  ayah_reads: { columns: { ayah_id: ayahId, date_key: isDateKey }, key: ['ayah_id', 'date_key'] },
  custom_dhikr: { columns: { id: text(100), title: text(500), arabic: orNull(text(5000)), notes: orNull(text(5000)), target: orNull(int(1)), favorite: int(0, 1), created_at: time }, key: ['id'] },
  dhikr_sessions: { columns: { dhikr_id: text(100), count: int(0), target: orNull(int(1)), date_key: isDateKey, started_at: time, ended_at: time }, key: ['dhikr_id', 'started_at'] },
  prayer_log: { columns: { date_key: isDateKey, prayer: oneOf('fajr', 'dhuhr', 'asr', 'maghrib', 'isha'), status: oneOf('prayed', 'missed'), updated_at: time }, key: ['date_key', 'prayer'] },
  hifz_passages: {
    columns: { surah, from_ayah: ayah, to_ayah: ayah, level: int(0, 7), due_key: isDateKey, last_review_key: orNull(isDateKey), reviews: int(0), created_at: time },
    key: ['surah', 'from_ayah', 'to_ayah'],
    valid: (r) => (r.from_ayah as number) <= (r.to_ayah as number) && (r.to_ayah as number) <= SURAHS[(r.surah as number) - 1].ayahCount,
  },
};

export interface Backup {
  app: 'noor';
  format: number;
  createdAt: string;
  khatm: KhatmPlan | null;
  tables: Record<string, Record<string, SqlParam>[]>;
}

export async function createBackup(db: SqlDb, khatm: KhatmPlan | null, now = new Date()): Promise<Backup> {
  const tables: Backup['tables'] = {};
  for (const [name, t] of Object.entries(TABLES)) {
    tables[name] = await db.getAllAsync<Record<string, SqlParam>>(`SELECT ${Object.keys(t.columns).join(', ')} FROM ${name}`);
  }
  return { app: 'noor', format: BACKUP_FORMAT, createdAt: now.toISOString(), khatm, tables };
}

export function parseBackup(json: string): Backup {
  let b: Backup;
  try {
    b = JSON.parse(json) as Backup;
  } catch {
    throw new BackupError('not-a-backup');
  }
  if (!b || typeof b !== 'object' || b.app !== 'noor' || !b.tables || typeof b.tables !== 'object') throw new BackupError('not-a-backup');
  if (b.format !== BACKUP_FORMAT) throw new BackupError('unsupported-version');
  const tables: Backup['tables'] = {};
  for (const [name, t] of Object.entries(TABLES)) {
    const rows: unknown = b.tables[name] ?? [];
    if (!Array.isArray(rows)) throw new BackupError('damaged');
    tables[name] = rows.map((r: unknown) => {
      if (!r || typeof r !== 'object') throw new BackupError('damaged');
      const row = r as Record<string, SqlParam>;
      for (const [c, ok] of Object.entries(t.columns)) if (!ok(row[c])) throw new BackupError('damaged');
      if (t.valid && !t.valid(row)) throw new BackupError('damaged');
      return Object.fromEntries(Object.keys(t.columns).map((c) => [c, row[c]]));
    });
  }
  const k = b.khatm;
  const khatm = k && isDateKey(k.startKey) && int(1, 3650)(k.days) ? { startKey: k.startKey, days: k.days } : null;
  return { app: 'noor', format: BACKUP_FORMAT, createdAt: String(b.createdAt ?? ''), khatm, tables };
}

/** Adds the backup's rows that are not on this device yet. Existing data is never changed. Returns the number added. */
export async function restoreBackup(db: SqlDb, backup: Backup): Promise<number> {
  let added = 0;
  await db.withTransactionAsync(async () => {
    for (const [name, t] of Object.entries(TABLES)) {
      const cols = Object.keys(t.columns);
      const sql = `INSERT INTO ${name} (${cols.join(', ')}) SELECT ${cols.map(() => '?').join(', ')}
        WHERE NOT EXISTS (SELECT 1 FROM ${name} WHERE ${t.key.map((k) => `${k} = ?`).join(' AND ')})`;
      for (const row of backup.tables[name] ?? []) {
        const r = await db.runAsync(sql, ...cols.map((c) => row[c]), ...t.key.map((k) => row[k]));
        added += r.changes;
      }
    }
  });
  return added;
}
