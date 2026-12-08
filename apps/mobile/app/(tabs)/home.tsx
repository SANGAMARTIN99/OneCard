/** Home (§9.10.3): greeting, daily reward ladder + confetti, game selector, play modes, XP bar. */

import type React from 'react';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { APP_NAME, type Variant } from '@onecard/engine';
import { colors } from '../../src/theme/colors';
import { radii, spacing } from '../../src/theme/spacing';
import { fontFamilies, typeScale } from '../../src/theme/typography';
import { useGameStore } from '../../src/game/gameStore';
import {
  canClaimDailyRewardLocal,
  claimDailyRewardLocal,
  levelForXpLocal,
  loadProfile,
  useSettings,
} from '../../src/services/storage';
import Panel from '../../src/ui/components/Panel';
import Avatar from '../../src/ui/components/Avatar';
import Banner from '../../src/ui/components/Banner';
import Button from '../../src/ui/components/Button';
import ConfettiBurst from '../../src/ui/components/ConfettiBurst';
import LoungeBackdrop from '../../src/ui/components/LoungeBackdrop';
import PlayingCard from '../../src/ui/components/PlayingCard';
import { useMotionConfig } from '../../src/ui/motion/useMotion';
import { haptics } from '../../src/haptics/haptics';
import * as sounds from '../../src/audio/SoundManager';

