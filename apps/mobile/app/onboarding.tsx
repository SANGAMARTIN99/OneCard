/** Onboarding (spec §9.10.2): 3 steppable pages with animated slide entrances, skippable, name + 12-avatar picker. */

import type React from 'react';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { switchClassic } from '@onecard/engine';
import { colors } from '../src/theme/colors';
import { radii, spacing } from '../src/theme/spacing';
import { fontFamilies, typeScale } from '../src/theme/typography';
import { loadProfile, saveProfile, useSettings } from '../src/services/storage';
import { deviceId } from '../src/services/profile';
import { startSession } from '../src/game/session';
import Avatar from '../src/ui/components/Avatar';
import Button from '../src/ui/components/Button';
import CardBack from '../src/ui/components/CardBack';
import LoungeBackdrop from '../src/ui/components/LoungeBackdrop';
import Panel from '../src/ui/components/Panel';
import PlayingCard from '../src/ui/components/PlayingCard';
import { useMotionConfig } from '../src/ui/motion/useMotion';
import { haptics } from '../src/haptics/haptics';

const AVATAR_IDS = Array.from({ length: 12 }, (_, i) => `av${i + 1}`);

export default function OnboardingScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const router = useRouter();
  const { reduced } = useMotionConfig();
  const existing = loadProfile();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [name, setName] = useState(existing?.name ?? 'Player');
  const [avatarId, setAvatarId] = useState(existing?.avatarId ?? 'av1');
  const [starting, setStarting] = useState(false);

  const persistOnboardingProfile = (): { finalName: string; finalAvatar: string } => {
    const finalName = name.trim() || existing?.name || 'Player';
    const base = existing ?? {
      name: finalName,
      avatarId,
      deviceId: deviceId(),
      xp: 0,
      level: 1,
      coins: 0,
      streak: 0,
      gamesPlayed: 0,
      gamesWon: 0,
    };
    saveProfile({ ...base, name: finalName, avatarId });
    useSettings.getState().set('onboardingComplete', true);
    return { finalName, finalAvatar: avatarId };
  };

  const skip = (): void => {
    haptics.buttonTap();
    persistOnboardingProfile();
    router.replace('/(tabs)/home');
  };

  const playFirstGame = async (): Promise<void> => {
    setStarting(true);
    try {
      const { finalName, finalAvatar } = persistOnboardingProfile();
      await startSession(
        {
          kind: 'bots',
          playerCount: 2,
          botLevel: 'easy',
          variant: 'switch',
          rules: switchClassic(2),
        },
        { name: finalName, avatarId: finalAvatar },
      );
      router.replace('/play/table');
    } finally {
      setStarting(false);
    }
  };

  return (
    <LoungeBackdrop>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topRow}>
          <View style={styles.dots}>
            {[0, 1, 2].map((index) => (
              <View key={index} style={[styles.dot, index === step && styles.dotActive]} />
            ))}
          </View>
          <Pressable onPress={skip} hitSlop={12} accessibilityRole="button">
            <Text style={styles.skip}>{t('onboarding.skip')}</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {step === 0 && (
            <Animated.View key="step-0" entering={reduced ? undefined : FadeInDown.duration(260)} style={styles.slide}>
              <View style={styles.fan}>
                <View style={{ transform: [{ rotate: '-10deg' }, { translateY: 6 }] }}>
                  <PlayingCard card={{ id: 'ob-1', suit: 'H', rank: 'Q' }} width={84} cardStyle="artisan" powerHint="question" />
                </View>
                <View style={{ transform: [{ rotate: '4deg' }, { translateY: -6 }] }}>
                  <PlayingCard card={{ id: 'ob-2', suit: 'S', rank: 'A' }} width={88} cardStyle="artisan" playable />
                </View>
                <View style={{ transform: [{ rotate: '14deg' }, { translateY: 8 }] }}>
                  <CardBack width={84} design="kente" />
                </View>
              </View>
              <Text style={styles.title}>{t('onboarding.step1Title')}</Text>
              <Text style={styles.body}>{t('onboarding.step1Body')}</Text>
            </Animated.View>
          )}

          {step === 1 && (
            <Animated.View key="step-1" entering={reduced ? undefined : FadeInDown.duration(260)} style={styles.slide}>
              <Panel style={styles.nearbyCard} gradient accent="emerald">
                <Text style={styles.radar} allowFontScaling={false}>
                  ◎
                </Text>
                <Text style={styles.nearbyLabel}>{t('home.playNearby')}</Text>
              </Panel>
              <Text style={styles.title}>{t('onboarding.step2Title')}</Text>
              <Text style={styles.body}>{t('onboarding.step2Body')}</Text>
            </Animated.View>
          )}

          {step === 2 && (
            <Animated.View key="step-2" entering={reduced ? undefined : FadeInDown.duration(260)} style={styles.slide}>
              <Text style={styles.title}>{t('onboarding.step3Title')}</Text>
              <Text style={styles.body}>{t('onboarding.step3Body')}</Text>

              <Panel style={styles.profilePanel} gradient accent="gold">
                <View style={styles.previewRow}>
                  <Avatar name={name || 'You'} avatarId={avatarId} size={56} frame="gold" />
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder={t('onboarding.namePlaceholder')}
                    placeholderTextColor={colors.textMuted}
                    maxLength={20}
                    style={styles.input}
                    accessibilityLabel={t('onboarding.namePlaceholder')}
                  />
                </View>
                <View style={styles.avatarGrid}>
                  {AVATAR_IDS.map((id) => {
                    const active = avatarId === id;
                    return (
                      <Pressable
                        key={id}
                        onPress={() => {
                          haptics.selection();
                          setAvatarId(id);
                        }}
                        style={[styles.avatarCell, active && styles.avatarCellActive]}
                        accessibilityRole="button"
                        accessibilityLabel={`avatar ${id}`}
                      >
                        <Avatar name={name || 'You'} avatarId={id} size={42} isTurn={active} />
                      </Pressable>
                    );
                  })}
                </View>
              </Panel>
            </Animated.View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          {step < 2 ? (
            <Button
              label={t('onboarding.next')}
              onPress={() => {
                haptics.buttonTap();
                setStep((s) => (s === 0 ? 1 : 2));
              }}
              full
            />
          ) : (
            <View style={styles.finalButtons}>
              <Button label={t('onboarding.playFirst')} onPress={() => void playFirstGame()} loading={starting} full />
              <Button label={t('onboarding.goHome')} variant="secondary" onPress={skip} full />
            </View>
          )}
        </View>
      </SafeAreaView>
    </LoungeBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.md,
  },
  dots: { flexDirection: 'row', gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.2)' },
  dotActive: { width: 22, backgroundColor: colors.gold },
  skip: { ...typeScale.label, color: colors.textSecondary },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.xxl },
  slide: { alignItems: 'center', gap: spacing.lg },
  fan: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  nearbyCard: { padding: spacing.xxl, alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  radar: { fontSize: 64, color: colors.emerald },
  nearbyLabel: { ...typeScale.label, color: colors.gold },
  title: { ...typeScale.title, color: colors.textPrimary, fontFamily: fontFamilies.display, textAlign: 'center' },
  body: { ...typeScale.body, color: colors.textSecondary, textAlign: 'center', maxWidth: 320 },
  profilePanel: { width: '100%', padding: spacing.lg, gap: spacing.lg },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  input: {
    flex: 1,
    minHeight: 48,
    backgroundColor: 'rgba(10,16,32,0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
    ...typeScale.body,
  },
  avatarGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  avatarCell: { padding: 4, borderRadius: radii.pill, borderWidth: 1.5, borderColor: 'transparent' },
  avatarCellActive: { borderColor: colors.gold, backgroundColor: 'rgba(232,184,74,0.12)' },
  footer: { padding: spacing.xxl, paddingTop: spacing.sm },
  finalButtons: { gap: spacing.sm },
});
