/** Play Online (§9.10.4): create a table or join with a code (shake on invalid). */

import type React from 'react';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { colors } from '../../src/theme/colors';
import { spacing } from '../../src/theme/spacing';
import { fontFamilies, typeScale } from '../../src/theme/typography';
import { useGameStore } from '../../src/game/gameStore';
import { OnlineTransport } from '../../src/transport/OnlineTransport';
import Banner from '../../src/ui/components/Banner';
import CodeInput from '../../src/ui/components/CodeInput';
import Button from '../../src/ui/components/Button';
import LoungeBackdrop from '../../src/ui/components/LoungeBackdrop';
import Panel from '../../src/ui/components/Panel';
import { loadProfile } from '../../src/services/storage';

/** Server base URL; production apps read this from expo-constants (§5). */
const SERVER_URL = process.env['EXPO_PUBLIC_SERVER_URL'] ?? '';

export default function PlayOnlineScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const store = useGameStore;

  const join = async (): Promise<void> => {
    if (code.length !== 4) return;
    setStatus(null);
    setJoining(true);
    const transport = new OnlineTransport({ reconnection: false });
    store.getState().detach();
    store.getState().attach(transport);
    try {
      await transport.connect({
        url: SERVER_URL,
        profile: { name: loadProfile()?.name ?? 'You', avatarId: loadProfile()?.avatarId ?? 'av1' },
      });
      store.getState().send({ t: 'joinRoom', code });
      router.push('/play/table');
    } catch (err) {
      setStatus((err as Error).message);
    } finally {
      setJoining(false);
    }
  };

  return (
    <LoungeBackdrop>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>{t('home.playOnline')}</Text>
          <Panel style={styles.panel} gradient accent="gold">
            <Text style={styles.panelTitle}>{t('online.createTable')}</Text>
            <Button label={t('online.createTable')} onPress={() => router.push('/play/create')} full />
          </Panel>
          <Panel style={styles.panel} gradient>
            <Text style={styles.panelTitle}>{t('online.joinWithCode')}</Text>
            <CodeInput
              value={code}
              onChange={(next) => {
                setCode(next);
                if (status) setStatus(null);
              }}
              error={Boolean(status)}
            />
            <Button
              label={t('common.play')}
              onPress={() => void join()}
              loading={joining}
              disabled={code.length !== 4}
              full
            />
            {status ? <Banner message={status} variant="ruby" icon="!" /> : null}
          </Panel>
        </ScrollView>
      </SafeAreaView>
    </LoungeBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.xxl, gap: spacing.lg },
  title: { ...typeScale.title, color: colors.textPrimary, fontFamily: fontFamilies.display, textAlign: 'center', marginTop: spacing.xl },
  panel: { padding: spacing.xl, gap: spacing.md },
  panelTitle: { ...typeScale.heading, color: colors.textSecondary, textAlign: 'center' },
});