export default function HomeScreen(): React.JSX.Element {
  const { t } = useTranslation();
  const router = useRouter();
  const { reduced } = useMotionConfig();
  const [, setRefresh] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState<Variant>('switch');
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);
  const [confettiTrigger, setConfettiTrigger] = useState(0);

  const profile = loadProfile();
  const settings = useSettings();
  const inGame = useGameStore((s) => s.transport !== null && s.view !== null && s.view.phase === 'playing');
  const level = levelForXpLocal(profile?.xp ?? 0);
  const nextFloor = 50 * level ** 2;
  const currentFloor = 50 * (level - 1) ** 2;
  const progress = Math.max(0, Math.min(1, ((profile?.xp ?? 0) - currentFloor) / Math.max(1, nextFloor - currentFloor)));

  const name = profile?.name ?? 'friend';
  const greeting = settings.language === 'sw' ? t('home.greetingSw', { name }) : t('home.greeting', { name });
  const claimable = canClaimDailyRewardLocal();
  const streak = profile?.streak ?? 0;
  const activeLadderIndex = streak > 0 ? (streak - 1) % 7 : -1;

  const handleClaimDaily = (): void => {
    const result = claimDailyRewardLocal();
    if (result.claimed) {
      haptics.win();
      sounds.play('win');
      setRewardBanner(t('home.dailyAwarded', { coins: result.coinsAwarded, xp: result.xpAwarded }));
      setConfettiTrigger((c) => c + 1);
      setRefresh((n) => n + 1);
    } else {
      haptics.selection();
    }
  };

  return (
    <LoungeBackdrop>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ConfettiBurst active={confettiTrigger > 0} trigger={confettiTrigger} />
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text style={styles.logo}>{APP_NAME}</Text>
              <Text style={styles.greeting}>{greeting} 👋</Text>
            </View>
            <View style={styles.headerRight}>
              <Pressable
                onPress={() => {
                  haptics.buttonTap();
                  router.push('/(tabs)/settings');
                }}
                style={styles.gearBtn}
                accessibilityRole="button"
                accessibilityLabel={t('settings.title')}
              >
                <Text style={styles.gearIcon} allowFontScaling={false}>
                  ⚙
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  haptics.buttonTap();
                  router.push('/(tabs)/profile');
                }}
                accessibilityRole="button"
                accessibilityLabel={t('profile.title')}
              >
                <Avatar name={name} avatarId={profile?.avatarId} size={48} frame={settings.equippedAvatarFrame} />
              </Pressable>
            </View>
          </View>

          {inGame && (
            <Pressable onPress={() => router.push('/play/table')} style={styles.rejoin}>
              <Text style={styles.rejoinText}>↩ {t('home.rejoin')}</Text>
            </Pressable>
          )}

          {/* Daily reward card with 7-day streak ladder (§9.13.1) */}
          <Animated.View entering={reduced ? undefined : FadeInDown.delay(40).duration(280)}>
            <Panel style={styles.card} accent={claimable ? 'gold' : 'none'} gradient>
              <View style={styles.dailyHeader}>
                <Text style={styles.cardTitle}>{t('home.dailyReward')}</Text>
                <Text style={styles.streak}>🔥 {t('home.streak', { days: streak })}</Text>
              </View>
              <View style={styles.ladder}>
                {Array.from({ length: 7 }, (_, day) => {
                  const filled = claimable ? day < streak % 7 : day <= activeLadderIndex;
                  const isDay7 = day === 6;
                  return (
                    <View key={day} style={[styles.ladderStep, filled && styles.ladderFilled, isDay7 && styles.ladderChest]}>
                      <Text style={[styles.ladderText, filled && styles.ladderTextFilled]} allowFontScaling={false}>
                        {isDay7 ? '🎁' : `${day + 1}`}
                      </Text>
                    </View>
                  );
                })}
              </View>
              {rewardBanner && <Banner message={rewardBanner} variant="emerald" icon="✨" />}
              <Button
                label={claimable ? t('home.claim') : t('home.claimed')}
                variant={claimable ? 'primary' : 'secondary'}
                disabled={!claimable}
                compact
                onPress={handleClaimDaily}
              />
            </Panel>
          </Animated.View>

          {/* Hero play panel with Game Variant Selector (§9.10.3) */}
          <Animated.View entering={reduced ? undefined : FadeInDown.delay(90).duration(280)}>
            <Panel style={styles.hero} gradient accent="gold">
              <Text style={styles.heroTitle}>{t('common.play')}</Text>
              <View style={styles.variantRow}>
                <Pressable
                  onPress={() => {
                    haptics.selection();
                    setSelectedVariant('switch');
                  }}
                  style={[styles.variantTile, selectedVariant === 'switch' && styles.variantActive]}
                  accessibilityRole="button"
                >
                  <PlayingCard card={{ id: 'home-sw', suit: 'H', rank: '2' }} width={40} powerHint="draw" />
                  <View style={styles.variantText}>
                    <Text style={[styles.variantName, selectedVariant === 'switch' && styles.variantNameActive]}>
                      {t('games.switch')}
                    </Text>
                    <Text style={styles.variantSub} numberOfLines={1}>
                      2, 3, A, J, K, Q & 8
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => {
                    haptics.selection();
                    setSelectedVariant('crazy8');
                  }}
                  style={[styles.variantTile, selectedVariant === 'crazy8' && styles.variantActive]}
                  accessibilityRole="button"
                >
                  <PlayingCard card={{ id: 'home-c8', suit: 'S', rank: '8' }} width={40} powerHint="wild" />
                  <View style={styles.variantText}>
                    <Text style={[styles.variantName, selectedVariant === 'crazy8' && styles.variantNameActive]}>
                      {t('games.crazy8')}
                    </Text>
                    <Text style={styles.variantSub} numberOfLines={1}>
                      Wild 8s
                    </Text>
                  </View>
                </Pressable>
              </View>

              <Button
                label={t('home.playBots')}
                onPress={() => router.push({ pathname: '/play/bots', params: { variant: selectedVariant } })}
                full
                testID="play-bots"
              />
              <Button label={t('home.playNearby')} variant="secondary" onPress={() => router.push('/play/nearby')} full />
              <Button label={t('home.playOnline')} variant="secondary" onPress={() => router.push('/play/online')} full />
            </Panel>
          </Animated.View>

          {/* XP bar (§9.13.2) */}
          <Animated.View entering={reduced ? undefined : FadeInDown.delay(140).duration(280)}>
            <Panel style={styles.card}>
              <View style={styles.xpRow}>
                <Text style={styles.xpLevel}>{t('home.level', { level })}</Text>
                <Text style={styles.xpToNext}>
                  {t('home.xpToNext', { xp: Math.max(0, nextFloor - (profile?.xp ?? 0)), level: level + 1 })}
                </Text>
              </View>
              <View style={styles.xpTrack}>
                <View style={[styles.xpFill, { width: `${Math.round(progress * 100)}%` }]} />
              </View>
            </Panel>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </LoungeBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.xxl, gap: spacing.lg, paddingBottom: spacing.xxxl },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.xl },
  headerLeft: { flex: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  gearBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  gearIcon: { color: colors.textSecondary, fontSize: 18 },
  logo: { ...typeScale.title, color: colors.gold, fontFamily: fontFamilies.display, letterSpacing: 1 },
  greeting: { ...typeScale.body, color: colors.textSecondary, marginTop: spacing.xs },
  rejoin: {
    backgroundColor: 'rgba(47, 211, 154, 0.15)',
    borderWidth: 1,
    borderColor: colors.emerald,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  rejoinText: { color: colors.emerald, ...typeScale.label, textAlign: 'center', fontWeight: '700' },
  card: { padding: spacing.lg, gap: spacing.md },
  dailyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { ...typeScale.label, color: colors.textSecondary },
  streak: { ...typeScale.label, color: colors.amber },
  ladder: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.xs },
  ladderStep: {
    flex: 1,
    height: 32,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  ladderFilled: { backgroundColor: 'rgba(232, 184, 74, 0.22)', borderColor: colors.gold },
  ladderChest: { borderColor: colors.goldDeep },
  ladderText: { ...typeScale.caption, color: colors.textMuted, fontWeight: '700' },
  ladderTextFilled: { color: colors.gold },
  hero: { padding: spacing.xl, gap: spacing.sm },
  heroTitle: { ...typeScale.title, color: colors.textPrimary, fontFamily: fontFamilies.display, textAlign: 'center', marginBottom: spacing.xs },
  variantRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xs },
  variantTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: 'rgba(10, 16, 32, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  variantActive: {
    borderColor: colors.gold,
    backgroundColor: 'rgba(232, 184, 74, 0.14)',
  },
  variantText: { flex: 1 },
  variantName: { ...typeScale.caption, color: colors.textSecondary, fontFamily: fontFamilies.bodySemiBold },
  variantNameActive: { color: colors.gold },
  variantSub: { fontSize: 10, color: colors.textMuted },
  xpRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm },
  xpLevel: { ...typeScale.label, color: colors.gold },
  xpToNext: { ...typeScale.caption, color: colors.textMuted },
  xpTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  xpFill: { height: 8, borderRadius: 4, backgroundColor: colors.gold },
});
