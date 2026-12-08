/** Splash (§9.10.1): fanned Artisan cards + Fraunces gold wordmark while assets preload. */

import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { APP_NAME, type Card } from '@onecard/engine';
import { colors } from '../src/theme/colors';
import { spacing } from '../src/theme/spacing';
import { fontFamilies, typeScale } from '../src/theme/typography';
import { ensureProfile } from '../src/services/profile';
import { useSettings } from '../src/services/storage';
import { preload } from '../src/audio/SoundManager';
import LoungeBackdrop from '../src/ui/components/LoungeBackdrop';
import PlayingCard from '../src/ui/components/PlayingCard';
import { useMotionConfig } from '../src/ui/motion/useMotion';

const FAN_CARDS: ReadonlyArray<{ card: Card; angle: number; dx: number; dy: number }> = [
  { card: { id: 'sp-1', suit: 'S', rank: 'A' }, angle: -18, dx: -34, dy: 10 },
  { card: { id: 'sp-2', suit: 'H', rank: 'Q' }, angle: -6, dx: -12, dy: 2 },
  { card: { id: 'sp-3', suit: 'D', rank: '8' }, angle: 6, dx: 12, dy: 2 },
  { card: { id: 'sp-4', suit: 'C', rank: 'K' }, angle: 18, dx: 34, dy: 10 },
];

function FanCard({
  spec,
  index,
}: {
  spec: (typeof FAN_CARDS)[number];
  index: number;
}): React.JSX.Element {
  const { reduced, cardSpring } = useMotionConfig();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) return;
    progress.value = withDelay(index * 90, withSpring(1, cardSpring));
  }, [index, reduced, cardSpring, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { translateX: spec.dx * progress.value },
      { translateY: (1 - progress.value) * 28 + spec.dy * progress.value },
      { rotate: `${spec.angle * progress.value}deg` },
      { scale: 0.85 + 0.15 * progress.value },
    ],
  }));

  return (
    <Animated.View style={[styles.fanCard, style]}>
      <PlayingCard card={spec.card} width={58} cardStyle="artisan" />
    </Animated.View>
  );
}

export default function Splash() {
  const router = useRouter();
  const { t } = useTranslation();
  const { reduced } = useMotionConfig();

  useEffect(() => {
    preload();
    ensureProfile();
    const timer = setTimeout(() => {
      const done = useSettings.getState().onboardingComplete;
      router.replace(done ? '/(tabs)/home' : '/onboarding');
    }, 950);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <LoungeBackdrop>
      <View style={styles.root}>
        <View style={styles.fan}>
          {FAN_CARDS.map((spec, index) => (
            <FanCard key={spec.card.id} spec={spec} index={index} />
          ))}
        </View>
        <Animated.Text
          entering={reduced ? undefined : FadeIn.delay(140).duration(360)}
          style={styles.logo}
        >
          {APP_NAME}
        </Animated.Text>
        <Animated.Text
          entering={reduced ? undefined : FadeIn.delay(240).duration(360)}
          style={styles.tagline}
        >
          {t('common.loading')}
        </Animated.Text>
      </View>
    </LoungeBackdrop>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  fan: {
    width: 180,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  fanCard: {
    position: 'absolute',
  },
  logo: { ...typeScale.display, color: colors.gold, fontFamily: fontFamilies.display, letterSpacing: 1.5 },
  tagline: { ...typeScale.label, color: colors.textSecondary, marginTop: spacing.md },
});
