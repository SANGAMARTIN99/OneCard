/**
 * PlayingCard (spec §9.8): the heart of the app.
 * Supports two card deck styles:
 * - 'artisan': bespoke vector cards from one-card art package (Fraunces vector glyphs,
 *   original J/Q/K gold crest art, Ace sunbursts, Switch power badges)
 * - 'lounge': lightweight native card face
 * Memoized leaf: no re-render when unrelated state changes.
 */

import React, { useMemo } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import Svg, { Path, Polygon, SvgXml, Text as SvgText } from 'react-native-svg';
import type { Card, Rank, Suit } from '@onecard/engine';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';
import { fontFamilies } from '../../theme/typography';
import { useSettings, type CardStyle } from '../../services/storage';
import {
  buildFaceSvg,
  RANK_NAMES,
  SUIT_NAMES,
  type ArtisanPowerHint,
  type SuitMode,
} from '../cards/index';
import { suitColor, SUIT_SYMBOL } from './SuitIcon';

export type PowerHint = 'skip' | 'reverse' | 'draw' | 'wild' | 'question';

export const POWER_HINT_GLYPH: Record<PowerHint, string> = {
  skip: '⏭',
  reverse: '⇄',
  draw: '+',
  wild: '✦',
  question: '?',
};

/** Power hint for a card (Switch §5.5; C8's wild is the 8). */
export function powerHintFor(card: Card, variant: 'crazy8' | 'switch'): PowerHint | null {
  if (variant === 'crazy8') return card.rank === '8' ? 'wild' : null;
  switch (card.rank) {
    case '2':
    case '3':
      return 'draw';
    case 'A':
      return 'wild';
    case 'J':
      return 'skip';
    case 'K':
      return 'reverse';
    case 'Q':
    case '8':
      return 'question';
    default:
      return null;
  }
}

function toArtisanHint(hint: PowerHint | null, rank: Rank): ArtisanPowerHint | null {
  if (!hint) return null;
  if (hint === 'draw') return rank === '3' ? 'draw3' : 'draw2';
  return hint;
}

const artisanSvgCache = new Map<string, string>();
function getArtisanFaceXml(rank: Rank, suit: Suit, suitMode: SuitMode, hint: ArtisanPowerHint | null): string {
  const key = `${rank}${suit}|${suitMode}|${hint ?? ''}`;
  let xml = artisanSvgCache.get(key);
  if (!xml) {
    xml = buildFaceSvg(rank, suit, {
      suitMode,
      powerHint: hint,
      idPrefix: `${rank}${suit}${suitMode[0]}${hint ?? ''}`,
    });
    artisanSvgCache.set(key, xml);
  }
  return xml;
}

const PIP_POSITIONS: Record<string, Array<[number, number]>> = {
  '2': [[0.5, 0.22], [0.5, 0.78]],
  '3': [[0.5, 0.22], [0.5, 0.5], [0.5, 0.78]],
  '4': [[0.3, 0.22], [0.7, 0.22], [0.3, 0.78], [0.7, 0.78]],
  '5': [[0.3, 0.22], [0.7, 0.22], [0.5, 0.5], [0.3, 0.78], [0.7, 0.78]],
  '6': [[0.3, 0.22], [0.7, 0.22], [0.3, 0.5], [0.7, 0.5], [0.3, 0.78], [0.7, 0.78]],
  '7': [[0.3, 0.22], [0.7, 0.22], [0.5, 0.36], [0.3, 0.5], [0.7, 0.5], [0.3, 0.78], [0.7, 0.78]],
  '8': [[0.3, 0.22], [0.7, 0.22], [0.5, 0.36], [0.3, 0.5], [0.7, 0.5], [0.5, 0.64], [0.3, 0.78], [0.7, 0.78]],
  '9': [[0.3, 0.2], [0.7, 0.2], [0.3, 0.4], [0.7, 0.4], [0.5, 0.5], [0.3, 0.6], [0.7, 0.6], [0.3, 0.8], [0.7, 0.8]],
  '10': [[0.3, 0.2], [0.7, 0.2], [0.5, 0.3], [0.3, 0.4], [0.7, 0.4], [0.3, 0.6], [0.7, 0.6], [0.5, 0.7], [0.3, 0.8], [0.7, 0.8]],
};

