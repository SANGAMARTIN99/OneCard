/** Create Table (§9.10.6): Crazy Eights + Switch presets, custom rules, live summary. */

import type React from 'react';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  crazy8Classic,
  switchClassic,
  switchHardcore,
  switchSimple,
  type RuleConfig,
  type Variant,
} from '@onecard/engine';
import { colors } from '../../src/theme/colors';
import { radii, spacing } from '../../src/theme/spacing';
import { fontFamilies, typeScale } from '../../src/theme/typography';
import { useGameStore } from '../../src/game/gameStore';
import { OnlineTransport } from '../../src/transport/OnlineTransport';
import { loadProfile } from '../../src/services/storage';
import Button from '../../src/ui/components/Button';
import LoungeBackdrop from '../../src/ui/components/LoungeBackdrop';
import Panel from '../../src/ui/components/Panel';
import { SegmentedControl, Stepper, Toggle } from '../../src/ui/components/Controls';

const SERVER_URL = process.env['EXPO_PUBLIC_SERVER_URL'] ?? '';

const PRESETS: { id: string; label: string; variant: Variant; build: (players: number) => RuleConfig; blurb: string }[] = [
  { id: 'switch.classic', label: 'Switch · Classic', variant: 'switch', build: switchClassic, blurb: '2, 3, A, J, K, Q & 8' },
  { id: 'switch.simple', label: 'Switch · Simple', variant: 'switch', build: switchSimple, blurb: '2, A, J, K only' },
  { id: 'switch.hardcore', label: 'Switch · Hardcore', variant: 'switch', build: switchHardcore, blurb: 'Stacking + A♠ draws 5' },
  { id: 'crazy8.classic', label: 'Crazy Eights', variant: 'crazy8', build: crazy8Classic, blurb: 'Wild 8s, classic pace' },
];

export default function CreateTableScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const router = useRouter();
  const [presetIndex, setPresetIndex] = useState(0);
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [stacking, setStacking] = useState(true);
  const [callLast, setCallLast] = useState(true);
  const [finishPlain, setFinishPlain] = useState(true);
  const [drawMode, setDrawMode] = useState<RuleConfig['drawMode']>('drawOneThenPlayOrPass');
  const [turnTimer, setTurnTimer] = useState(30);
  const [isPrivate, setIsPrivate] = useState(false);
  const [creating, setCreating] = useState(false);

  const preset = PRESETS[presetIndex]!;
  const rules = preset.build(maxPlayers);
  if (preset.variant === 'switch') {
    rules.switch.stackPenalties = stacking ? 'twoAndThree' : 'off';
    rules.cannotFinishOnPowerCard = finishPlain;
  }
  rules.callLastRequired = callLast;
  rules.drawMode = drawMode;
  rules.turnTimerSeconds = turnTimer > 0 ? turnTimer : null;

  const create = async (): Promise<void> => {
    setCreating(true);
    const profile = loadProfile();
    const store = useGameStore;
    store.getState().detach();
    const transport = new OnlineTransport();
    store.getState().attach(transport);
    try {
      await transport.connect({
        url: SERVER_URL,
        profile: { name: profile?.name ?? 'You', avatarId: profile?.avatarId ?? 'av1' },
      });
      store.getState().send({ t: 'createRoom', rules, maxPlayers, isPrivate });
      router.push('/play/table');
    } finally {
      setCreating(false);
    }
  };

  return (
    <LoungeBackdrop>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>{t('online.createTable')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presets}>
            {PRESETS.map((entry, index) => (
              <Pressable
                key={entry.id}
                onPress={() => {
                  setPresetIndex(index);
                  if (entry.variant === 'crazy8') {
                    setDrawMode('drawUntilPlayable');
                    setCallLast(false);
                  } else {
                    setDrawMode('drawOneThenPlayOrPass');
                    setCallLast(true);
                  }
                }}
                style={[styles.presetCard, index === presetIndex && styles.presetActive]}
                accessibilityRole="button"
              >
                <Text style={[styles.presetLabel, index === presetIndex && styles.presetLabelActive]}>{entry.label}</Text>
                <Text style={styles.presetBlurb}>{entry.blurb}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Panel style={styles.panel} gradient>
            <Stepper label="Max players" value={maxPlayers} min={2} max={6} onChange={setMaxPlayers} hint="2–6" />
            <SegmentedControl
              label="Draw rule"
              value={drawMode}
              options={[
                { value: 'drawOneThenPlayOrPass' as const, label: 'Draw 1' },
                { value: 'drawUntilPlayable' as const, label: 'Until play' },
                { value: 'drawOneThenPass' as const, label: 'Draw & pass' },
              ]}
              onChange={setDrawMode}
            />
            <Stepper label="Turn timer (s)" value={turnTimer} min={0} max={60} stepSize={15} onChange={setTurnTimer} hint="0 = off" />
            {preset.variant === 'switch' && (
              <>
                <Toggle label="Penalty stacking" hint={t('rules.stacking')} value={stacking} onValueChange={setStacking} />
                <Toggle label="Finish on plain cards" hint={t('rules.finishPlain')} value={finishPlain} onValueChange={setFinishPlain} />
              </>
            )}
            <Toggle label="One Card! call" hint={t('rules.oneCardRule')} value={callLast} onValueChange={setCallLast} />
            <Toggle label="Private table" value={isPrivate} onValueChange={setIsPrivate} />
          </Panel>
          <Text style={styles.summary} numberOfLines={2}>
            {preset.label} · {maxPlayers} players · {turnTimer > 0 ? `${turnTimer}s timer` : 'no timer'} ·{' '}
            {callLast ? '"One Card!" on' : '"One Card!" off'}
          </Text>
          <Button label={t('online.createTable')} onPress={() => void create()} loading={creating} full />
        </ScrollView>
      </SafeAreaView>
    </LoungeBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.xxl, gap: spacing.lg },
  title: { ...typeScale.title, color: colors.textPrimary, fontFamily: fontFamilies.display, textAlign: 'center', marginTop: spacing.xl },
  presets: { gap: spacing.md, paddingVertical: spacing.sm },
  presetCard: {
    width: 180,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(17, 27, 48, 0.85)',
  },
  presetActive: { borderColor: colors.gold, backgroundColor: 'rgba(232,184,74,0.12)' },
  presetLabel: { ...typeScale.label, color: colors.textSecondary },
  presetLabelActive: { color: colors.gold, fontFamily: fontFamilies.bodySemiBold },
  presetBlurb: { ...typeScale.caption, color: colors.textMuted, marginTop: 4 },
  panel: { padding: spacing.md },
  summary: { ...typeScale.caption, color: colors.textSecondary, textAlign: 'center' },
});
