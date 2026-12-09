/** Quick Play vs Bots (§9.10.3): from app open to a game in ≤ 3 taps. */

import type React from 'react';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { switchClassic, crazy8Classic, type Variant } from '@onecard/engine';
import type { BotLevel } from '@onecard/protocol';
import { colors } from '../../src/theme/colors';
import { spacing } from '../../src/theme/spacing';
import { fontFamilies, typeScale } from '../../src/theme/typography';
import { startSession } from '../../src/game/session';
import { loadProfile } from '../../src/services/storage';
import Button from '../../src/ui/components/Button';
import LoungeBackdrop from '../../src/ui/components/LoungeBackdrop';
import Panel from '../../src/ui/components/Panel';
import { SegmentedControl, Stepper } from '../../src/ui/components/Controls';

export default function PlayBotsScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ variant?: string }>();
  const initialVariant: Variant = params.variant === 'crazy8' ? 'crazy8' : 'switch';
  const [variant, setVariant] = useState<Variant>(initialVariant);
  const [botCount, setBotCount] = useState(2);
  const [level, setLevel] = useState<BotLevel>('normal');
  const [starting, setStarting] = useState(false);

  const start = async (): Promise<void> => {
    setStarting(true);
    const profile = loadProfile();
    try {
      await startSession(
        {
          kind: 'bots',
          playerCount: botCount + 1,
          botLevel: level,
          variant,
          rules: variant === 'switch' ? switchClassic(botCount + 1) : crazy8Classic(botCount + 1),
        },
        { name: profile?.name ?? 'You', avatarId: profile?.avatarId ?? 'av1' },
      );
      router.push('/play/table');
    } finally {
      setStarting(false);
    }
  };

  return (
    <LoungeBackdrop>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>{t('home.playBots')}</Text>
          <Panel style={styles.panel} gradient>
            <SegmentedControl
              label={t('common.play')}
              value={variant}
              options={[
                { value: 'switch', label: t('games.switch') },
                { value: 'crazy8', label: t('games.crazy8') },
              ]}
              onChange={setVariant}
            />
            <Stepper label="Bots" value={botCount} min={1} max={5} onChange={setBotCount} hint="1–5 bots" />
            <SegmentedControl
              label="Bot level"
              value={level}
              options={[
                { value: 'easy', label: 'Easy' },
                { value: 'normal', label: 'Normal' },
                { value: 'hard', label: 'Hard' },
              ]}
              onChange={setLevel}
            />
          </Panel>
          <Button label={t('common.play')} onPress={() => void start()} loading={starting} full />
        </ScrollView>
      </SafeAreaView>
    </LoungeBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.xxl, gap: spacing.lg },
  title: { ...typeScale.title, color: colors.textPrimary, fontFamily: fontFamilies.display, textAlign: 'center', marginTop: spacing.xl },
  panel: { padding: spacing.lg },
});
