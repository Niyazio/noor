import { deviceTimeZone, localDateKey, zonedLocalDate } from '@/lib/time';
import { useSettings } from '@/store/settings';
import { useNow } from './useNow';

/** Today's date key in the saved location's time zone (the same day the prayer times use). */
export function useTodayKey(): string {
  const tz = useSettings((s) => s.location?.timezone) ?? deviceTimeZone();
  return localDateKey(zonedLocalDate(useNow(60_000), tz));
}
