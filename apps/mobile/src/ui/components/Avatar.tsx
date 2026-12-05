/** Avatar (spec §9.6.5): circular, pulsing gold turn halo, status dot, optional frame cosmetic. */

import type React from 'react';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '../../theme/colors';
import { fontFamilies } from '../../theme/typography';
import type { AvatarFrameId } from '../../services/storage';
import { useMotionConfig } from '../motion/useMotion';

export interface AvatarProps {
  name: string;
  avatarId?: string;
  size?: number;
  /** Animated gold pulse ring when it is this player's turn. */
  isTurn?: boolean;
  status?: 'connected' | 'disconnected' | 'bot';
  frame?: AvatarFrameId;
}

const STATUS_COLOR = {
  connected: colors.emerald,
  disconnected: colors.textMuted,
  bot: colors.sky,
} as const;

const FRAME_STYLE: Record<AvatarFrameId, { borderColor: string; shadowColor: string } | null> = {
  none: null,
  gold: { borderColor: colors.gold, shadowColor: colors.gold },
  emerald: { borderColor: colors.emerald, shadowColor: colors.emerald },
  royal: { borderColor: '#9C6CF0', shadowColor: '#9C6CF0' },
};

/** The 12 original avatars are initial-letter tiles with per-avatar colors. */
const AVATAR_COLORS = [
  '#2FD39A',
  '#5AA9FF',
  '#FFB43A',
  '#FF5C70',
  '#B98A2B',
  '#7C6CF0',
  '#38B8A4',
  '#E8814A',
  '#5C8AD8',
  '#C94F8C',
  '#8AA34A',
  '#946BC0',
];

export default function Avatar({
  name,
  avatarId,
  size = 44,
  isTurn = false,
  status,
  frame = 'none',
}: AvatarProps): React.JSX.Element {
  const { reduced } = useMotionConfig();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (!isTurn || reduced) {
      pulse.value = 0;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 850, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 850, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [isTurn, reduced, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.14 }],
    opacity: isTurn ? 0.85 - pulse.value * 0.55 : 0,
  }));

  const letter = (name?.trim()?.[0] ?? '?').toUpperCase();
  const colorIndex = avatarId ? Number(avatarId.replace(/\D/g, '')) % 12 || 0 : 0;
  const background = AVATAR_COLORS[colorIndex] ?? colors.bgRaised;
  const frameStyle = FRAME_STYLE[frame];

  return (
    <View style={{ width: size, height: size }}>
      {isTurn && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pulseHalo,
            {
              top: -4,
              left: -4,
              right: -4,
              bottom: -4,
              borderRadius: (size + 8) / 2,
            },
            pulseStyle,
          ]}
        />
      )}
      {frameStyle && (
        <View
          pointerEvents="none"
          style={[
            styles.frameRing,
            {
              top: -3,
              left: -3,
              right: -3,
              bottom: -3,
              borderRadius: (size + 6) / 2,
              borderColor: frameStyle.borderColor,
              shadowColor: frameStyle.shadowColor,
            },
          ]}
        />
      )}
      <View
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: background },
          isTurn && styles.turnRing,
        ]}
      >
        <Text style={[styles.letter, { fontSize: size * 0.42 }]} allowFontScaling={false}>
          {letter}
        </Text>
      </View>
      {status && (
        <View
          style={[
            styles.dot,
            { width: size * 0.24, height: size * 0.24, borderRadius: size * 0.12, backgroundColor: STATUS_COLOR[status] },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  pulseHalo: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: colors.gold,
    shadowColor: colors.gold,
    shadowOpacity: 0.75,
    shadowRadius: 8,
  },
  frameRing: {
    position: 'absolute',
    borderWidth: 2,
    shadowOpacity: 0.55,
    shadowRadius: 5,
  },
  turnRing: { borderColor: colors.gold, shadowColor: colors.gold, shadowOpacity: 0.7, shadowRadius: 6 },
  letter: { color: '#0A1020', fontFamily: fontFamilies.bodyBold },
  dot: { position: 'absolute', right: -1, bottom: -1, borderWidth: 2, borderColor: colors.bgDeep },
});
