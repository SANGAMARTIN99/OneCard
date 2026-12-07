/** The Game Table (spec §9.7) — felt themes, animated piles, rotating direction ring, turn glow, emotes, banners. */

import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import type { Card, Suit } from '@onecard/engine';
import { colors, TABLE_THEMES } from '../../theme/colors';
import { radii, spacing } from '../../theme/spacing';
import { fontFamilies, typeScale } from '../../theme/typography';
import { useGameStore } from '../../game/gameStore';
import {
  recordLocalGameResult,
  useSettings,
  type LocalGameResultSummary,
} from '../../services/storage';
import Hand from './Hand';
import OpponentSeat from './OpponentSeat';
import ResultOverlay from './ResultOverlay';
import Avatar from '../../ui/components/Avatar';
import Banner from '../../ui/components/Banner';
import CardBack from '../../ui/components/CardBack';
import PlayingCard from '../../ui/components/PlayingCard';
import SuitIcon, { SUIT_SYMBOL } from '../../ui/components/SuitIcon';
import SuitPicker from '../../ui/components/SuitPicker';
import TurnTimerRing from '../../ui/components/TurnTimerRing';
import Button from '../../ui/components/Button';
import { useMotionConfig } from '../../ui/motion/useMotion';
import { haptics } from '../../haptics/haptics';
import * as sounds from '../../audio/SoundManager';

const EMOTES = ['👏', '🔥', '😂', '😭', '😎', '🤝', '⏳', 'Haraka!'] as const;
const SWITCH_POWER_RANKS = new Set(['2', '3', 'A', 'J', 'K', 'Q', '8']);