function MiniPip({ suit, fourColor, size }: { suit: Suit; fourColor: boolean; size: number }): React.JSX.Element {
  const fill = suitColor(suit, fourColor);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {suit === 'S' && <Path d="M12 2 C 9 7, 3 10, 3 14.5 C 3 17, 5 18.5, 7.5 18.5 C 8.8 18.5, 10 18, 10.6 17.2 C 10.3 19, 9.4 20.4, 8 21 L 16 21 C 14.6 20.4, 13.7 19, 13.4 17.2 C 14 18, 15.2 18.5, 16.5 18.5 C 19 18.5, 21 17, 21 14.5 C 21 10, 15 7, 12 2 Z" fill={fill} />}
      {suit === 'H' && <Path d="M12 21 C 7 16.5, 2.5 13, 2.5 8.8 C 2.5 5.9, 4.8 4, 7.2 4 C 9 4, 10.8 5, 12 6.7 C 13.2 5, 15 4, 16.8 4 C 19.2 4, 21.5 5.9, 21.5 8.8 C 21.5 13, 17 16.5, 12 21 Z" fill={fill} />}
      {suit === 'D' && <Polygon points="12,2 19,12 12,22 5,12" fill={fill} />}
      {suit === 'C' && (
        <>
          <Path d="M11 6 L 13 6 L 14.5 21 L 9.5 21 Z" fill={fill} />
          <Polygon points="12,3 17,12 12,21 7,12" fill={fill} />
          <Polygon points="5,8 12,12 5,17 2,12" fill={fill} />
          <Polygon points="19,8 22,12 19,17 12,12" fill={fill} />
        </>
      )}
    </Svg>
  );
}

/** Original crowned-crest emblem for J/Q/K (gold line art, §9.8). */
function Crest({ rank, size }: { rank: Rank; size: number }): React.JSX.Element {
  const gold = colors.goldDeep;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path d="M32 6 L 58 22 L 58 44 L 32 58 L 6 44 L 6 22 Z" fill="none" stroke={gold} strokeWidth={2} />
      <Path d="M32 12 L 52 24 L 52 42 L 32 52 L 12 42 L 12 24 Z" fill="none" stroke={gold} strokeWidth={1} />
      <Path d="M20 14 C 22 10, 26 8, 26 12 C 26 15, 23 16, 21 18 M44 14 C 42 10, 38 8, 38 12 C 38 15, 41 16, 43 18" fill="none" stroke={gold} strokeWidth={1.5} />
      <Path d="M26 40 C 26 32, 24 26, 32 24 C 40 26, 38 32, 38 40 L 40 42 L 24 42 Z" fill={colors.goldSoft} stroke={gold} strokeWidth={1.5} />
      <SvgText x={32} y={34} textAnchor="middle" fill="#1A1405" fontSize={13} fontFamily={fontFamilies.display} fontWeight="700">
        {rank}
      </SvgText>
    </Svg>
  );
}

export interface PlayingCardProps {
  card: Card;
  /** Card width; height derives from the 5:7 aspect (§9.7). */
  width: number;
  fourColor?: boolean;
  /** Glow + lift cue for playable cards (§9.7). */
  playable?: boolean;
  /** Dim cue for unplayable cards (§9.7). */
  dimmed?: boolean;
  selected?: boolean;
  /** Small gold corner glyph for power cards (§9.8, settings toggle). */
  powerHint?: PowerHint | null;
  /** Optional override for the deck artwork style ('artisan' | 'lounge'). */
  cardStyle?: CardStyle;
  onPress?: () => void;
}

