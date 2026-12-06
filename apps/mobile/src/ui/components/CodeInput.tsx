/** CodeInput (spec §9.6.11): 4-box room code, auto-advance, paste support, shake on invalid. */

import type React from 'react';
import { useEffect, useRef, type ComponentRef } from 'react';
import { Platform, StyleSheet, TextInput } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '../../theme/colors';
import { radii, spacing } from '../../theme/spacing';
import { fontFamilies } from '../../theme/typography';
import { ROOM_CODE_ALPHABET } from '@onecard/protocol';
import { useMotionConfig } from '../motion/useMotion';

export interface CodeInputProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  error?: boolean;
}

export default function CodeInput({ value, onChange, length = 4, error = false }: CodeInputProps): React.JSX.Element {
  const { reduced } = useMotionConfig();
  const inputs = useRef<Array<ComponentRef<typeof TextInput> | null>>([]);
  const shakeX = useSharedValue(0);

  useEffect(() => {
    if (!error || reduced) return;
    shakeX.value = withSequence(
      withTiming(-8, { duration: 45 }),
      withTiming(8, { duration: 55 }),
      withTiming(-6, { duration: 50 }),
      withTiming(6, { duration: 50 }),
      withTiming(0, { duration: 45 }),
    );
  }, [error, reduced, shakeX]);

  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));

  const handle = (index: number, raw: string): void => {
    const chars = raw.toUpperCase().split('').filter((c) => ROOM_CODE_ALPHABET.includes(c));
    if (chars.length === 0) {
      onChange(value.slice(0, Math.max(0, index)));
      inputs.current[Math.max(0, index - 1)]?.focus();
      return;
    }
    const next = value.split('');
    let cursor = index;
    for (const char of chars) {
      if (cursor >= length) break;
      next[cursor] = char;
      cursor += 1;
    }
    onChange(next.join('').slice(0, length));
    inputs.current[Math.min(cursor, length - 1)]?.focus();
  };

  return (
    <Animated.View style={[styles.row, shakeStyle]}>
      {Array.from({ length }, (_, index) => {
        const filled = Boolean(value[index]);
        return (
          <TextInput
            key={index}
            ref={(ref) => {
              inputs.current[index] = ref;
            }}
            style={[
              styles.box,
              filled && styles.boxFilled,
              value.length === length && styles.boxComplete,
              error && styles.boxError,
            ]}
            maxLength={length}
            value={value[index] ?? ''}
            onChangeText={(text) => handle(index, text)}
            autoCapitalize="characters"
            autoCorrect={false}
            keyboardType={Platform.OS === 'ios' ? 'default' : 'default'}
            textAlign="center"
            accessible
            accessibilityLabel={`room code digit ${index + 1}`}
          />
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md, justifyContent: 'center', marginVertical: spacing.lg },
  box: {
    width: 56,
    height: 64,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    color: colors.textPrimary,
    fontSize: 28,
    fontFamily: fontFamilies.display,
  },
  boxFilled: {
    borderColor: colors.goldDeep,
    backgroundColor: 'rgba(232,184,74,0.08)',
  },
  boxComplete: {
    borderColor: colors.gold,
  },
  boxError: {
    borderColor: colors.ruby,
  },
});
