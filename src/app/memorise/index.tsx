import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText, Button, Card, Divider, EmptyState, ListRow, Notice, Screen, SectionHeader, Skeleton } from '@/components/ui';
import { SURAHS } from '@/content/generated/surahs';
import { usePassages } from '@/data/queries';
import type { Passage } from '@/features/hifz/repository';
import { MAX_LEVEL } from '@/features/hifz/schedule';
import { useTodayKey } from '@/hooks/useTodayKey';
import { daysBetweenKeys } from '@/lib/dateKey';
import { useTheme } from '@/theme/ThemeProvider';

/** Levels from which a passage counts as strong (reviews two weeks or more apart). */
const STRONG_LEVEL = 4;

export default function MemoriseScreen() {
  const { t } = useTranslation();
  const todayKey = useTodayKey();
  const { data, isLoading } = usePassages();
  const all = data ?? [];
  const due = all.filter((p) => p.dueKey <= todayKey);
  const later = all.filter((p) => p.dueKey > todayKey);
  const add = <Button title={t('hifz.add')} icon="add" onPress={() => router.push('/memorise/add')} />;

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('hifz.title') }} />
      {isLoading ? <Skeleton height={160} radius={18} /> : null}
      {!isLoading && !all.length ? <EmptyState icon="school-outline" title={t('hifz.emptyTitle')} body={t('hifz.emptyBody')} action={add} /> : null}
      {all.length ? (
        <>
          <Card>
            <View style={{ flexDirection: 'row' }}>
              <Figure value={due.length} label={t('hifz.due')} />
              <Figure value={all.length} label={t('hifz.passages')} />
              <Figure value={all.filter((p) => p.level >= STRONG_LEVEL).length} label={t('hifz.strong')} />
            </View>
          </Card>
          {add}
          {due.length ? <List title={t('hifz.due')} items={due} todayKey={todayKey} /> : <Notice icon="checkmark-circle-outline">{`${t('hifz.allDone')}. ${t('hifz.allDoneHint')}`}</Notice>}
          {later.length ? <List title={t('hifz.later')} items={later} todayKey={todayKey} /> : null}
        </>
      ) : null}
    </Screen>
  );
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <AppText variant="title">{value}</AppText>
      <AppText variant="caption" tone="muted" align="center">
        {label}
      </AppText>
    </View>
  );
}

function List({ title, items, todayKey }: { title: string; items: Passage[]; todayKey: string }) {
  const { t } = useTranslation();
  return (
    <>
      <SectionHeader title={title} />
      <Card style={{ paddingVertical: 4 }}>
        {items.map((p, i) => {
          const days = daysBetweenKeys(todayKey, p.dueKey);
          return (
            <View key={p.id}>
              {i ? <Divider /> : null}
              <ListRow
                title={t('hifz.passage', { surah: SURAHS[p.surah - 1].nameTranslit, from: `${p.surah}:${p.fromAyah}`, to: p.toAyah })}
                subtitle={days <= 0 ? t('hifz.dueToday') : t('hifz.dueIn', { count: days })}
                right={<Strength level={p.level} />}
                onPress={() => router.push(`/memorise/${p.id}`)}
              />
            </View>
          );
        })}
      </Card>
    </>
  );
}

function Strength({ level }: { level: number }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 3 }} accessibilityLabel={`${level}/${MAX_LEVEL}`}>
      {Array.from({ length: MAX_LEVEL }, (_, i) => (
        <View key={i} style={{ width: 5, height: 16, borderRadius: 3, backgroundColor: i < level ? theme.colors.primary : theme.colors.border }} />
      ))}
    </View>
  );
}
