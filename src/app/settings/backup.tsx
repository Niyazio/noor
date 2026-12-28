import { useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Notice, Screen } from '@/components/ui';
import { getUserDb } from '@/db';
import { BackupError, createBackup, parseBackup, restoreBackup } from '@/features/backup/backup';
import { pickTextFile, saveTextFile } from '@/features/backup/files';
import { useTodayKey } from '@/hooks/useTodayKey';
import { useSettings } from '@/store/settings';

export default function BackupScreen() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const todayKey = useTodayKey();
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async (kind: 'export' | 'import', task: () => Promise<string | null>) => {
    setBusy(kind);
    setMessage(null);
    try {
      const text = await task();
      if (text) setMessage({ ok: true, text });
    } catch (e) {
      const reason = e instanceof BackupError ? e.message : '';
      setMessage({ ok: false, text: t(reason === 'damaged' ? 'backup.damaged' : reason === 'unsupported-version' ? 'backup.version' : reason === 'not-a-backup' ? 'backup.invalid' : 'backup.failed') });
    } finally {
      setBusy(null);
    }
  };

  const save = () =>
    run('export', async () => {
      const backup = await createBackup(getUserDb(), useSettings.getState().khatm);
      await saveTextFile(`noor-backup-${todayKey}.json`, JSON.stringify(backup));
      return t('backup.saved');
    });
  const restore = () =>
    run('import', async () => {
      const json = await pickTextFile();
      if (json === null) return null;
      const backup = parseBackup(json);
      const added = await restoreBackup(getUserDb(), backup);
      const settings = useSettings.getState();
      if (backup.khatm && !settings.khatm) settings.set('khatm', backup.khatm);
      await qc.invalidateQueries();
      return added ? t('backup.restored', { count: added }) : t('backup.nothingNew');
    });

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: t('backup.title') }} />
      <AppText tone="muted">{t('backup.body')}</AppText>
      <Button title={t('backup.export')} icon="download-outline" onPress={save} loading={busy === 'export'} disabled={!!busy} />
      <Card style={{ gap: 12 }}>
        <AppText variant="caption" tone="muted">
          {t('backup.importHint')}
        </AppText>
        <Button variant="secondary" title={t('backup.import')} icon="folder-open-outline" onPress={restore} loading={busy === 'import'} disabled={!!busy} />
      </Card>
      {message ? <Notice tone={message.ok ? 'info' : 'warning'}>{message.text}</Notice> : null}
    </Screen>
  );
}
