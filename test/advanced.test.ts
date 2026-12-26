import path from 'node:path';

import { SURAHS } from '@/content/generated/surahs';
import { migrateUserDb, USER_MIGRATIONS } from '@/db/userMigrations';
import { BackupError, createBackup, parseBackup, restoreBackup } from '@/features/backup/backup';
import { nextStep, startAt } from '@/features/audio/queue';
import { addPassages, listPassages, recordReview, removePassage } from '@/features/hifz/repository';
import { MAX_LEVEL, review, splitPassage } from '@/features/hifz/schedule';
import { readingInsights } from '@/features/insights/repository';
import { lastDays, streaks } from '@/features/insights/stats';
import { firstUnread, portionFor } from '@/features/khatm/plan';
import { khatmStatus } from '@/features/khatm/repository';
import { calculateRange } from '@/features/prayer/engine';
import { nextFastingMoment } from '@/features/prayer/ramadan';
import { DEFAULT_PRAYER_SETTINGS } from '@/features/prayer/types';
import { addBookmark, markAyahsRead, saveNote, setPrayerStatus } from '@/features/userdata/repository';
import { addDaysToKey, daysBetweenKeys, isDateKey } from '@/lib/dateKey';
import { openNodeDb } from './nodeSqlite';

const content = openNodeDb(path.join(__dirname, '../assets/content/content.db'), true);
const freshDb = async () => {
  const db = openNodeDb();
  await migrateUserDb(db);
  return db;
};
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
afterAll(() => content.close());

describe('date keys', () => {
  it('crosses months, years and leap days', () => {
    expect(addDaysToKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToKey('2028-02-28', 1)).toBe('2028-02-29');
    expect(daysBetweenKeys('2026-12-27', '2027-01-03')).toBe(7);
    expect(isDateKey('2027-02-30')).toBe(false);
    expect(isDateKey('2027-02-28')).toBe(true);
  });
});

describe('memorisation', () => {
  it('spaces reviews further apart, and restarts when forgotten', () => {
    let level = 0;
    const gaps: number[] = [];
    for (let i = 0; i < 9; i++) {
      const p = review(level, 'good', '2027-01-01');
      gaps.push(daysBetweenKeys('2027-01-01', p.dueKey));
      level = p.level;
    }
    expect(gaps).toEqual([1, 3, 7, 14, 30, 60, 90, 90, 90]);
    expect(level).toBe(MAX_LEVEL);
    expect(review(5, 'again', '2027-01-01')).toEqual({ level: 0, dueKey: '2027-01-02' });
    expect(review(4, 'hard', '2027-01-01')).toEqual({ level: 4, dueKey: '2027-01-08' });
    expect(review(0, 'hard', '2027-01-01').dueKey).toBe('2027-01-02');
  });
  it('splits without gaps or overlaps', () => {
    expect(splitPassage(1, 7, 3)).toEqual([{ from: 1, to: 3 }, { from: 4, to: 6 }, { from: 7, to: 7 }]);
    expect(splitPassage(255, 255, 5)).toEqual([{ from: 255, to: 255 }]);
  });
  it('stores passages once, records reviews and rejects invalid ranges', async () => {
    const db = await freshDb();
    expect(await addPassages(db, 112, [{ from: 1, to: 4 }], '2027-01-01')).toBe(1);
    const [p] = await listPassages(db);
    expect(await recordReview(db, p.id, 'good', '2027-01-01')).toMatchObject({ level: 1, dueKey: '2027-01-02', reviews: 1 });
    expect(await addPassages(db, 112, [{ from: 1, to: 4 }], '2027-01-05')).toBe(0);
    expect((await listPassages(db))[0].level).toBe(1);
    await expect(addPassages(db, 112, [{ from: 1, to: 5 }], '2027-01-01')).rejects.toThrow(RangeError);
    await removePassage(db, p.id);
    expect(await listPassages(db)).toEqual([]);
  });
  it('loops exactly the chosen ayahs', () => {
    const r = { surah: 2, fromAyah: 255, toAyah: 257, loopRange: true };
    let s = startAt({ kind: 'ayah', repeatAyah: 1, continuous: true, range: r }, 2, 255);
    const seen = [s.ayah];
    for (let i = 0; i < 5; i++) {
      const step = nextStep(s);
      if (step.type !== 'play') throw new Error('stopped');
      s = step.state;
      seen.push(s.ayah);
    }
    expect(seen).toEqual([255, 256, 257, 255, 256, 257]);
  });
});

