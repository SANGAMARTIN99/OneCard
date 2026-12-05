/** TurnTimerRing (spec §9.6.7): SVG arc around the avatar, color phases. */

import type React from 'react';
import Svg, { Circle } from 'react-native-svg';
import { colors } from '../../theme/colors';

export interface TurnTimerRingProps {
  /** 0..1 remaining fraction. */
  progress: number;
  size?: number;
  strokeWidth?: number;
}

/** Emerald → amber → ruby as time runs out (§9.6.7). */
function ringColor(progress: number): string {
  if (progress > 0.5) return colors.emerald;
  if (progress > 0.25) return colors.amber;
  return colors.ruby;
}

export default function TurnTimerRing({ progress, size = 48, strokeWidth = 3 }: TurnTimerRingProps): React.JSX.Element {
  const clamped = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const stroke = ringColor(clamped);
  return (
    <Svg width={size} height={size} style={{ position: 'absolute' }}>
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke="rgba(255,255,255,0.12)"
        strokeWidth={strokeWidth}
        fill="none"
      />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke={stroke}
        strokeWidth={strokeWidth}
        fill="none"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - clamped)}
        strokeLinecap="round"
        rotation={-90}
        origin={`${size / 2}, ${size / 2}`}
      />
    </Svg>
  );
}
