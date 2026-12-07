/** Hand (spec §9.7): spring arc fan, playable lift+glow, drag-up-to-play, invalid shake. */

import React, { useEffect, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import type { Card } from '@onecard/engine';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import type { PlayerView } from '@onecard/protocol';
import PlayingCard, { powerHintFor } from '../../ui/components/PlayingCard';
import { useMotionConfig } from '../../ui/motion/useMotion';
import { haptics } from '../../haptics/haptics';
import * as sounds from '../../audio/SoundManager';

export interface HandProps {
  view: PlayerView;
  fourColor: boolean;
  powerHints: boolean;
  largeCards: boolean;
  playStyle: 'tap' | 'drag' | 'both';
  tapToConfirm: boolean;
  isMyTurn: boolean;
  onPlay: (card: Card) => void;
  onInvalidTap?: (card: Card) => void;
}

/** Suit, then rank ordering (§9.7 auto-sort). */
const SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3 } as const;
const RANK_ORDER = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
const DRAG_PLAY_THRESHOLD_Y = -85;

interface AnimatedHandCardProps {
  card: Card;
  index: number;
  cardWidth: number;
  baseRotation: number;
  baseLift: number;
  isPlayable: boolean;
  dimmed: boolean;
  needsConfirm: boolean;
  fourColor: boolean;
  powerHint: ReturnType<typeof powerHintFor>;
  canTap: boolean;
  canDrag: boolean;
  isMyTurn: boolean;
  onTapPlay: () => void;
  onInvalid: () => void;
  onDragPlay: () => void;
}

const AnimatedHandCard = React.memo(function AnimatedHandCard({
  card,
  index,
  cardWidth,
  baseRotation,
  baseLift,
  isPlayable,
  dimmed,
  needsConfirm,
  fourColor,
  powerHint,
  canTap,
  canDrag,
  isMyTurn,
  onTapPlay,
  onInvalid,
  onDragPlay,
}: AnimatedHandCardProps): React.JSX.Element {
  const { t } = useTranslation();
  const { reduced, cardSpring, bounceSpring } = useMotionConfig();

  const targetY = baseLift + (isPlayable ? -12 : 0) + (needsConfirm ? -26 : 0);
  const targetScale = needsConfirm ? 1.07 : 1;

  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const shakeX = useSharedValue(0);
  const liftY = useSharedValue(targetY);
  const scale = useSharedValue(targetScale);
  const rot = useSharedValue(baseRotation);
  const tilt = useSharedValue(0);
  const dragging = useSharedValue(false);

  useEffect(() => {
    if (reduced) {
      liftY.value = targetY;
      scale.value = targetScale;
      rot.value = baseRotation;
      return;
    }
    liftY.value = withSpring(targetY, cardSpring);
    scale.value = withSpring(targetScale, bounceSpring);
    rot.value = withSpring(baseRotation, cardSpring);
  }, [targetY, targetScale, baseRotation, reduced, cardSpring, bounceSpring, liftY, scale, rot]);

  const triggerShake = (): void => {
    if (reduced) return;
    shakeX.value = withSequence(
      withTiming(-7, { duration: 40 }),
      withTiming(7, { duration: 48 }),
      withTiming(-5, { duration: 44 }),
      withTiming(5, { duration: 44 }),
      withTiming(0, { duration: 40 }),
    );
  };

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(canDrag && isPlayable)
        .runOnJS(true)
        .activeOffsetY([-14, 14])
        .failOffsetX([-18, 18])
        .onStart(() => {
          dragging.value = true;
          scale.value = reduced ? 1.06 : withSpring(1.06, cardSpring);
        })
        .onUpdate((e) => {
          dragX.value = e.translationX;
          dragY.value = Math.min(24, e.translationY);
          tilt.value = Math.max(-10, Math.min(10, e.velocityX / 120));
        })
        .onEnd((e) => {
          dragging.value = false;
          if (e.translationY <= DRAG_PLAY_THRESHOLD_Y) {
            onDragPlay();
          }
          dragX.value = reduced ? 0 : withSpring(0, cardSpring);
          dragY.value = reduced ? 0 : withSpring(0, cardSpring);
          tilt.value = reduced ? 0 : withSpring(0, cardSpring);
          scale.value = reduced ? targetScale : withSpring(targetScale, cardSpring);
        })
        .onFinalize(() => {
          dragging.value = false;
        }),
    [canDrag, isPlayable, reduced, cardSpring, targetScale, dragX, dragY, tilt, scale, dragging, onDragPlay],
  );

  const animStyle = useAnimatedStyle(() => ({
    zIndex: dragging.value ? 50 : index + 1,
    transform: [
      { translateX: dragX.value + shakeX.value },
      { translateY: liftY.value + dragY.value },
      { rotate: `${rot.value + tilt.value}deg` },
      { scale: scale.value },
    ],
  }));

  const entering = reduced ? undefined : FadeInDown.delay(Math.min(index, 8) * 28).springify();

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View
        entering={entering}
        layout={reduced ? undefined : LinearTransition.springify().damping(18)}
        style={[styles.cardWrap, { width: cardWidth }, animStyle]}
      >
        <Pressable
          onPress={() => {
            if (!canTap) return;
            if (!isPlayable) {
              if (isMyTurn) {
                triggerShake();
                haptics.error();
                onInvalid();
              }
              return;
            }
            onTapPlay();
          }}
          accessibilityLabel={`${card.rank} of ${card.suit}${isPlayable ? ', playable' : ''}`}
        >
          <PlayingCard
            card={card}
            width={cardWidth}
            fourColor={fourColor}
            playable={isPlayable}
            dimmed={dimmed}
            selected={needsConfirm}
            powerHint={powerHint}
          />
          {needsConfirm && (
            <View style={styles.confirm}>
              <Text style={styles.confirmText}>{t('common.play')}</Text>
            </View>
          )}
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
});

