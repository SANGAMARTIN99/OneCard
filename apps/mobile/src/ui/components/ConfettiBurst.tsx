/** ConfettiBurst (spec §9.6.15): gold and suit-colored Reanimated particle celebration. */

import type React from 'react';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '../../theme/colors';
import { useMotionConfig } from '../motion/useMotion';

interface ParticleSpec {
  id: number;
  dx: number;
  peakY: number;
  dropY: number;
  rot: number;
  size: number;
  delay: number;
  color: string;
  shape: 'circle' | 'diamond' | 'rect';
}

const PALETTE = [colors.gold, colors.goldSoft, colors.emerald, colors.ruby, colors.sky] as const;

const PARTICLES: readonly ParticleSpec[] = Array.from({ length: 24 }, (_, i) => {
  const angle = ((i / 24) * Math.PI * 2) + (i % 3) * 0.15;
  const spread = 60 + (i % 5) * 28;
  return {
    id: i,
    dx: Math.cos(angle) * spread,
    peakY: -90 - (i % 4) * 34,
    dropY: 160 + (i % 5) * 32,
    rot: (i % 2 === 0 ? 1 : -1) * (180 + i * 25),
    size: 6 + (i % 3) * 2.5,
    delay: (i % 6) * 35,
    color: PALETTE[i % PALETTE.length]!,
    shape: i % 3 === 0 ? 'circle' : i % 3 === 1 ? 'diamond' : 'rect',
  };
});

function ConfettiParticle({ spec, trigger }: { spec: ParticleSpec; trigger: number }): React.JSX.Element {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = 0;
    progress.value = withDelay(
      spec.delay,
      withTiming(1, { duration: 1350, easing: Easing.out(Easing.quad) }),
    );
  }, [trigger, spec.delay, progress]);

  const animStyle = useAnimatedStyle(() => {
    const t = progress.value;
    const x = spec.dx * t;
    // Parabolic arc: shoot up first, then fall under gravity.
    const y = t < 0.35 ? spec.peakY * (t / 0.35) : spec.peakY + (spec.dropY - spec.peakY) * ((t - 0.35) / 0.65);
    const opacity = t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28);
    const baseRot = spec.shape === 'diamond' ? 45 : 0;
    return {
      opacity,
      transform: [
        { translateX: x },
        { translateY: y },
        { rotate: `${baseRot + spec.rot * t}deg` },
        { scale: 0.6 + (1 - Math.abs(t - 0.3)) * 0.5 },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        styles.particle,
        {
          width: spec.size,
          height: spec.shape === 'rect' ? spec.size * 1.5 : spec.size,
          borderRadius: spec.shape === 'circle' ? spec.size / 2 : 2,
          backgroundColor: spec.color,
        },
        animStyle,
      ]}
    />
  );
}

export interface ConfettiBurstProps {
  active: boolean;
  trigger?: number;
}

export default function ConfettiBurst({ active, trigger = 1 }: ConfettiBurstProps): React.JSX.Element | null {
  const { lite } = useMotionConfig();
  if (!active || lite) return null;

  return (
    <View pointerEvents="none" style={styles.container}>
      {PARTICLES.map((spec) => (
        <ConfettiParticle key={spec.id} spec={spec} trigger={trigger} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: '38%',
    left: '50%',
    width: 1,
    height: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 40,
  },
  particle: {
    position: 'absolute',
  },
});
