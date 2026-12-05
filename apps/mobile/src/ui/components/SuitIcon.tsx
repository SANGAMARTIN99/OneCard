/**
 * Suit icons (spec §9.8): custom SVG, optically balanced, slightly rounded.
 * Classic two-color by default; four-color mode is an accessibility toggle.
 */

import React from 'react';
import Svg, { Circle, Path, Polygon } from 'react-native-svg';
import type { Suit } from '@onecard/engine';
import { colors } from '../../theme/colors';

export interface SuitIconProps {
  suit: Suit;
  size?: number;
  /** Four-color accessibility mode (settings). */
  fourColor?: boolean;
  color?: string;
}

export const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };

export function suitColor(suit: Suit, fourColor: boolean): string {
  if (fourColor) return colors.suit4[suit];
  return suit === 'H' || suit === 'D' ? colors.suitRed : colors.suitBlack;
}

const SuitIcon = React.memo(function SuitIcon({
  suit,
  size = 24,
  fourColor = false,
  color,
}: SuitIconProps): React.JSX.Element {
  const fill = color ?? suitColor(suit, fourColor);
  const s = size;
  const common = { fill, stroke: fill };
  return (
    <Svg width={s} height={s} viewBox="0 0 24 24" accessibilityLabel={suit}>
      {suit === 'S' && <Path d="M12 2 C 9 7, 3 10, 3 14.5 C 3 17, 5 18.5, 7.5 18.5 C 8.8 18.5, 10 18, 10.6 17.2 C 10.3 19, 9.4 20.4, 8 21 L 16 21 C 14.6 20.4, 13.7 19, 13.4 17.2 C 14 18, 15.2 18.5, 16.5 18.5 C 19 18.5, 21 17, 21 14.5 C 21 10, 15 7, 12 2 Z" {...common} />}
      {suit === 'H' && <Path d="M12 21 C 7 16.5, 2.5 13, 2.5 8.8 C 2.5 5.9, 4.8 4, 7.2 4 C 9 4, 10.8 5, 12 6.7 C 13.2 5, 15 4, 16.8 4 C 19.2 4, 21.5 5.9, 21.5 8.8 C 21.5 13, 17 16.5, 12 21 Z" {...common} />}
      {suit === 'D' && <Polygon points="12,2 19,12 12,22 5,12" {...common} />}
      {suit === 'C' && (
        <>
          <Circle cx={6} cy={13} r={4.6} {...common} />
          <Circle cx={18} cy={13} r={4.6} {...common} />
          <Circle cx={12} cy={7.5} r={4.6} {...common} />
          <Path d="M11 6 L 13 6 L 14.5 21 L 9.5 21 Z" {...common} />
        </>
      )}
    </Svg>
  );
});

export default SuitIcon;
