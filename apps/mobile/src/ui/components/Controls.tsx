/** Toggle / Stepper / SegmentedControl (spec §9.6.12): custom, gold, haptic. */

import type React from 'react';
import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/colors';
import { radii, spacing } from '../../theme/spacing';
import { fontFamilies, typeScale } from '../../theme/typography';
import { haptics } from '../../haptics/haptics';

export function Toggle({
  value,
  onValueChange,
  label,
  hint,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label: string;
  hint?: string;
}): React.JSX.Element {
  const toggle = useCallback(() => {
    haptics.selection();
    onValueChange(!value);
  }, [onValueChange, value]);
  return (
    <Pressable style={styles.row} onPress={toggle} accessibilityRole="switch" accessibilityState={{ checked: value }} accessibilityLabel={label}>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <View style={[styles.track, value && styles.trackOn]}>
        <View style={[styles.thumb, value && styles.thumbOn]} />
      </View>
    </Pressable>
  );
}

export function Stepper({
  value,
  min,
  max,
  stepSize = 1,
  onChange,
  label,
  hint,
}: {
  value: number;
  min: number;
  max: number;
  stepSize?: number;
  onChange: (value: number) => void;
  label: string;
  hint?: string;
}): React.JSX.Element {
  const step = useCallback(
    (delta: number) => {
      const next = Math.min(max, Math.max(min, value + delta * stepSize));
      if (next !== value) {
        haptics.selection();
        onChange(next);
      }
    },
    [max, min, onChange, stepSize, value],
  );
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <View style={styles.stepper}>
        <Pressable style={styles.stepButton} onPress={() => step(-1)} accessibilityLabel={`decrease ${label}`} disabled={value <= min}>
          <Text style={styles.stepGlyph}>−</Text>
        </Pressable>
        <Text style={styles.stepValue} allowFontScaling={false}>
          {value}
        </Text>
        <Pressable style={styles.stepButton} onPress={() => step(1)} accessibilityLabel={`increase ${label}`} disabled={value >= max}>
          <Text style={styles.stepGlyph}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}): React.JSX.Element {
  const select = useCallback(
    (next: T) => {
      if (next !== value) {
        haptics.selection();
        onChange(next);
      }
    },
    [onChange, value],
  );
  return (
    <View style={styles.segmentWrap} accessibilityLabel={label}>
      <View style={styles.segmentRow}>
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.value}
              style={[styles.segment, active && styles.segmentActive]}
              onPress={() => select(option.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    gap: spacing.lg,
    minHeight: 52,
  },
  rowText: { flex: 1 },
  rowLabel: { ...typeScale.body, color: colors.textPrimary },
  rowHint: { ...typeScale.caption, color: colors.textSecondary, marginTop: 2 },
  track: {
    width: 52,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 3,
  },
  trackOn: { backgroundColor: 'rgba(232,184,74,0.25)', borderColor: colors.goldDeep },
  thumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.textMuted },
  thumbOn: { backgroundColor: colors.gold, alignSelf: 'flex-end' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepButton: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.goldDeep,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(232,184,74,0.08)',
  },
  stepGlyph: { color: colors.gold, fontSize: 22, fontFamily: fontFamilies.body, lineHeight: 26 },
  stepValue: { ...typeScale.body, color: colors.textPrimary, minWidth: 28, textAlign: 'center', ...{ fontVariant: ['tabular-nums'] } },
  segmentWrap: { paddingVertical: spacing.sm },
  segmentRow: {
    flexDirection: 'row',
    borderRadius: radii.md,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 3,
  },
  segment: { flex: 1, paddingVertical: spacing.sm, borderRadius: radii.sm, alignItems: 'center' },
  segmentActive: { backgroundColor: 'rgba(232,184,74,0.18)', borderWidth: 1, borderColor: colors.goldDeep },
  segmentLabel: { ...typeScale.label, color: colors.textSecondary },
  segmentLabelActive: { color: colors.gold, fontFamily: fontFamilies.bodySemiBold },
});