export default function Hand({
  view,
  fourColor,
  powerHints,
  largeCards,
  playStyle,
  tapToConfirm,
  isMyTurn,
  onPlay,
  onInvalidTap,
}: HandProps): React.JSX.Element {
  const { t } = useTranslation();
  const [sorted, setSorted] = React.useState(false);
  const [confirming, setConfirming] = React.useState<string | null>(null);

  const cards = useMemo(() => {
    const hand = view.you.hand;
    if (!sorted) return hand;
    return [...hand].sort((a, b) => {
      const suitDelta = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
      if (suitDelta !== 0) return suitDelta;
      return RANK_ORDER.indexOf(a.rank) - RANK_ORDER.indexOf(b.rank);
    });
  }, [sorted, view.you.hand]);

  const playable = new Set(view.you.playableCardIds);
  const cardWidth = largeCards ? 104 : 92;
  const midIndex = (cards.length - 1) / 2;

  return (
    <View style={styles.root}>
      <View style={styles.toolbar}>
        <Pressable
          onPress={() => {
            haptics.selection();
            setSorted((value) => !value);
          }}
          accessibilityRole="button"
          accessibilityLabel={sorted ? t('table.keepOrder') : t('table.sort')}
          style={styles.sortButton}
        >
          <Text style={styles.sortLabel}>⇅ {sorted ? t('table.sort') : t('table.keepOrder')}</Text>
        </Pressable>
        <Text style={styles.count} allowFontScaling={false}>
          {view.you.hand.length}
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.fan, { paddingHorizontal: spacing.xl }]}
      >
        {cards.map((card, index) => {
          const isPlayable = isMyTurn && playable.has(card.id);
          const dimmed = isMyTurn && !isPlayable;
          const offset = (index - midIndex) / Math.max(1, cards.length - 1);
          const rotation = offset * 6; // ±3° spread (§9.7)
          const lift = -Math.abs(offset) * 18;
          const needsConfirm = tapToConfirm && confirming === card.id;

          return (
            <AnimatedHandCard
              key={card.id}
              card={card}
              index={index}
              cardWidth={cardWidth}
              baseRotation={rotation}
              baseLift={lift}
              isPlayable={isPlayable}
              dimmed={dimmed}
              needsConfirm={needsConfirm}
              fourColor={fourColor}
              powerHint={powerHints ? powerHintFor(card, view.variant) : null}
              canTap={playStyle !== 'drag'}
              canDrag={playStyle !== 'tap'}
              isMyTurn={isMyTurn}
              onTapPlay={() => {
                if (tapToConfirm && !needsConfirm) {
                  setConfirming(card.id);
                  haptics.selection();
                  return;
                }
                setConfirming(null);
                haptics.buttonTap();
                sounds.play('card_play');
                onPlay(card);
              }}
              onInvalid={() => onInvalidTap?.(card)}
              onDragPlay={() => {
                setConfirming(null);
                haptics.buttonTap();
                sounds.play('card_play');
                onPlay(card);
              }}
            />
          );
        })}
      </ScrollView>
      <Text style={styles.hintText}>
        {isMyTurn
          ? view.yourTurn.canPlay
            ? t('table.yourMove')
            : view.yourTurn.canDraw
              ? t('table.tapDrawPile')
              : t('table.pass')
          : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { minHeight: 196 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  sortButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  sortLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  count: { color: colors.textMuted, fontSize: 12, minWidth: 16, textAlign: 'center' },
  fan: { alignItems: 'flex-end', paddingTop: spacing.lg },
  cardWrap: { marginRight: -spacing.xs, paddingBottom: spacing.md },
  confirm: { position: 'absolute', bottom: -6, left: 0, right: 0, alignItems: 'center' },
  confirmText: {
    color: colors.textOnGold,
    backgroundColor: colors.gold,
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 999,
    fontWeight: '700',
    fontSize: 12,
  },
  hintText: { textAlign: 'center', color: colors.textSecondary, minHeight: 18 },
});
