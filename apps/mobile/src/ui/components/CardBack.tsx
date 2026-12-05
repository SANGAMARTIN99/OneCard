/**
 * CardBack (spec §9.8):
 * Supports both Lounge geometric backs ('classic', 'royal', 'safari')
 * and Artisan vector backs ('kente', 'lattice', 'ruby') from onecard-cards.
 */

import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Path, SvgXml } from 'react-native-svg';
import { colors } from '../../theme/colors';
import { useSettings, type CardBackId } from '../../services/storage';
import { buildBackSvg, type ArtisanBackDesign } from '../cards/index';

export interface CardBackProps {
  width: number;
  /** Cosmetic card-back id; defaults to the player's equipped card back. */
  design?: CardBackId;
}

const LOUNGE_BACK_COLORS: Record<'classic' | 'royal' | 'safari', { base: string; accent: string }> = {
  classic: { base: colors.bgSurface, accent: colors.gold },
  royal: { base: '#1A2340', accent: colors.goldSoft },
  safari: { base: '#173B2E', accent: colors.gold },
};

const artisanBackCache = new Map<ArtisanBackDesign, string>();
function getArtisanBackXml(design: ArtisanBackDesign): string {
  let xml = artisanBackCache.get(design);
  if (!xml) {
    xml = buildBackSvg(design);
    artisanBackCache.set(design, xml);
  }
  return xml;
}

function isArtisanBack(design: CardBackId): design is ArtisanBackDesign {
  return design === 'kente' || design === 'lattice' || design === 'ruby';
}

const CardBack = React.memo(function CardBack({ width, design }: CardBackProps): React.JSX.Element {
  const equipped = useSettings((s) => s.equippedCardBack);
  const activeDesign = design ?? equipped;
  const height = Math.round(width * 1.4);
  const artisanXml = useMemo(
    () => (isArtisanBack(activeDesign) ? getArtisanBackXml(activeDesign) : ''),
    [activeDesign],
  );

  if (isArtisanBack(activeDesign)) {
    return (
      <View
        style={[
          styles.artisanWrap,
          { width, height, borderRadius: Math.max(8, Math.round(width * 0.12)) },
        ]}
        accessibilityLabel="Face-down card"
        accessibilityRole="image"
      >
        <SvgXml xml={artisanXml} width={width} height={height} />
      </View>
    );
  }

  const palette = LOUNGE_BACK_COLORS[activeDesign];
  const diamond = width * 0.5;
  return (
    <View
      style={[
        styles.back,
        {
          width,
          height,
          borderRadius: Math.max(8, width * 0.12),
          backgroundColor: palette.base,
          borderColor: palette.accent,
        },
      ]}
      accessibilityLabel="Face-down card"
      accessibilityRole="image"
    >
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Woven diamond lattice (Kente-inspired, abstract, §9.8). */}
        {Array.from({ length: 4 }, (_, row) =>
          Array.from({ length: 3 }, (_, col) => {
            const cx = (col + (row % 2 === 0 ? 0.5 : 1)) * (width / 3.4);
            const cy = (row + 0.5) * (height / 4);
            const d = diamond / 2.2;
            return (
              <Path
                key={`${row}-${col}`}
                d={`M ${cx} ${cy - d} L ${cx + d} ${cy} L ${cx} ${cy + d} L ${cx - d} ${cy} Z`}
                fill="none"
                stroke={palette.accent}
                strokeWidth={1.2}
                opacity={0.85}
              />
            );
          }),
        )}
      </Svg>
      <View style={[styles.ring, { borderColor: palette.accent }]} />
    </View>
  );
});

export default CardBack;

const styles = StyleSheet.create({
  artisanWrap: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 3,
    shadowOpacity: 0.32,
    overflow: 'hidden',
  },
  back: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 3,
    shadowOpacity: 0.32,
  },
  ring: {
    position: 'absolute',
    inset: 4,
    borderWidth: 1,
    borderRadius: 8,
    opacity: 0.5,
  },
});
