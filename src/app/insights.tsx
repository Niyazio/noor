import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { AppText, Button, Card, EmptyState, Screen, SectionHeader, Skeleton } from '@/components/ui';
import { JUZ_STARTS } from '@/content/generated/surahs';
import { useInsights } from '@/data/queries';
import { lastDays, streaks } from '@/features/insights/stats';
import { KHATM_AYAHS } from '@/features/khatm/plan';
import { useTodayKey } from '@/hooks/useTodayKey';
import { useTheme } from '@/theme/ThemeProvider';

const CHART_HEIGHT = 110;

export default function InsightsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const todayKey = useTodayKey();
  const { data, isLoading } = useInsights();

  if (isLoading || !data?.distinct) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('insights.title') }} />
        {isLoading ? <Skeleton height={200} radius={18} /> : <EmptyState icon="stats-chart-outline" title={t('insights.title')} body={t('insights.empty')} action={<Button title={t('home.startReading')} onPress={() => router.push('/quran')} />} />}
      </Screen>
    );
  }

  const s = streaks(data.counts.keys(), todayKey);
  const days = lastDays(data.counts, todayKey, 14);
  const max = Math.max(...days.map((d) => d.count), 1);
  const average = Math.round(days.reduce((n, d) => n + d.count, 0) / days.length);
  const day = (key: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(i18n.language, { ...options, timeZone: 'UTC' }).format(new Date(`${key}T12:00:00Z`));
  const percent = Math.floor((data.distinct / KHATM_AYAHS) * 1000) / 10;

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('insights.title') }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Tile label={t('insights.currentStreak')} value={String(s.current)} unit={t('insights.dayUnit', { count: s.current })} />
        <Tile label={t('insights.bestStreak')} value={String(s.best)} unit={t('insights.dayUnit', { count: s.best })} />
        <Tile label={t('insights.ayahsRead')} value={data.distinct.toLocaleString(i18n.language)} />
        <Tile label={t('insights.ofQuran')} value={`${percent}%`} />
      </View>

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText variant="bodyStrong">{t('insights.last14')}</AppText>
          <AppText variant="caption" tone="muted">
            {t('insights.average', { n: average })}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, marginTop: 14 }}>
          {days.map((d) => {
            const today = d.key === todayKey;
            return (
              <View key={d.key} style={{ flex: 1, alignItems: 'center', gap: 4 }} accessible accessibilityLabel={t('insights.ayahsOn', { date: day(d.key, { day: 'numeric', month: 'long' }), count: d.count })}>
                <AppText maxFontSizeMultiplier={1} style={{ fontSize: 9, lineHeight: 12, color: theme.colors.textMuted }}>
                  {d.count || ''}
                </AppText>
                <View style={{ alignSelf: 'stretch', height: d.count ? Math.max(4, (d.count / max) * CHART_HEIGHT) : 2, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: d.count ? theme.colors.primary : theme.colors.border }} />
                <AppText maxFontSizeMultiplier={1} style={{ fontSize: 11, lineHeight: 14, color: today ? theme.colors.text : theme.colors.textMuted, fontFamily: today ? theme.fonts.uiBold : theme.fonts.ui }}>
                  {day(d.key, { day: 'numeric' })}
                </AppText>
              </View>
            );
          })}
        </View>
      </Card>

      <SectionHeader title={t('insights.juzProgress')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {data.juz.map((share, i) => {
          const start = JUZ_STARTS[i];
          const pct = share > 0 ? Math.max(1, Math.floor(share * 100)) : 0;
          return (
            <Pressable
              key={start.juz}
              onPress={() => router.push(`/quran/${start.surah}?ayah=${start.ayah}`)}
              accessibilityRole="button"
              accessibilityLabel={`${t('quran.juzN', { n: start.juz })}: ${pct}%`}
              style={({ pressed }) => ({ width: '18%', flexGrow: 1, borderRadius: theme.radius.md, borderWidth: 1, borderColor: share >= 1 ? theme.colors.primary : theme.colors.border, backgroundColor: share >= 1 ? theme.colors.primarySoft : theme.colors.surface, padding: 8, gap: 6, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <AppText variant="label">{start.juz}</AppText>
                <AppText maxFontSizeMultiplier={1.2} style={{ fontSize: 11, lineHeight: 18, color: theme.colors.textMuted }}>
                  {pct ? `${pct}%` : ''}
                </AppText>
              </View>
              <View style={{ height: 4, borderRadius: 2, backgroundColor: theme.colors.surfaceAlt, overflow: 'hidden' }}>
                <View style={{ height: 4, width: `${share * 100}%`, backgroundColor: theme.colors.primary }} />
              </View>
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

function Tile({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <Card style={{ width: '47%', flexGrow: 1, gap: 2 }}>
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
        <AppText variant="title">{value}</AppText>
        {unit ? (
          <AppText variant="caption" tone="muted">
            {unit}
          </AppText>
        ) : null}
      </View>
    </Card>
  );
}
