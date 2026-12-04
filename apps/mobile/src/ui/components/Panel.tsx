/** Panel (spec §9.4, §9.6.4): glass panel with inner highlight, optional gradient & accent glow. */

import type React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../../theme/colors';
import { glass, radii } from '../../theme/spacing';

export interface PanelProps extends ViewProps {
  children?: React.ReactNode;
  /** Higher panels (modals) use bgRaised. */
  raised?: boolean;
  accent?: 'gold' | 'emerald' | 'none';
  gradient?: boolean;
}

export default function Panel({
  children,
  raised = false,
  accent = 'none',
  gradient = false,
  style,
  ...rest
}: PanelProps): React.JSX.Element {
  return (
    <View
      style={[
        styles.panel,
        raised && styles.raised,
        accent === 'gold' && styles.accentGold,
        accent === 'emerald' && styles.accentEmerald,
        style,
      ]}
      {...rest}
    >
      {gradient && (
        <LinearGradient
          pointerEvents="none"
          colors={[...colors.panelGradient] as [string, string]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={styles.fillGradient}
        />
      )}
      <View style={styles.edge} pointerEvents="none" />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: glass.background,
    borderColor: glass.borderColor,
    borderWidth: glass.borderWidth,
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
  raised: { backgroundColor: 'rgba(24, 37, 63, 0.92)' },
  accentGold: {
    borderColor: 'rgba(232, 184, 74, 0.45)',
    shadowColor: colors.gold,
    shadowOpacity: 0.18,
    shadowRadius: 12,
  },
  accentEmerald: {
    borderColor: 'rgba(47, 211, 154, 0.45)',
    shadowColor: colors.emerald,
    shadowOpacity: 0.18,
    shadowRadius: 12,
  },
  fillGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.72,
  },
  edge: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: glass.highlight, // glass edge highlight (§9.4)
  },
});
