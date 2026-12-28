import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { AppText, Button, Card, Chip, Divider, ListRow, Screen, Stepper } from '@/components/ui';
import { SURAHS } from '@/content/generated/surahs';
import { keys } from '@/data/queries';
import { getUserDb } from '@/db';
import { addPassages } from '@/features/hifz/repository';
import { splitPassage } from '@/features/hifz/schedule';
import { searchSurahs } from '@/features/quran/repository';
import { useTodayKey } from '@/hooks/useTodayKey';
import { useTheme } from '@/theme/ThemeProvider';

const SIZES = [3, 5, 10];

export default function AddPassageScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const qc = useQueryClient();
  const todayKey = useTodayKey();
  const params = useLocalSearchParams<{ surah?: string; ayah?: string }>();
  const initial = SURAHS[Number(params.surah) - 1];
  const initialAyah = initial ? Math.min(Math.max(1, Math.floor(Number(params.ayah)) || 1), initial.ayahCount) : 1;
  const [surah, setSurah] = useState<number | null>(initial?.id ?? null);
  const [from, setFrom] = useState(initialAyah);
  const [to, setTo] = useState(initialAyah);
  const [size, setSize] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!surah) {
    const list = query.trim() ? searchSurahs(query) : SURAHS;
    return (
      <Screen edges={['bottom']}>
        <Stack.Screen options={{ title: t('hifz.add') }} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('hifz.chooseSurah')}
          placeholderTextColor={theme.colors.textMuted}
          accessibilityLabel={t('hifz.chooseSurah')}
          style={{ minHeight: 48, borderRadius: theme.radius.pill, paddingHorizontal: 18, backgroundColor: theme.colors.surface, borderWidth: 0.5, borderColor: theme.colors.border, color: theme.colors.text, fontFamily: theme.fonts.ui, fontSize: 16 }}
        />
        <Card style={{ paddingVertical: 4 }}>
          {list.map((s, i) => (
            <View key={s.id}>
              {i ? <Divider /> : null}
              <ListRow
                title={`${s.id}. ${s.nameTranslit}`}
                subtitle={`${s.nameEn} · ${t('quran.ayahs', { count: s.ayahCount })}`}
                onPress={() => {
                  setSurah(s.id);
                  setFrom(1);
                  setTo(Math.min(5, s.ayahCount));
                }}
              />
            </View>
          ))}
        </Card>
      </Screen>
    );
  }

  const info = SURAHS[surah - 1];
  const parts = splitPassage(from, to, size ?? to - from + 1);
  const save = async () => {
    try {
      await addPassages(getUserDb(), surah, parts, todayKey);
      await qc.invalidateQueries({ queryKey: keys.passages });
      router.replace('/memorise');
    } catch {
      setError(t('common.error'));
    }
  };

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('hifz.add') }} />
      <Card style={{ paddingVertical: 4 }}>
        <ListRow title={`${info.id}. ${info.nameTranslit}`} subtitle={t('quran.ayahs', { count: info.ayahCount })} value={t('common.change')} onPress={() => setSurah(null)} />
        <Divider />
        <ListRow title={t('hifz.from')} right={<Stepper value={from} min={1} max={info.ayahCount} onChange={(v) => { setFrom(v); if (v > to) setTo(v); }} />} />
        <Divider />
        <ListRow title={t('hifz.to')} right={<Stepper value={to} min={1} max={info.ayahCount} onChange={(v) => { setTo(v); if (v < from) setFrom(v); }} />} />
      </Card>
      <View style={{ flexDirection: 'row' }}>
        <Chip label={t('hifz.wholeSurah')} selected={from === 1 && to === info.ayahCount} onPress={() => { setFrom(1); setTo(info.ayahCount); }} />
      </View>
      <View style={{ gap: 8 }}>
        <AppText variant="label" tone="muted">
          {t('hifz.split')}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {SIZES.map((n) => (
            <Chip key={n} label={t('quran.ayahs', { count: n })} selected={size === n} onPress={() => setSize(n)} />
          ))}
          <Chip label={t('hifz.noSplit')} selected={size === null} onPress={() => setSize(null)} />
        </View>
      </View>
      {error ? <AppText tone="danger">{error}</AppText> : null}
      <Button title={t('hifz.willAdd', { count: parts.length })} icon="add" onPress={save} />
    </Screen>
  );
}
