/** Button (spec §9.6.3): gold-gradient primary, glass secondary, ghost, danger, Reanimated press + inline spinner. */

import React, { useCallback, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '../../theme/colors';
import { glass, radii, spacing } from '../../theme/spacing';
import { fontFamilies, typeScale } from '../../theme/typography';
import { haptics } from '../../haptics/haptics';
import { useMotionConfig } from '../motion/useMotion';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  full?: boolean;
  /** Min height 52dp (spec §9.6.3). */
  compact?: boolean;
  testID?: string;
}

function InlineSpinner({ color }: { color: string }): React.JSX.Element {
  const { reduced } = useMotionConfig();
  const angle = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    angle.value = 0;
    angle.value = withRepeat(withTiming(360, { duration: 750, easing: Easing.linear }), -1, false);
  }, [reduced, angle]);

  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${angle.value}deg` }],
  }));

  return (
    <Animated.View style={[styles.spinner, spinStyle]}>
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={2.5} strokeOpacity={0.25} fill="none" />
        <Circle
          cx={12}
          cy={12}
          r={9}
          stroke={color}
          strokeWidth={2.5}
          strokeDasharray="24 36"
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
}

const Button = React.memo(function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  full = false,
  compact = false,
  testID,
}: ButtonProps): React.JSX.Element {
  const { reduced, cardSpring } = useMotionConfig();
  const pressScale = useSharedValue(1);

  const handlePress = useCallback(() => {
    if (disabled || loading) return;
    haptics.buttonTap();
    onPress?.();
  }, [disabled, loading, onPress]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  const height = compact ? 44 : 52;
  const body = (
    <View style={styles.content}>
      {loading ? (
        <InlineSpinner color={variant === 'primary' ? colors.textOnGold : colors.gold} />
      ) : (
        <Text
          style={[
            styles.label,
            variant === 'primary' && styles.labelPrimary,
            variant === 'ghost' && styles.labelGhost,
            variant === 'danger' && styles.labelDanger,
          ]}
          allowFontScaling={false}
        >
          {label}
        </Text>
      )}
    </View>
  );

  return (
    <Animated.View style={[styles.press, full && styles.full, { opacity: disabled ? 0.45 : 1 }, animStyle]}>
      <Pressable
        onPress={handlePress}
        onPressIn={() => {
          if (disabled || loading) return;
          pressScale.value = reduced ? 0.97 : withSpring(0.97, cardSpring);
        }}
        onPressOut={() => {
          pressScale.value = reduced ? 1 : withSpring(1, cardSpring);
        }}
        disabled={disabled || loading}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled, busy: loading }}
        testID={testID}
        style={{ height }}
      >
        {variant === 'primary' ? (
          <LinearGradient
            colors={[...colors.goldGradient] as [string, string, string]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.gradient, { height }]}
          >
            <View pointerEvents="none" style={styles.primaryShine} />
            {body}
          </LinearGradient>
        ) : (
          <View
            style={[
              styles.surface,
              { height },
              variant === 'secondary' && styles.secondary,
              variant === 'danger' && styles.danger,
              variant === 'ghost' && styles.ghost,
            ]}
          >
            {body}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
});

export default Button;

const styles = StyleSheet.create({
  press: {
    borderRadius: radii.md,
    alignSelf: 'stretch',
    marginVertical: spacing.xs,
  },
  full: { alignSelf: 'stretch' },
  gradient: {
    borderRadius: radii.md,
    shadowColor: colors.gold,
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    overflow: 'hidden',
    justifyContent: 'center',
  },
  primaryShine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
  },
  surface: { borderRadius: radii.md, ...glass, justifyContent: 'center' },
  secondary: { borderWidth: 1, borderColor: colors.goldDeep },
  danger: { borderWidth: 1, borderColor: colors.ruby },
  ghost: { backgroundColor: 'transparent', borderWidth: 0 },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.xxl },
  spinner: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  label: { ...typeScale.label, fontFamily: fontFamilies.bodySemiBold, color: colors.textPrimary },
  labelPrimary: { color: colors.textOnGold, fontFamily: fontFamilies.bodyBold },
  labelGhost: { color: colors.gold },
  labelDanger: { color: colors.ruby },
});
