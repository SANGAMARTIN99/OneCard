/** Result overlay (spec §9.10.9): confetti burst, rotating gold halo, XP gain, one-tap rematch. */

import type React from 'react';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { colors } from '../../theme/colors';
import { radii, spacing } from '../../theme/spacing';
import { fontFamilies, typeScale } from '../../theme/typography';
import { useGameStore } from '../../game/gameStore';
import type { LocalGameResultSummary } from '../../services/storage';
import Button from '../../ui/components/Button';
import ConfettiBurst from '../../ui/components/ConfettiBurst';
import { useMotionConfig } from '../../ui/motion/useMotion';
import { haptics } from '../../haptics/haptics';
import * as sounds from '../../audio/SoundManager';

export interface ResultOverlayProps {
  onRematch: () => void;
  onHome: () => void;
  onLobby?: () => void;
  summary?: LocalGameResultSummary | null;
}

export default function ResultOverlay({ onRematch, onHome, onLobby, summary }: ResultOverlayProps): React.JSX.Element {
  const { t } = useTranslation();
  const { reduced } = useMotionConfig();
  const view = useGameStore((s) => s.view);
  const playerId = useGameStore((s) => s.playerId);
  const room = useGameStore((s) => s.room);
  const won = view ? view.winners.includes(playerId ?? '') : false;
  const haloRot = useSharedValue(0);

  useEffect(() => {
    if (!view) return;
    if (won) {
      haptics.win();
      sounds.play('win');
    } else {
      sounds.play('lose');
    }
  }, [won, view]);

  useEffect(() => {
    if (!won || reduced) return;
    haloRot.value = 0;
    haloRot.value = withRepeat(withTiming(360, { duration: 12_000, easing: Easing.linear }), -1, false);
  }, [won, reduced, haloRot]);

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${haloRot.value}deg` }],
  }));

  if (!view) return <View />;
  const winnerSeat = room?.seats.find((seat) => seat.playerId === view.winners[0]);
  const winnerName = winnerSeat?.name ?? t('common.you');

  return (
    <Animated.View entering={reduced ? undefined : FadeIn.duration(220)} style={styles.backdrop}>
      <ConfettiBurst active={won || Boolean(summary?.leveledUp)} />
      <Animated.View
        entering={reduced ? undefined : FadeInUp.duration(340).springify().damping(16)}
        style={styles.card}
      >
        <View style={styles.rays}>
          {won && <Animated.View style={[styles.haloRing, haloStyle]} />}
          <Text style={styles.trophy}>{won ? '👑' : '🏆'}</Text>
        </View>
        <Text style={styles.title}>
          {won ? t('result.win') : t('result.lose', { name: winnerName })}
        </Text>
        <Text style={styles.sub} allowFontScaling={false}>
          {won ? '✨' : ''} {winnerName}
        </Text>
        {summary && (
          <View style={styles.xpBox}>
            <Text style={styles.xpGain}>{t('result.xpGained', { xp: summary.xpGained })}</Text>
            {summary.leveledUp && (
              <Text style={styles.levelUp}>
                🎉 {t('result.levelUp')} ({t('home.level', { level: summary.newLevel })})
              </Text>
            )}
            {summary.newlyUnlockedAchievements.length > 0 && (
              <Text style={styles.achievementUnlock}>
                🏆 {t('result.achievementUnlocked', { count: summary.newlyUnlockedAchievements.length })}
              </Text>
            )}
          </View>
        )}
        <View style={styles.buttons}>
          <Button label={t('result.rematch')} onPress={onRematch} full />
          {onLobby && <Button label={t('result.lobby')} variant="secondary" onPress={onLobby} full />}
          <Button label={t('result.home')} variant="ghost" onPress={onHome} full />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(5, 9, 18, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxxl,
  },
  card: {
    backgroundColor: 'rgba(24, 37, 63, 0.96)',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(232, 184, 74, 0.28)',
    padding: spacing.xxl,
    alignSelf: 'stretch',
    shadowColor: colors.gold,
    shadowOpacity: 0.35,
    shadowRadius: 24,
    gap: spacing.sm,
  },
  rays: { alignItems: 'center', justifyContent: 'center', height: 68 },
  haloRing: {
    position: 'absolute',
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: 'rgba(232, 184, 74, 0.55)',
  },
  trophy: { fontSize: 42 },
  title: {
    ...typeScale.heading,
    color: colors.textPrimary,
    textAlign: 'center',
    fontFamily: fontFamilies.bodySemiBold,
  },
  sub: { ...typeScale.label, color: colors.gold, textAlign: 'center' },
  xpBox: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: 'rgba(232,184,74,0.1)',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.goldDeep,
    gap: 2,
    marginVertical: spacing.xs,
  },
  xpGain: { ...typeScale.label, color: colors.gold, fontWeight: '700' },
  levelUp: { ...typeScale.caption, color: colors.emerald, fontWeight: '700' },
  achievementUnlock: { ...typeScale.caption, color: colors.goldSoft },
  buttons: { gap: spacing.xs, marginTop: spacing.sm },
});