describe('khatm plan', () => {
  const plan = { startKey: '2027-01-01', days: 30 };
  it('spreads the remaining pages over the remaining days', () => {
    expect(portionFor(plan, '2027-01-01', 1)).toEqual({ fromPage: 1, toPage: 21, daysLeft: 30, overdue: false });
    // Two missed days make the portion larger rather than moving the date.
    expect(portionFor(plan, '2027-01-03', 1).toPage).toBe(22);
    expect(portionFor(plan, '2027-01-30', 600)).toEqual({ fromPage: 600, toPage: 604, daysLeft: 1, overdue: false });
    expect(portionFor(plan, '2027-02-05', 600)).toMatchObject({ toPage: 604, overdue: true });
  });
  it('always reaches the last page on the last day', () => {
    for (const days of [1, 7, 30, 97, 365]) {
      let page = 1;
      for (let d = 0; d < days && page <= 604; d++) page = portionFor({ startKey: '2027-01-01', days }, addDaysToKey('2027-01-01', d), page).toPage + 1;
      expect(page).toBe(605);
    }
  });
  it('finds the first unread ayah', () => {
    expect(firstUnread([1, 2, 4])).toBe(3);
    expect(firstUnread(range(1, 6236))).toBeNull();
  });
  it('keeps today’s portion fixed while reading, and ignores reading before the plan', async () => {
    const db = await freshDb();
    await markAyahsRead(db, range(1, 7), '2026-12-31');
    let s = await khatmStatus(db, content, plan, '2027-01-01');
    expect(s).toMatchObject({ read: 0, next: { surah: 1, ayah: 1, page: 1 }, doneToday: false });
    const upTo21 = await content.getFirstAsync<{ id: number }>('SELECT MAX(id) AS id FROM ayahs WHERE page = 21');
    await markAyahsRead(db, range(1, 7), '2027-01-01');
    s = await khatmStatus(db, content, plan, '2027-01-01');
    expect(s).toMatchObject({ next: { surah: 2, ayah: 1 }, portion: { fromPage: 1, toPage: 21 }, doneToday: false });
    for (let i = 8; i <= upTo21!.id; i += 100) await markAyahsRead(db, range(i, Math.min(i + 99, upTo21!.id)), '2027-01-01');
    s = await khatmStatus(db, content, plan, '2027-01-01');
    expect(s).toMatchObject({ next: { page: 22 }, doneToday: true });
    expect((await khatmStatus(db, content, plan, '2027-01-02')).portion).toMatchObject({ fromPage: 22, daysLeft: 29 });
  });
});

describe('insights', () => {
  it('counts streaks, allowing today to be unread so far', () => {
    const days = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-06', '2027-01-07'];
    expect(streaks(days, '2027-01-07')).toEqual({ current: 2, best: 3 });
    expect(streaks(days, '2027-01-08')).toEqual({ current: 2, best: 3 });
    expect(streaks(days, '2027-01-09')).toEqual({ current: 0, best: 3 });
    expect(streaks([], '2027-01-09')).toEqual({ current: 0, best: 0 });
  });
  it('fills missing days and measures each juz', async () => {
    const db = await freshDb();
    await markAyahsRead(db, range(1, 148), '2027-01-02');
    await markAyahsRead(db, range(1, 10), '2027-01-03');
    const r = await readingInsights(db, content);
    expect(r.distinct).toBe(148);
    expect(r.juz).toHaveLength(30);
    expect(r.juz[0]).toBe(1);
    expect(r.juz[1]).toBe(0);
    expect(lastDays(r.counts, '2027-01-03', 3)).toEqual([{ key: '2027-01-01', count: 0 }, { key: '2027-01-02', count: 148 }, { key: '2027-01-03', count: 10 }]);
  });
});

