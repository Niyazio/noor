import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText, Button, Card, Chip, HeroCard, ListRow, Notice, ProgressRing, Screen, Skeleton, Stepper } from '@/components/ui';
import { SURAHS } from '@/content/generated/surahs';
import { useKhatmPlan } from '@/data/queries';
import { KHATM_PAGES } from '@/features/khatm/plan';
import type { KhatmStatus } from '@/features/khatm/repository';
import { useTodayKey } from '@/hooks/useTodayKey';
import { confirmAction } from '@/lib/confirm';
import { addDaysToKey } from '@/lib/dateKey';
import { formatGregorian } from '@/lib/time';
import { useSettings } from '@/store/settings';

const PRESETS = [7, 15, 30, 60, 90];
const formatKey = (key: string, lang: string) => formatGregorian(new Date(`${key}T12:00:00Z`), 'UTC', lang);

export default function KhatmScreen() {
  const { t } = useTranslation();
  const todayKey = useTodayKey();
  const plan = useSettings((s) => s.khatm);
  const status = useKhatmPlan(todayKey);
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('khatm.title') }} />
      {!plan ? <Setup todayKey={todayKey} /> : status.data ? <Active status={status.data} /> : <Skeleton height={220} radius={26} />}
    </Screen>
  );
}

function Setup({ todayKey }: { todayKey: string }) {
  const { t, i18n } = useTranslation();
  const set = useSettings((s) => s.set);
  const [days, setDays] = useState(30);
  return (
    <>
      <AppText tone="muted">{t('khatm.intro')}</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {PRESETS.map((d) => (
          <Chip key={d} label={t('khatm.days', { count: d })} selected={days === d} onPress={() => setDays(d)} />
        ))}
      </View>
      <Card style={{ paddingVertical: 4 }}>
        <ListRow title={t('khatm.custom')} right={<Stepper value={days} min={1} max={365} onChange={setDays} />} />
      </Card>
      <Notice icon="calendar-outline">{t('khatm.perDay', { pages: Math.ceil(KHATM_PAGES / days), date: formatKey(addDaysToKey(todayKey, days - 1), i18n.language) })}</Notice>
      <Button title={t('khatm.start')} icon="flag-outline" onPress={() => set('khatm', { startKey: todayKey, days })} />
    </>
  );
}

function Active({ status }: { status: KhatmStatus }) {
  const { t, i18n } = useTranslation();
  const set = useSettings((s) => s.set);
  const { next, portion, plan } = status;
  const end = async () => {
    if (await confirmAction({ title: t('khatm.stop'), message: t('khatm.stopConfirm'), confirm: t('khatm.stop'), cancel: t('common.cancel') })) set('khatm', null);
  };
  return (
    <>
      <HeroCard>
        <View style={{ alignItems: 'center', gap: 14 }}>
          <ProgressRing size={150} stroke={12} progress={status.percent / 100} color="#E3C274" track="rgba(255,255,255,0.18)">
            <AppText variant="display" tone="onHero">
              {status.percent}%
            </AppText>
          </ProgressRing>
          {next && portion ? (
            <>
              <AppText variant="overline" tone="onHeroMuted">
                {t('khatm.today')}
              </AppText>
              <AppText variant="title" tone="onHero" align="center">
                {status.doneToday ? t('khatm.doneToday') : portion.fromPage === portion.toPage ? t('khatm.onePage', { from: portion.fromPage }) : t('khatm.pages', { from: portion.fromPage, to: portion.toPage })}
              </AppText>
              <AppText tone="onHeroMuted" align="center">
                {t('khatm.daysLeft', { count: portion.daysLeft })} · {formatKey(addDaysToKey(plan.startKey, plan.days - 1), i18n.language)}
              </AppText>
            </>
          ) : (
            <AppText variant="title" tone="onHero" align="center">
              {t('khatm.completed')}
            </AppText>
          )}
        </View>
      </HeroCard>
      {next ? (
        <Button
          title={t('khatm.continueAt', { ref: `${SURAHS[next.surah - 1].nameTranslit} ${next.surah}:${next.ayah}` })}
          icon="book-outline"
          onPress={() => router.push(`/quran/${next.surah}?ayah=${next.ayah}`)}
        />
      ) : (
        <Button title={t('khatm.newPlan')} icon="refresh" onPress={() => set('khatm', null)} />
      )}
      {next && portion?.overdue ? <Notice tone="warning">{t('khatm.overdue')}</Notice> : null}
      {next ? <Notice>{t('khatm.counting')}</Notice> : null}
      {next ? <Button variant="ghost" title={t('khatm.stop')} onPress={end} /> : null}
    </>
  );
}
