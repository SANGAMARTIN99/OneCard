/** Banner / Toast (spec §9.6.9): themed slide-down feedback banner with accent bar. */

import type React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { colors } from '../../theme/colors';
import { glass, radii, spacing } from '../../theme/spacing';
import { fontFamilies, typeScale } from '../../theme/typography';
import { useMotionConfig } from '../motion/useMotion';

export type BannerVariant = 'gold' | 'emerald' | 'ruby' | 'sky';

const ACCENT: Record<BannerVariant, string> = {
  gold: colors.gold,
  emerald: colors.emerald,
  ruby: colors.ruby,
  sky: colors.sky,
};

export interface BannerProps {
  message: string;
  variant?: BannerVariant;
  icon?: string;
}

export default function Banner({ message, variant = 'gold', icon }: BannerProps): React.JSX.Element {
  const { reduced } = useMotionConfig();
  const accent = ACCENT[variant];

  return (
    <Animated.View
      entering={reduced ? undefined : FadeInUp.duration(220).springify().damping(18)}
      exiting={reduced ? undefined : FadeOutUp.duration(160)}
      style={[styles.wrap, { borderColor: accent }]}
      accessibilityRole="alert"
    >
      <View style={[styles.bar, { backgroundColor: accent }]} />
      {icon ? (
        <Text style={[styles.icon, { color: accent }]} allowFontScaling={false}>
          {icon}
        </Text>
      ) : null}
      <Text style={styles.text} numberOfLines={2}>
        {message}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: spacing.sm,
    backgroundColor: glass.background,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    overflow: 'hidden',
    maxWidth: '92%',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  bar: {
    width: 4,
    height: 16,
    borderRadius: 2,
  },
  icon: {
    fontSize: 13,
    fontWeight: '700',
  },
  text: {
    ...typeScale.caption,
    color: colors.textPrimary,
    fontFamily: fontFamilies.bodySemiBold,
  },
});
