/** OpponentSeat (spec §9.6.6): avatar, name, card count, mini fan, status, animated emote bubble. */

import type React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn, ZoomOut } from 'react-native-reanimated';
import type { PlayerView } from '@onecard/protocol';
import { useGameStore } from '../../game/gameStore';
import { colors } from '../../theme/colors';
import { radii, spacing } from '../../theme/spacing';
import { fontFamilies, typeScale } from '../../theme/typography';
import Avatar from '../../ui/components/Avatar';
import CardBack from '../../ui/components/CardBack';
import { useMotionConfig } from '../../ui/motion/useMotion';

export interface OpponentSeatProps {
  player: PlayerView['players'][number];
  isTurn: boolean;
  status?: 'connected' | 'disconnected' | 'bot';
  emote?: string | null;
}

export default function OpponentSeat({ player, isTurn, status, emote }: OpponentSeatProps): React.JSX.Element {
  const { reduced } = useMotionConfig();
  const room = useGameStore((s) => s.room);
  const seat = room?.seats.find((s) => s.playerId === player.id);
  const miniFan = Math.min(5, player.handCount);
  const extraCount = Math.max(0, player.handCount - 5);

  return (
    <View style={[styles.seat, isTurn && styles.seatActive]}>
      <View style={[styles.inner, isTurn && styles.innerActive]}>
        <Avatar name={seat?.name ?? '?'} avatarId={seat?.avatarId} size={40} isTurn={isTurn} status={status} />
        <View style={styles.info}>
          <Text style={[styles.name, isTurn && styles.nameActive]} numberOfLines={1}>
            {seat?.isBot ? '🤖 ' : ''}
            {seat?.name}
          </Text>
          <Text style={styles.count} allowFontScaling={false}>
            {player.handCount === 1 ? '🃏 1' : `${player.handCount}`}
          </Text>
        </View>
        <View style={styles.miniFan}>
          {Array.from({ length: miniFan }, (_, i) => (
            <View
              key={i}
              style={[
                styles.miniBack,
                { marginLeft: i === 0 ? 0 : -10, transform: [{ rotate: `${(i - (miniFan - 1) / 2) * 5}deg` }] },
              ]}
            >
              <CardBack width={16} />
            </View>
          ))}
          {extraCount > 0 && (
            <Text style={styles.extra} allowFontScaling={false}>
              +{extraCount}
            </Text>
          )}
        </View>
      </View>
      {player.calledLast && (
        <Animated.View entering={reduced ? undefined : ZoomIn.springify()} style={styles.badge}>
          <Text style={styles.badgeText}>1</Text>
        </Animated.View>
      )}
      {emote ? (
        <Animated.View
          entering={reduced ? undefined : ZoomIn.springify()}
          exiting={reduced ? undefined : ZoomOut.duration(150)}
          style={styles.emoteBubble}
        >
          <Text style={styles.emoteText}>{emote}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  seat: { marginVertical: spacing.xs, alignSelf: 'center', position: 'relative' },
  seatActive: { shadowColor: colors.gold, shadowOpacity: 0.25, shadowRadius: 10 },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(8, 38, 35, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  innerActive: {
    borderColor: 'rgba(232, 184, 74, 0.55)',
    backgroundColor: 'rgba(17, 27, 48, 0.78)',
  },
  info: { minWidth: 64 },
  name: { ...typeScale.caption, color: colors.textSecondary, maxWidth: 98 },
  nameActive: { color: colors.textPrimary, fontFamily: fontFamilies.bodySemiBold },
  count: { ...typeScale.caption, color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  miniFan: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.xs },
  miniBack: { shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 1 },
  extra: { ...typeScale.caption, color: colors.goldSoft, fontSize: 10, marginLeft: 3, fontWeight: '700' },
  badge: {
    position: 'absolute',
    right: 8,
    top: -4,
    backgroundColor: colors.gold,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  badgeText: { color: colors.textOnGold, fontWeight: '800', fontSize: 11 },
  emoteBubble: {
    position: 'absolute',
    left: 6,
    top: -16,
    backgroundColor: colors.bgRaised,
    borderWidth: 1,
    borderColor: colors.goldDeep,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  emoteText: { fontSize: 12, color: colors.textPrimary, fontWeight: '700' },
});
