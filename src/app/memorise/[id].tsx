import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { AppText, ArabicText, Button, Card, EmptyState, Icon, IconButton, Notice, Screen, Skeleton } from '@/components/ui';
import { SURAHS } from '@/content/generated/surahs';
import { keys, usePassages, useReviewPassage, useSurahAyahs } from '@/data/queries';
import { getUserDb } from '@/db';
import { useAudio, useRecitingKey } from '@/features/audio/player';
import { findReciter } from '@/features/audio/reciters';
import { removePassage, type Passage } from '@/features/hifz/repository';
import { review, type Grade } from '@/features/hifz/schedule';
import { toArabicDigits } from '@/features/quran/repository';
import { useTodayKey } from '@/hooks/useTodayKey';
import { confirmAction } from '@/lib/confirm';
import { daysBetweenKeys } from '@/lib/dateKey';
import { useSettings } from '@/store/settings';
import { useTheme } from '@/theme/ThemeProvider';

export default function PracticeRoute() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const passages = usePassages();
  const passage = passages.data?.find((p) => p.id === Number(id));
  if (passage) return <Practice key={passage.id} passage={passage} />;
  return (
    <Screen>
      <Stack.Screen options={{ title: t('hifz.title') }} />
      {passages.isLoading ? <Skeleton height={240} radius={18} /> : <EmptyState icon="alert-circle-outline" title={t('common.error')} action={<Button title={t('common.back')} onPress={() => router.replace('/memorise')} />} />}
    </Screen>
  );
}

/** Back to the previous screen, or to the list when this one was opened from a link. */
const leave = () => (router.canGoBack() ? router.back() : router.replace('/memorise'));

/** Recite from memory with the text covered, uncover ayah by ayah to check, then grade the recitation. */
function Practice({ passage }: { passage: Passage }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const qc = useQueryClient();
  const todayKey = useTodayKey();
  const surah = SURAHS[passage.surah - 1];
  const ayahs = useSurahAyahs(passage.surah, []);
  const items = (ayahs.data ?? []).filter((a) => a.ayah >= passage.fromAyah && a.ayah <= passage.toAyah);
  const [hidden, setHidden] = useState(false);
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set());
  const grade = useReviewPassage(todayKey);
  const recitingKey = useRecitingKey();
  const { playFrom, stop } = useAudio();
  const listening = useAudio((s) => s.status !== 'idle' && s.queue?.range?.surah === passage.surah && s.queue.range.fromAyah === passage.fromAyah && s.queue.range.toAyah === passage.toAyah);
  const failed = useAudio((s) => s.status === 'error');
  const verseByVerse = findReciter(useSettings((s) => s.audio.reciterId)).kind === 'ayah';

  // The repeat belongs to this screen, so leaving it ends the repeat.
  useEffect(
    () => () => {
      if (useAudio.getState().queue?.range) useAudio.getState().stop();
    },
    [],
  );

  const setHiddenAll = (v: boolean) => {
    setHidden(v);
    setRevealed(new Set());
  };
  const submit = (g: Grade) => grade.mutate({ id: passage.id, grade: g }, { onSuccess: () => leave() });
  const remove = async () => {
    if (!(await confirmAction({ title: t('hifz.remove'), message: t('hifz.removeConfirm'), confirm: t('common.delete'), cancel: t('common.cancel') }))) return;
    await removePassage(getUserDb(), passage.id);
    leave();
    await qc.invalidateQueries({ queryKey: keys.passages });
  };
  const grades: { grade: Grade; label: string; color: string }[] = [
    { grade: 'again', label: t('hifz.again'), color: theme.colors.danger },
    { grade: 'hard', label: t('hifz.hard'), color: theme.colors.gold },
    { grade: 'good', label: t('hifz.good'), color: theme.colors.success },
  ];

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen
        options={{
          title: t('hifz.passage', { surah: surah.nameTranslit, from: passage.fromAyah, to: passage.toAyah }),
          headerRight: () => <IconButton icon="trash-outline" label={t('hifz.remove')} onPress={remove} color={theme.colors.danger} size={20} />,
        }}
      />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button style={{ flex: 1, paddingHorizontal: 10 }} variant={hidden ? 'secondary' : 'primary'} icon={hidden ? 'eye-outline' : 'eye-off-outline'} title={hidden ? t('hifz.show') : t('hifz.hide')} onPress={() => setHiddenAll(!hidden)} />
        <Button
          style={{ flex: 1, paddingHorizontal: 10 }}
          variant="secondary"
          disabled={!verseByVerse}
          icon={listening ? 'stop' : 'repeat'}
          title={listening ? t('hifz.stopListening') : t('hifz.listen')}
          onPress={() => (listening ? stop() : playFrom(passage.surah, passage.fromAyah, { surah: passage.surah, fromAyah: passage.fromAyah, toAyah: passage.toAyah, loopRange: true }))}
        />
      </View>
      {!verseByVerse ? <Notice>{t('hifz.needsVerseReciter')}</Notice> : null}
      {listening && failed ? <Notice tone="warning">{t('audio.errorNetwork')}</Notice> : null}

      {ayahs.isLoading ? <Skeleton height={200} radius={18} /> : null}
      <Card style={{ gap: 4 }}>
        {items.map((a) => {
          const covered = hidden && !revealed.has(a.id);
          const active = recitingKey === `${a.surah}:${a.ayah}`;
          const toggle = () => {
            const next = new Set(revealed);
            if (!next.delete(a.id)) next.add(a.id);
            setRevealed(next);
          };
          return (
            <Pressable
              key={a.id}
              onPress={hidden ? toggle : undefined}
              accessibilityRole={hidden ? 'button' : undefined}
              accessibilityLabel={covered ? t('hifz.tapToReveal', { n: a.ayah }) : undefined}
              style={{ borderRadius: theme.radius.md, padding: 10, backgroundColor: active ? theme.colors.primarySoft : 'transparent' }}
            >
              {covered ? (
                <View style={{ minHeight: 56, borderRadius: theme.radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: theme.colors.gold, backgroundColor: theme.colors.goldSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Icon name="eye-outline" size={16} color={theme.colors.gold} />
                  <AppText variant="label" tone="gold">
                    {t('hifz.tapToReveal', { n: a.ayah })}
                  </AppText>
                </View>
              ) : (
                <ArabicText accessibilityLanguage="ar">
                  {a.text}
                  <ArabicText style={{ color: theme.colors.gold }}>{` ۝${toArabicDigits(a.ayah)}`}</ArabicText>
                </ArabicText>
              )}
            </Pressable>
          );
        })}
      </Card>

      <AppText variant="bodyStrong" align="center">
        {t('hifz.howWas')}
      </AppText>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {grades.map((g) => (
          <Pressable
            key={g.grade}
            onPress={() => submit(g.grade)}
            disabled={grade.isPending}
            accessibilityRole="button"
            style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 64, paddingHorizontal: 4, borderRadius: theme.radius.lg, borderWidth: 1.5, borderColor: g.color, backgroundColor: theme.colors.surface, opacity: pressed || grade.isPending ? 0.6 : 1 })}
          >
            <AppText variant="label" align="center" style={{ color: g.color }}>
              {g.label}
            </AppText>
            <AppText variant="caption" tone="muted">
              {t('hifz.reviewIn', { count: daysBetweenKeys(todayKey, review(passage.level, g.grade, todayKey).dueKey) })}
            </AppText>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