const PlayingCard = React.memo(function PlayingCard({
  card,
  width,
  fourColor = false,
  playable = false,
  dimmed = false,
  selected = false,
  powerHint = null,
  cardStyle,
  onPress,
}: PlayingCardProps): React.JSX.Element {
  const configuredStyle = useSettings((s) => s.cardStyle);
  const effectiveStyle = cardStyle ?? configuredStyle;
  const height = Math.round(width * 1.4);
  const radius = Math.max(8, Math.round(width * (radii.card / 100)));
  const suitMode: SuitMode = fourColor ? 'fourColor' : 'classic';
  const artisanHint = toArtisanHint(powerHint, card.rank);
  const artisanXml = useMemo(
    () => (effectiveStyle === 'artisan' ? getArtisanFaceXml(card.rank, card.suit, suitMode, artisanHint) : ''),
    [effectiveStyle, card.rank, card.suit, suitMode, artisanHint],
  );

  const label = `${RANK_NAMES[card.rank]} of ${SUIT_NAMES[card.suit]}${playable ? ', playable' : ''}`;

  if (effectiveStyle === 'artisan') {
    return (
      <View
        style={[
          styles.artisanWrap,
          {
            width,
            height,
            borderRadius: radius,
            borderColor: selected ? colors.gold : 'transparent',
            borderWidth: selected ? 1.5 : 0,
            shadowRadius: playable || selected ? 8 : 3,
            shadowOpacity: playable || selected ? 0.5 : 0.32,
          },
        ]}
        accessibilityLabel={label}
        accessibilityRole={onPress ? 'button' : 'image'}
        onTouchEnd={onPress}
      >
        <SvgXml xml={artisanXml} width={width} height={height} />
        {playable && <View style={[styles.playableGlow, { borderRadius: radius }]} pointerEvents="none" />}
        {dimmed && <View style={[styles.artisanDim, { borderRadius: radius }]} pointerEvents="none" />}
      </View>
    );
  }

  const corner = Math.max(10, Math.round(width * 0.2));
  const pipSize = Math.round(width * 0.16);
  const isFace = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';
  const isAce = card.rank === 'A';
  const suit = suitColor(card.suit, fourColor);

  return (
    <View
      style={[
        styles.card,
        {
          width,
          height,
          borderRadius: radius,
          opacity: dimmed ? 0.55 : 1,
          borderColor: selected ? colors.gold : colors.cardEdge,
          shadowRadius: playable || selected ? 8 : 3,
          shadowOpacity: playable || selected ? 0.5 : 0.32,
        },
      ]}
      accessibilityLabel={label}
      accessibilityRole={onPress ? 'button' : undefined}
      onTouchEnd={onPress}
    >
      <View style={styles.gloss} pointerEvents="none" />
      <View style={[styles.corner, { top: 2, left: 3 }]}>
        <Text style={[styles.rank, { fontSize: corner, color: suit }]} allowFontScaling={false}>
          {card.rank}
        </Text>
        <Text style={[styles.suitChar, { fontSize: corner * 0.95, color: suit }]} allowFontScaling={false}>
          {SUIT_SYMBOL[card.suit]}
        </Text>
      </View>
      <View style={[styles.corner, { bottom: 2, right: 3, transform: [{ rotate: '180deg' }] }]}>
        <Text style={[styles.rank, { fontSize: corner, color: suit }]} allowFontScaling={false}>
          {card.rank}
        </Text>
        <Text style={[styles.suitChar, { fontSize: corner * 0.95, color: suit }]} allowFontScaling={false}>
          {SUIT_SYMBOL[card.suit]}
        </Text>
      </View>
      <View style={styles.center} pointerEvents="none">
        {isFace && <Crest rank={card.rank} size={Math.round(width * 0.52)} />}
        {isAce && (
          <Text style={[styles.ace, { fontSize: width * 0.46, color: suit }]} allowFontScaling={false}>
            {SUIT_SYMBOL[card.suit]}
          </Text>
        )}
        {!isFace && !isAce && (
          <View style={[styles.pips, { width: width * 0.46, height: height * 0.52 }]}>
            {(PIP_POSITIONS[card.rank] ?? []).map((_, index) => (
              <MiniPip key={index} suit={card.suit} fourColor={fourColor} size={pipSize} />
            ))}
          </View>
        )}
      </View>
      {playable && <View style={[styles.playableGlow, { borderRadius: radius }]} pointerEvents="none" />}
      {powerHint !== null && (
        <View style={styles.hint} pointerEvents="none">
          <Text style={styles.hintText} allowFontScaling={false}>
            {POWER_HINT_GLYPH[powerHint]}
          </Text>
        </View>
      )}
    </View>
  );
});

export default PlayingCard;

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.cardFace,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    elevation: 0, // spec §9.4: no Android elevation
  },
  artisanWrap: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    elevation: 0,
    overflow: 'hidden',
  },
  artisanDim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bgDeep,
    opacity: 0.45,
  },
  gloss: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)', // glossy stock (§9.8)
    borderBottomRightRadius: 90,
  },
  corner: { position: 'absolute', alignItems: 'center' },
  rank: { fontFamily: fontFamilies.displayBold },
  suitChar: { fontFamily: fontFamilies.display, lineHeight: undefined },
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ace: { fontFamily: fontFamilies.display, fontWeight: '600', textAlign: 'center' },
  pips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' },
  playableGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.gold,
    shadowColor: colors.gold,
    shadowOpacity: 0.6,
    shadowRadius: 6,
  },
  hint: { position: 'absolute', top: 2, right: 4 },
  hintText: { color: colors.gold, fontSize: 11, fontWeight: '700' },
});