export default function TableScreen({
  onLeave,
  onLobby,
}: {
  onLeave: () => void;
  onLobby?: () => void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { reduced, lite, cardSpring, bounceSpring } = useMotionConfig();
  const view = useGameStore((s) => s.view);
  const room = useGameStore((s) => s.room);
  const playerId = useGameStore((s) => s.playerId);
  const turnTimer = useGameStore((s) => s.turnTimer);
  const statuses = useGameStore((s) => s.playerStatuses);
  const lastReject = useGameStore((s) => s.lastReject);
  const transportStatus = useGameStore((s) => s.transportStatus);
  const emotes = useGameStore((s) => s.emotes);
  const store = useGameStore;
  const settings = useSettings();

  const [wildPending, setWildPending] = useState<string | null>(null);
  const [ringProgress, setRingProgress] = useState(1);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [emoteMenuOpen, setEmoteMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [turnBanner, setTurnBanner] = useState(false);
  const [resultSummary, setResultSummary] = useState<LocalGameResultSummary | null>(null);
  const [emoteClock, setEmoteClock] = useState(() => Date.now());

  const statsRef = useRef({
    cardsPlayed: 0,
    turnsPlayed: 0,
    maxHandSize: 0,
    catchesMade: 0,
    lastPlayedRank: '',
  });
  const recordedGameRef = useRef(false);
  const lastTurnEndedAtRef = useRef(0);

  // Shared values for 60fps UI-thread animations
  const dirAngle = useSharedValue(0);
  const topCardScale = useSharedValue(1);
  const suitScale = useSharedValue(1);
  const drawPulse = useSharedValue(1);
  const penaltyScale = useSharedValue(1);
  const turnGlowOpacity = useSharedValue(0);

  const isMyTurn = view ? view.currentSeat === view.you.seat : false;
  const finished = view?.phase === 'finished';
  const theme = TABLE_THEMES[settings.equippedTableTheme] ?? TABLE_THEMES.emerald;
  const mustDrawOnly = Boolean(isMyTurn && !finished && view && !view.yourTurn.canPlay && view.yourTurn.canDraw);

  // Turn timer ring (server-clock aware, §11).
  useEffect(() => {
    if (!turnTimer) {
      setRingProgress(1);
      return;
    }
    const total = Math.max(1, turnTimer.endsAt - turnTimer.serverNow);
    const tick = (): void => {
      const remaining = turnTimer.endsAt - (Date.now() + store.getState().clockOffsetMs);
      setRingProgress(Math.max(0, Math.min(1, remaining / total)));
    };
    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [turnTimer, store]);

  // Your-turn chime, haptic, bottom emerald glow, and non-spammy banner (§9.7).
  useEffect(() => {
    if (isMyTurn && !finished) {
      sounds.play('your_turn');
      haptics.turnStart();
      turnGlowOpacity.value = reduced ? 0.75 : withTiming(0.85, { duration: 240 });
      const now = Date.now();
      if (now - lastTurnEndedAtRef.current > 2000) {
        setTurnBanner(true);
        const timer = setTimeout(() => setTurnBanner(false), 1600);
        return () => clearTimeout(timer);
      }
    } else {
      lastTurnEndedAtRef.current = Date.now();
      setTurnBanner(false);
      turnGlowOpacity.value = reduced ? 0 : withTiming(0, { duration: 200 });
    }
    return undefined;
  }, [isMyTurn, finished, reduced, turnGlowOpacity]);

  // Rotating direction ring (§9.7): spins smoothly clockwise or counter-clockwise.
  useEffect(() => {
    if (!view || reduced || lite) return;
    const target = view.direction === 1 ? dirAngle.value + 360 : dirAngle.value - 360;
    dirAngle.value = withRepeat(withTiming(target, { duration: 16_000, easing: Easing.linear }), -1, false);
  }, [view?.direction, reduced, lite, dirAngle, view]);

  // Top discard pop animation on card play.
  useEffect(() => {
    if (!view?.topCard?.id || reduced) return;
    topCardScale.value = 1.14;
    topCardScale.value = withSpring(1, cardSpring);
  }, [view?.topCard?.id, reduced, cardSpring, topCardScale]);

  // Active suit chip bounce on suit change.
  useEffect(() => {
    if (!view?.activeSuit || reduced) return;
    suitScale.value = withSequence(withSpring(1.32, bounceSpring), withSpring(1, cardSpring));
  }, [view?.activeSuit, reduced, bounceSpring, cardSpring, suitScale]);

  // Draw pile pulse when drawing is the player's only move.
  useEffect(() => {
    if (!mustDrawOnly || reduced) {
      drawPulse.value = 1;
      return;
    }
    drawPulse.value = withRepeat(
      withSequence(
        withTiming(1.06, { duration: 650, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 650, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [mustDrawOnly, reduced, drawPulse]);

  // Penalty chip bounce when stacking.
  useEffect(() => {
    const count = view?.pendingPenalty?.count ?? 0;
    if (count <= 0 || reduced) return;
    penaltyScale.value = 1.24;
    penaltyScale.value = withSpring(1, bounceSpring);
  }, [view?.pendingPenalty?.count, reduced, bounceSpring, penaltyScale]);

  // Track max hand size during the match.
  useEffect(() => {
    const count = view?.you.hand.length ?? 0;
    if (count > statsRef.current.maxHandSize) {
      statsRef.current.maxHandSize = count;
    }
  }, [view?.you.hand.length]);

  // Auto-expire emote bubbles after 3 seconds.
  useEffect(() => {
    if (emotes.length === 0) return;
    setEmoteClock(Date.now());
    const timer = setTimeout(() => setEmoteClock(Date.now()), 3100);
    return () => clearTimeout(timer);
  }, [emotes]);

  // Record XP & achievements once when game finishes; reset on rematch.
  useEffect(() => {
    if (!view) return;
    if (!finished) {
      recordedGameRef.current = false;
      setResultSummary(null);
      return;
    }
    if (recordedGameRef.current) return;
    recordedGameRef.current = true;
    const won = view.winners.includes(playerId ?? '');
    const s = statsRef.current;
    const summary = recordLocalGameResult({
      won,
      playersCount: view.players.length,
      variant: view.variant,
      turnsPlayed: s.turnsPlayed,
      cardsPlayed: s.cardsPlayed,
      maxHandSize: s.maxHandSize,
      wonWithWildEight: won && view.variant === 'crazy8' && s.lastPlayedRank === '8',
      wonWithPowerCard: won && view.variant === 'switch' && SWITCH_POWER_RANKS.has(s.lastPlayedRank),
      catchesMade: s.catchesMade,
    });
    setResultSummary(summary);
    statsRef.current = { cardsPlayed: 0, turnsPlayed: 0, maxHandSize: 0, catchesMade: 0, lastPlayedRank: '' };
  }, [finished, view, playerId]);

  const dirRingStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${dirAngle.value}deg` }],
  }));
  const topCardStyle = useAnimatedStyle(() => ({
    transform: [{ scale: topCardScale.value }],
  }));
  const suitChipStyle = useAnimatedStyle(() => ({
    transform: [{ scale: suitScale.value }],
  }));
  const drawPulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: drawPulse.value }],
  }));
  const penaltyStyle = useAnimatedStyle(() => ({
    transform: [{ scale: penaltyScale.value }],
  }));
  const bottomGlowStyle = useAnimatedStyle(() => ({
    opacity: turnGlowOpacity.value,
  }));

  const handCounts = useMemo(() => {
    const counts: Partial<Record<Suit, number>> = {};
    for (const card of view?.you.hand ?? []) counts[card.suit] = (counts[card.suit] ?? 0) + 1;
    return counts;
  }, [view?.you.hand]);

  const showToast = (msg: string): void => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2200);
  };

  if (!view || !room) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.edge }]} edges={['top', 'bottom']}>
        <LinearGradient colors={theme.gradient} style={styles.loader}>
          <Text style={styles.loaderText}>{t('common.loading')}</Text>
        </LinearGradient>
      </SafeAreaView>
    );
  }

  const play = (card: Card, chosenSuit?: Suit): void => {
    statsRef.current.cardsPlayed += 1;
    statsRef.current.turnsPlayed += 1;
    statsRef.current.lastPlayedRank = card.rank;
    const callLast = view.you.hand.length === 2;
    store.getState().playCard(card.id, {
      ...(chosenSuit ? { chosenSuit } : {}),
      ...(callLast !== undefined ? { callLast } : {}),
    });
  };

  const opponents = view.players.filter((p) => p.id !== playerId);
  const topOpponents = opponents.length <= 3 ? opponents.slice(0, 1) : opponents.slice(0, 3);
  const sideOpponents = opponents.length <= 3 ? opponents.slice(1, 3) : opponents.slice(3, 5);
  const drawLayers = view.drawPileCount >= 10 ? 3 : view.drawPileCount >= 3 ? 2 : view.drawPileCount > 0 ? 1 : 0;
  const underDiscards = view.recentDiscards
    .filter((c) => c.id !== view.topCard?.id)
    .slice(-2);

  const latestEmoteFor = (id: string): string | null => {
    if (settings.muteEmotes) return null;
    for (let i = emotes.length - 1; i >= 0; i--) {
      const e = emotes[i]!;
      if (e.from === id && emoteClock - e.at < 3000) return e.emoteId;
    }
    return null;
  };

  const catchable = view.catchablePlayerIds;
  const canCall = view.you.hand.length === 1 && !view.you.calledLast && !finished;
  const mySeat = room.seats.find((s) => s.playerId === playerId);
  const canReturnLobby = room.seats.some((s) => !s.isBot && s.playerId !== playerId);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.edge }]} edges={['top', 'bottom']}>
      <LinearGradient colors={theme.gradient} style={styles.felt}>
        {/* Your-turn soft emerald bottom glow (§9.7) */}
        <Animated.View pointerEvents="none" style={[styles.bottomGlowWrap, bottomGlowStyle]}>
          <LinearGradient
            colors={['transparent', 'rgba(47, 211, 154, 0.22)']}
            style={styles.bottomGlow}
          />
        </Animated.View>

        {/* slim translucent top bar (§9.7) */}
        <View style={styles.topBar}>
          <Pressable onPress={onLeave} accessibilityLabel="leave table" hitSlop={12}>
            <Text style={styles.topText}>‹ {t('table.leave')}</Text>
          </Pressable>
          <Text style={styles.roomCode} allowFontScaling={false}>
            {room.variant === 'switch' ? t('games.switch') : t('games.crazy8')} · {room.code}
          </Text>
          <View style={styles.topActions}>
            <Pressable
              onPress={() => {
                haptics.buttonTap();
                setRulesOpen(true);
              }}
              style={styles.iconBtn}
              accessibilityLabel={t('rules.title')}
              hitSlop={8}
            >
              <Text style={styles.iconBtnText}>?</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                haptics.buttonTap();
                settings.set('sound', !settings.sound);
              }}
              style={styles.iconBtn}
              accessibilityLabel={t('settings.sound')}
              hitSlop={8}
            >
              <Text style={styles.iconBtnText}>{settings.sound ? '🔊' : '🔇'}</Text>
            </Pressable>
          </View>
        </View>

        {transportStatus === 'reconnecting' && <Banner message={t('table.reconnecting')} variant="sky" icon="⟳" />}
        {turnBanner && !toast && !lastReject && <Banner message={t('table.yourMove')} variant="emerald" icon="✦" />}

        {/* opponents: 2–6 players around the arc (§9.7) */}
        {topOpponents.length > 0 && (
          <View style={styles.topSeats}>
            {topOpponents.map((player) => (
              <OpponentSeat
                key={player.id}
                player={player}
                isTurn={view.currentSeat === player.seat}
                status={statuses[player.id]}
                emote={latestEmoteFor(player.id)}
              />
            ))}
          </View>
        )}
        {sideOpponents.length > 0 && (
          <View style={styles.sides}>
            {sideOpponents.map((player) => (
              <OpponentSeat
                key={player.id}
                player={player}
                isTurn={view.currentSeat === player.seat}
                status={statuses[player.id]}
                emote={latestEmoteFor(player.id)}
              />
            ))}
          </View>
        )}

        {/* center: rotating direction ring, stacked draw pile, fanned discard pile, chips */}
        <View style={styles.center}>
          <View pointerEvents="none" style={styles.dirRingWrap}>
            <Animated.View style={dirRingStyle}>
              <Svg width={212} height={140} viewBox="0 0 212 140">
                <Circle
                  cx={106}
                  cy={70}
                  r={64}
                  stroke="rgba(232, 184, 74, 0.22)"
                  strokeWidth={1.5}
                  strokeDasharray="8 10"
                  fill="none"
                />
              </Svg>
            </Animated.View>
          </View>

          <View style={styles.piles}>
            <Animated.View style={drawPulseStyle}>
              <Pressable
                onPress={() => {
                  if (isMyTurn && view.yourTurn.canDraw) {
                    statsRef.current.turnsPlayed += 1;
                    haptics.buttonTap();
                    sounds.play('card_draw');
                    store.getState().draw();
                  }
                }}
                disabled={!(isMyTurn && view.yourTurn.canDraw)}
                accessibilityLabel={`draw pile, ${view.drawPileCount} cards`}
                style={[styles.pile, mustDrawOnly && styles.pilePulse]}
              >
                <View style={styles.stackBox}>
                  {Array.from({ length: Math.max(1, drawLayers) }, (_, layer) => (
                    <View
                      key={layer}
                      style={[
                        layer > 0 && styles.stackLayer,
                        { top: -layer * 2.5, left: -layer * 1.5 },
                      ]}
                    >
                      <CardBack width={64} />
                    </View>
                  ))}
                </View>
                <Text style={styles.pileCount} allowFontScaling={false}>
                  {view.drawPileCount}
                </Text>
              </Pressable>
            </Animated.View>

            <View style={styles.pile}>
              <View style={styles.discardBox}>
                {underDiscards.map((card, idx) => (
                  <View
                    key={card.id}
                    pointerEvents="none"
                    style={[
                      styles.underDiscard,
                      { transform: [{ rotate: idx === 0 ? '-6deg' : '5deg' }, { translateX: idx === 0 ? -3 : 3 }] },
                    ]}
                  >
                    <PlayingCard card={card} width={64} fourColor={settings.fourColorSuits} />
                  </View>
                ))}
                {view.topCard ? (
                  <Animated.View style={topCardStyle}>
                    <PlayingCard card={view.topCard} width={64} fourColor={settings.fourColorSuits} />
                  </Animated.View>
                ) : (
                  <View style={styles.emptyDiscard} />
                )}
              </View>
              <Animated.View style={[styles.suitChip, suitChipStyle]}>
                <SuitIcon suit={view.activeSuit} size={17} fourColor={settings.fourColorSuits} />
              </Animated.View>
            </View>
          </View>

          <Text style={styles.direction}>{view.direction === 1 ? '↻' : '↺'}</Text>
          {view.pendingPenalty && (
            <Animated.View style={[styles.penaltyChip, penaltyStyle]}>
              <Text style={styles.penaltyText} allowFontScaling={false}>
                {t('table.penalty', { count: view.pendingPenalty.count })}
              </Text>
            </Animated.View>
          )}
          {view.pendingQuestion && (
            <View style={styles.questionChip}>
              <Text style={styles.questionText}>
                {t('table.answer', { suit: SUIT_SYMBOL[view.pendingQuestion.suit] })}
              </Text>
            </View>
          )}
        </View>

        {/* action row: Emotes, One Card!, Catch!, Pass */}
        <View style={styles.actions}>
          <Button
            label="😊"
            variant="ghost"
            compact
            onPress={() => setEmoteMenuOpen((open) => !open)}
          />
          {canCall && (
            <Button label={t('table.oneCard')} compact onPress={() => store.getState().callLast()} testID="one-card-button" />
          )}
          {catchable.length > 0 && (
            <Button
              label={t('table.catch')}
              variant="danger"
              compact
              onPress={() => {
                statsRef.current.catchesMade += 1;
                haptics.warning();
                sounds.play('catch');
                store.getState().catchLast(catchable[0]!);
              }}
              testID="catch-button"
            />
          )}
          {isMyTurn && !view.yourTurn.canPlay && !view.yourTurn.canDraw && !finished && (
            <Button
              label={t('table.pass')}
              variant="secondary"
              compact
              onPress={() => {
                statsRef.current.turnsPlayed += 1;
                store.getState().pass();
              }}
            />
          )}
        </View>

        {emoteMenuOpen && (
          <View style={styles.emoteRow}>
            {EMOTES.map((emote) => (
              <Pressable
                key={emote}
                onPress={() => {
                  haptics.selection();
                  store.getState().emote(emote);
                  setEmoteMenuOpen(false);
                }}
                style={styles.emoteOption}
              >
                <Text style={styles.emoteOptionText}>{emote}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {(toast || lastReject) && (
          <Banner message={toast ?? rejectCopy(lastReject!.reason)} variant="ruby" icon="!" />
        )}

        {/* your hand + you */}
        <Hand
          view={view}
          fourColor={settings.fourColorSuits}
          powerHints={settings.powerHints}
          largeCards={settings.largeCards}
          playStyle={settings.playStyle}
          tapToConfirm={settings.tapToConfirm}
          isMyTurn={isMyTurn && !finished}
          onPlay={(card) => {
            if (view.you.wildCardIds.includes(card.id)) setWildPending(card.id);
            else play(card);
          }}
          onInvalidTap={() => {
            const rank = view.topCard?.rank ?? '?';
            showToast(t('table.matchOr', { suit: SUIT_SYMBOL[view.activeSuit], rank }));
          }}
        />
        <View style={styles.you}>
          <View style={styles.youAvatar}>
            {isMyTurn && turnTimer && <TurnTimerRing progress={ringProgress} size={56} />}
            <Avatar
              name={mySeat?.name ?? t('common.you')}
              avatarId={mySeat?.avatarId}
              size={48}
              isTurn={isMyTurn}
              status={statuses[playerId ?? ''] === 'bot' ? 'bot' : 'connected'}
              frame={settings.equippedAvatarFrame}
            />
          </View>
        </View>

        <SuitPicker
          visible={wildPending !== null}
          handCounts={handCounts}
          onSelect={(suit) => {
            const card = view.you.hand.find((c) => c.id === wildPending);
            setWildPending(null);
            if (card) play(card, suit);
          }}
          onCancel={() => setWildPending(null)}
        />

        {/* Quick in-game rules reference sheet (§9.10.10) */}
        <Modal visible={rulesOpen} transparent animationType="slide" onRequestClose={() => setRulesOpen(false)}>
          <Pressable style={styles.modalBackdrop} onPress={() => setRulesOpen(false)}>
            <Pressable style={styles.rulesSheet} onPress={(e) => e.stopPropagation()}>
              <View style={styles.handle} />
              <Text style={styles.rulesTitle}>
                {room.variant === 'switch' ? t('rules.switchTitle') : t('rules.crazy8Title')}
              </Text>
              <ScrollView contentContainerStyle={styles.rulesBody}>
                <Text style={styles.ruleLine}>• {t('rules.match')}</Text>
                {room.variant === 'switch' ? (
                  <>
                    <Text style={styles.ruleLine}>• {t('rules.two')}</Text>
                    <Text style={styles.ruleLine}>• {t('rules.three')}</Text>
                    <Text style={styles.ruleLine}>• {t('rules.ace')}</Text>
                    <Text style={styles.ruleLine}>• {t('rules.jack')}</Text>
                    <Text style={styles.ruleLine}>• {t('rules.king')}</Text>
                    <Text style={styles.ruleLine}>• {t('rules.question')}</Text>
                    <Text style={styles.ruleLine}>• {t('rules.stacking')}</Text>
                    <Text style={styles.ruleLine}>• {t('rules.oneCardRule')}</Text>
                    <Text style={styles.ruleLine}>• {t('rules.finishPlain')}</Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.ruleLine}>• {t('rules.crazy8Wild')}</Text>
                    <Text style={styles.ruleLine}>• {t('rules.crazy8Draw')}</Text>
                  </>
                )}
              </ScrollView>
              <Button label={t('common.close')} variant="secondary" onPress={() => setRulesOpen(false)} full />
            </Pressable>
          </Pressable>
        </Modal>

        {finished && (
          <ResultOverlay
            onRematch={() => store.getState().startGame()}
            onLobby={canReturnLobby ? onLobby : undefined}
            onHome={onLeave}
            summary={resultSummary}
          />
        )}
      </LinearGradient>
    </SafeAreaView>
  );
}

function rejectCopy(reason: string): string {
  if (reason === 'NOT_YOUR_TURN') return 'Not your turn yet.';
  if (reason === 'OUT_OF_CATCH_WINDOW') return 'Too late to catch.';
  if (reason === 'WILD_NEEDS_SUIT') return 'Pick a suit first.';
  return 'Try a different move.';
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.feltEdge },
  felt: { flex: 1, paddingHorizontal: spacing.md },
  bottomGlowWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 180,
  },
  bottomGlow: {
    flex: 1,
  },
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loaderText: { ...typeScale.label, color: colors.textSecondary },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.xs },
  topText: { color: colors.textSecondary, ...typeScale.label },
  roomCode: { ...typeScale.caption, color: colors.goldSoft, fontFamily: fontFamilies.display, letterSpacing: 1 },
  topActions: { flexDirection: 'row', gap: spacing.xs },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(10,16,32,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  iconBtnText: { color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
  topSeats: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  sides: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.xs },
  center: { alignItems: 'center', marginVertical: spacing.sm, position: 'relative' },
  dirRingWrap: { position: 'absolute', top: -18, alignItems: 'center', justifyContent: 'center' },
  piles: { flexDirection: 'row', gap: spacing.xxxl, alignItems: 'center' },
  pile: { alignItems: 'center' },
  stackBox: { width: 64, height: 90, position: 'relative' },
  stackLayer: { position: 'absolute' },
  discardBox: { width: 64, height: 90, position: 'relative', alignItems: 'center', justifyContent: 'center' },
  underDiscard: { position: 'absolute', opacity: 0.72 },
  pileCount: { ...typeScale.caption, color: colors.textSecondary, marginTop: 4, fontVariant: ['tabular-nums'] },
  pilePulse: { shadowColor: colors.emerald, shadowOpacity: 0.85, shadowRadius: 12 },
  emptyDiscard: { width: 64, height: 90, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.2)' },
  suitChip: {
    marginTop: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(10,16,32,0.85)',
    borderWidth: 1,
    borderColor: colors.gold,
    shadowColor: colors.gold,
    shadowOpacity: 0.35,
    shadowRadius: 6,
  },
  direction: { color: colors.gold, fontSize: 22, marginTop: spacing.xs, opacity: 0.85 },
  penaltyChip: {
    marginTop: spacing.xs,
    backgroundColor: colors.ruby,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    shadowColor: colors.ruby,
    shadowOpacity: 0.45,
    shadowRadius: 8,
  },
  penaltyText: { color: '#2B0710', fontWeight: '800', fontSize: 13, fontVariant: ['tabular-nums'] },
  questionChip: {
    marginTop: spacing.xs,
    backgroundColor: 'rgba(90, 169, 255, 0.25)',
    borderWidth: 1,
    borderColor: colors.sky,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  questionText: { color: colors.sky, fontWeight: '600', fontSize: 12 },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md, flexWrap: 'wrap', marginVertical: spacing.xs, minHeight: 44 },
  emoteRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    backgroundColor: 'rgba(17, 27, 48, 0.9)',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  emoteOption: { paddingHorizontal: spacing.sm, paddingVertical: 4 },
  emoteOptionText: { fontSize: 15, color: colors.textPrimary, fontWeight: '600' },
  you: { alignItems: 'center', paddingVertical: spacing.xs },
  youAvatar: { position: 'relative', width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(5,9,18,0.72)', justifyContent: 'flex-end' },
  rulesSheet: {
    backgroundColor: colors.bgRaised,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.xxl,
    maxHeight: '72%',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)' },
  rulesTitle: { ...typeScale.heading, color: colors.gold, fontFamily: fontFamilies.display, textAlign: 'center' },
  rulesBody: { gap: spacing.sm, paddingBottom: spacing.md },
  ruleLine: { ...typeScale.body, color: colors.textSecondary },
});
