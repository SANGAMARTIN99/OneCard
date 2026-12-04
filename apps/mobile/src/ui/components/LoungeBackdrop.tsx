/** Atmospheric private-lounge background with subtle radial ambient glows (§9.1, §9.14). */

import type React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../../theme/colors';
import { useMotionConfig } from '../motion/useMotion';

export interface LoungeBackdropProps {
  children: React.ReactNode;
}

export default function LoungeBackdrop({ children }: LoungeBackdropProps): React.JSX.Element {
  const { lite } = useMotionConfig();

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['#0F1A33', colors.bgDeep, '#060A14']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={styles.fill}
      />
      {!lite && (
        <>
          <View pointerEvents="none" style={styles.goldOrb} />
          <View pointerEvents="none" style={styles.emeraldOrb} />
        </>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgDeep },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  goldOrb: {
    position: 'absolute',
    top: -90,
    right: -80,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(232, 184, 74, 0.08)',
  },
  emeraldOrb: {
    position: 'absolute',
    bottom: -110,
    left: -90,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(47, 211, 154, 0.06)',
  },
});
