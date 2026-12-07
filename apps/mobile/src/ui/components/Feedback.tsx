/** Skeleton & EmptyState (spec §9.6.13): shimmer placeholder and friendly empty/error states. */

import type React from 'react';
import { useEffect } from 'react';
import { StyleSheet, Text, View, type DimensionValue } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '../../theme/colors';
import { radii, spacing } from '../../theme/spacing';
import { fontFamilies, typeScale } from '../../theme/typography';
import { useMotionConfig } from '../motion/useMotion';
import Button from './Button';
import Panel from './Panel';

export function Skeleton({
  width = '100%',
  height = 18,
  radius = radii.sm,
}: {
  width?: DimensionValue;
  height?: number;
  radius?: number;
}): React.JSX.Element {
  const { reduced } = useMotionConfig();
  const opacity = useSharedValue(0.35);

  useEffect(() => {
    if (reduced) {
      opacity.value = 0.4;
      return;
    }
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.75, { duration: 750, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.32, { duration: 750, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [reduced, opacity]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        styles.skeleton,
        { width, height, borderRadius: radius },
        animStyle,
      ]}
    />
  );
}

export function EmptyState({
  icon = '♦',
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon?: string;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}): React.JSX.Element {
  return (
    <Panel style={styles.empty}>
      <View style={styles.iconCircle}>
        <Text style={styles.icon} allowFontScaling={false}>
          {icon}
        </Text>
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
      {actionLabel && onAction && (
        <Button label={actionLabel} variant="secondary" compact onPress={onAction} />
      )}
    </Panel>
  );
}

const styles = StyleSheet.create({
  skeleton: {
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  empty: {
    padding: spacing.xxl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(232, 184, 74, 0.12)',
    borderWidth: 1,
    borderColor: colors.goldDeep,
    marginBottom: spacing.xs,
  },
  icon: {
    fontSize: 24,
    color: colors.gold,
  },
  title: {
    ...typeScale.heading,
    color: colors.textPrimary,
    fontFamily: fontFamilies.display,
    textAlign: 'center',
  },
  body: {
    ...typeScale.body,
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 280,
  },
});
