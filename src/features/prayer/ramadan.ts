import type { DayPrayerTimes } from './types';

export interface FastingMoment {
  /** `suhoor`: eating ends at Fajr. `iftar`: the fast opens at Maghrib. */
  kind: 'suhoor' | 'iftar';
  time: Date;
}

/** The next fasting moment, from the calculated Fajr and Maghrib times. */
export function nextFastingMoment(today: DayPrayerTimes, tomorrow: DayPrayerTimes, now: Date): FastingMoment {
  if (now < today.times.fajr) return { kind: 'suhoor', time: today.times.fajr };
  if (now < today.times.maghrib) return { kind: 'iftar', time: today.times.maghrib };
  return { kind: 'suhoor', time: tomorrow.times.fajr };
}