describe('Ramadan', () => {
  it('uses the calculated Fajr and Maghrib, and tomorrow’s Fajr after iftar', () => {
    const loc = { latitude: 12.9141, longitude: 74.856, timezone: 'Asia/Kolkata' };
    const [today, tomorrow] = calculateRange(loc, DEFAULT_PRAYER_SETTINGS, new Date('2027-02-15T06:00:00Z'), 2);
    const at = (d: Date, ms: number) => nextFastingMoment(today, tomorrow, new Date(d.getTime() + ms));
    expect(at(today.times.fajr, -1000)).toEqual({ kind: 'suhoor', time: today.times.fajr });
    expect(at(today.times.fajr, 1000)).toEqual({ kind: 'iftar', time: today.times.maghrib });
    expect(at(today.times.maghrib, 1000)).toEqual({ kind: 'suhoor', time: tomorrow.times.fajr });
  });
});

describe('backup', () => {
  const filled = async () => {
    const db = await freshDb();
    await addBookmark(db, { ayahId: 262, surah: 2, ayah: 255 }, undefined, 1000);
    await saveNote(db, { ayahId: 262, surah: 2, ayah: 255 }, 'My note', 1000);
    await markAyahsRead(db, [1, 2, 3], '2027-01-01');
    await setPrayerStatus(db, '2027-01-01', 'fajr', 'prayed', 1000);
    await addPassages(db, 112, [{ from: 1, to: 4 }], '2027-01-01', 1000);
    return db;
  };
  it('restores onto a new device, and restoring twice adds nothing', async () => {
    const plan = { startKey: '2027-01-01', days: 30 };
    const source = await filled();
    const parsed = parseBackup(JSON.stringify(await createBackup(source, plan)));
    expect(parsed.khatm).toEqual(plan);
    const target = await freshDb();
    expect(await restoreBackup(target, parsed)).toBe(7);
    expect(await restoreBackup(target, parsed)).toBe(0);
    expect((await createBackup(target, plan)).tables).toEqual((await createBackup(source, plan)).tables);
  });
  it('keeps what is already on the device', async () => {
    const parsed = parseBackup(JSON.stringify(await createBackup(await filled(), null)));
    const target = await freshDb();
    await saveNote(target, { ayahId: 262, surah: 2, ayah: 255 }, 'Newer note', 9000);
    await restoreBackup(target, parsed);
    expect(await target.getFirstAsync('SELECT body FROM notes')).toMatchObject({ body: 'Newer note' });
  });
  it('refuses other, newer and damaged files', async () => {
    const good = await createBackup(await filled(), null);
    const reason = (v: unknown) => {
      try {
        parseBackup(typeof v === 'string' ? v : JSON.stringify(v));
      } catch (e) {
        return e instanceof BackupError ? e.message : 'other';
      }
      return 'accepted';
    };
    expect(reason('hello')).toBe('not-a-backup');
    expect(reason('null')).toBe('not-a-backup');
    expect(reason({ ...good, app: 'x' })).toBe('not-a-backup');
    expect(reason({ ...good, format: 99 })).toBe('unsupported-version');
    expect(reason({ ...good, tables: { ...good.tables, bookmarks: [{ ayah_id: 99999 }] } })).toBe('damaged');
    expect(reason({ ...good, tables: { ...good.tables, hifz_passages: [{ surah: 112, from_ayah: 1, to_ayah: 9, level: 0, due_key: '2027-01-01', last_review_key: null, reviews: 0, created_at: 1 }] } })).toBe('damaged');
    expect(reason(good)).toBe('accepted');
  });
  it('covers every table with personal data except search history', () => {
    const names = USER_MIGRATIONS.flatMap((m) => [...m.matchAll(/CREATE TABLE (\w+)/g)].map((x) => x[1])).filter((n) => n !== 'search_history');
    return freshDb().then(async (db) => expect(Object.keys((await createBackup(db, null)).tables).sort()).toEqual(names.sort()));
  });
  it('knows every surah length used for validation', () => expect(Math.max(...SURAHS.map((s) => s.ayahCount))).toBe(286));
});
