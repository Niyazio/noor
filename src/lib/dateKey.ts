/** Arithmetic on "YYYY-MM-DD" keys. Pure calendar maths: no time zones involved. */
const DAY = 86_400_000;
const toUtc = (key: string) => Date.parse(`${key}T00:00:00Z`);

export function isDateKey(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const ms = toUtc(v);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === v;
}

export function addDaysToKey(key: string, days: number): string {
  return new Date(toUtc(key) + days * DAY).toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (negative when b is earlier). */
export function daysBetweenKeys(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY);
}
