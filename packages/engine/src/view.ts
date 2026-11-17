import { getLegalActions } from './game';
import type { GameState, PlayerView } from './types';

const RECENT_DISCARD_COUNT = 6;

/**
 * Hidden-information projection (spec §4.2): own hand in full, other players'
 * hand sizes only, top card + recent history, draw pile count. Never leaks
 * the draw pile order or another player's hand.
 */
export function toPlayerView(state: GameState, playerId: string): PlayerView {
  const seat = state.players.findIndex((p) => p.id === playerId);
  if (seat < 0) throw new Error(`toPlayerView: unknown player ${playerId}`);
  const you = state.players[seat]!;

  const catchablePlayerIds =
    state.rules.callLastRequired && state.phase === 'playing'
      ? state.players
          .filter((p) => p.hand.length === 1 && !p.calledLast && p.id !== playerId)
          .map((p) => p.id)
      : [];

  const questionSeat = state.pendingQuestion ? state.currentSeat : null;
  const recentDiscards = state.discardPile.slice(-RECENT_DISCARD_COUNT);

  const actions = state.phase === 'playing' ? getLegalActions(state, playerId) : [];
  const playActions = actions.filter((a) => a.type === 'play');
  const playableCardIds = [...new Set(playActions.map((a) => a.cardId))];
  const wildCardIds = [...new Set(playActions.filter((a) => a.chosenSuit !== undefined).map((a) => a.cardId))];
  const yourTurn = {
    canPlay: playActions.length > 0,
    canDraw: actions.some((a) => a.type === 'draw'),
    canPass: actions.some((a) => a.type === 'pass'),
  };

  return {
    seq: state.seq,
    variant: state.variant,
    phase: state.phase,
    winners: [...state.winners],
    activeSuit: state.activeSuit,
    direction: state.direction,
    currentSeat: state.currentSeat,
    questionPendingForSeat: questionSeat,
    pendingQuestion: questionSeat === seat ? { ...state.pendingQuestion! } : null,
    pendingPenalty: state.pendingPenalty ? { ...state.pendingPenalty } : null,
    topCard: state.discardPile[state.discardPile.length - 1] ?? null,
    recentDiscards,
    drawPileCount: state.drawPile.length,
    you: {
      id: you.id,
      seat,
      hand: [...you.hand],
      calledLast: you.calledLast,
      playableCardIds,
      wildCardIds,
    },
    players: state.players.map((p, i) => ({
      id: p.id,
      seat: i,
      handCount: p.hand.length,
      calledLast: p.calledLast,
      finished: state.winners.includes(p.id),
    })),
    catchablePlayerIds,
    yourTurn,
  };
}
