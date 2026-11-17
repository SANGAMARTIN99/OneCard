import { buildDeck, cardPoints, shuffle } from './cards';
import {
  counterRanks,
  isPowerCard,
  isQuestion as isQuestionRank,
  isWild as isWildCard,
  penaltyDraw,
  penaltyKind,
  powerRanks,
  resolvePowers,
  stackedKind,
  validateRuleConfig,
} from './rules';
import type {
  Action,
  Card,
  GameEvent,
  GameState,
  NewGameConfig,
  PlayerState,
  RejectCode,
  Result,
  Rng,
  Suit,
} from './types';
import { SUITS } from './types';

/** Thrown by `createGame` for invalid configurations (never by `applyAction`). */
export class EngineConfigError extends Error {}

export function resolvePowersFor(state: GameState) {
  return resolvePowers(state.variant, state.rules);
}

/**
 * Safety bound on reshuffles per game. Beyond this the draw pile simply stays
 * empty (players pass, the all-pass deadlock rule ends the game). Without it,
 * a pathological table can cycle wild cards through the discard pile forever;
 * the spec requires that every game terminates. Normal games reshuffle a
 * handful of times at most, so 25 is far outside legitimate play.
 */
export const MAX_RESHUFFLES = 25;

/** Deep-enough clone: never mutates the input state (spec §5.2). */
function cloneState(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((p) => ({ ...p, hand: [...p.hand] })),
    drawPile: [...state.drawPile],
    discardPile: [...state.discardPile],
    pendingPenalty: state.pendingPenalty ? { ...state.pendingPenalty } : null,
    pendingQuestion: state.pendingQuestion ? { ...state.pendingQuestion } : null,
    winners: [...state.winners],
    turn: { ...state.turn },
  };
}

function seatOf(state: GameState, playerId: string): number {
  return state.players.findIndex((p) => p.id === playerId);
}

function activePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !state.winners.includes(p.id));
}

/** Next seat `steps` ahead in the current direction, skipping finished players. */
function nextActiveSeat(state: GameState, from: number, steps: number): number {
  const n = state.players.length;
  let seat = from;
  let remaining = steps;
  for (let guard = 0; guard < n * 2; guard++) {
    seat = (seat + state.direction + n) % n;
    if (state.winners.includes(state.players[seat]!.id)) continue;
    remaining -= 1;
    if (remaining === 0) return seat;
  }
  return seat;
}

/**
 * Creates a new game: shuffles, deals, flips a start card (re-flipping while
 * it is a power card and `startCardMustBePlain`). The start card never fires
 * effects — it only seeds the discard pile and the active suit.
 */
export function createGame(config: NewGameConfig, rng: Rng): GameState {
  const { variant, rules, players } = config;
  const errors = validateRuleConfig(rules);
  if (players.length < 2 || players.length > 6) {
    errors.push(`expected 2-6 players, got ${players.length}`);
  }
  const ids = new Set(players.map((p) => p.id));
  if (ids.size !== players.length) errors.push('player ids must be unique');
  if (rules.handSize * players.length + 1 > 52 * rules.decks) {
    errors.push('not enough cards: reduce handSize or use 2 decks');
  }
  if (errors.length > 0) {
    throw new EngineConfigError(`invalid game config: ${errors.join('; ')}`);
  }

  const powers = resolvePowers(variant, rules);
  let pile = shuffle(buildDeck(rules.decks), rng);
  const players2: PlayerState[] = players.map((p) => ({
    id: p.id,
    hand: pile.splice(0, rules.handSize),
    calledLast: false,
  }));
  if (players2.some((p) => p.hand.length !== rules.handSize)) {
    throw new EngineConfigError('deal failed: not enough cards');
  }

  // Flip a start card, re-flipping (with reshuffle) while it is a power card.
  let startCard: Card | undefined;
  const maxFlips = pile.length;
  for (let i = 0; i <= maxFlips; i++) {
    startCard = pile.pop();
    if (startCard === undefined) throw new EngineConfigError('no cards left for a start card');
    if (!rules.startCardMustBePlain || !isPowerCard(powers, startCard)) break;
    pile.unshift(startCard);
    pile = shuffle(pile, rng);
  }

  const firstSeat = config.firstSeat ?? Math.floor(rng() * players2.length);
  return {
    variant,
    rules,
    players: players2,
    drawPile: pile,
    discardPile: [startCard!],
    currentSeat: Math.min(firstSeat, players2.length - 1),
    direction: 1,
    activeSuit: startCard!.suit,
    pendingPenalty: null,
    pendingQuestion: null,
    phase: 'playing',
    winners: [],
    seq: 0,
    consecutivePasses: 0,
    reshuffles: 0,
    turn: { draws: 0 },
    rngSeed: config.rngSeed,
  };
}

/** Deal events for a fresh state (host broadcasts these for the deal animation). */
export function getDealEvents(state: GameState): GameEvent[] {
  return state.players.map((p) => ({
    type: 'dealt',
    seq: 0,
    playerId: p.id,
    cardIds: p.hand.map((c) => c.id),
  }));
}

/* ------------------------------------------------------------------ */
/* Legality                                                            */
/* ------------------------------------------------------------------ */

interface PlayCandidate {
  card: Card;
  /** Wild plays need a chosen suit; enumerated one per suit. */
  suits: Suit[] | null;
}

/** Cards matching the table in the current context (before the finish filter). */
function matchCandidates(state: GameState, player: PlayerState): PlayCandidate[] {
  const powers = resolvePowersFor(state);
  const top = state.discardPile[state.discardPile.length - 1]!;
  const out: PlayCandidate[] = [];

  for (const card of player.hand) {
    if (state.pendingPenalty) {
      // While a penalty is pending, only counter cards are legal (spec §5.5).
      if (counterRanks(powers, state.pendingPenalty).has(card.rank)) {
        out.push({ card, suits: null });
      }
      continue;
    }
    if (state.pendingQuestion) {
      // Answer: same suit (the question suit) or another question card.
      if (card.suit === state.activeSuit || isQuestionRank(powers, card)) {
        out.push({ card, suits: null });
      }
      continue;
    }
    const wild = isWildCard(powers, card);
    if (wild) {
      out.push({ card, suits: [...SUITS] });
      continue;
    }
    if (card.suit === state.activeSuit || card.rank === top.rank) {
      out.push({ card, suits: null });
    }
  }
  return out;
}

/** Finish filter: with `cannotFinishOnPowerCard`, a power card cannot be the last card played. */
function finishBlocked(state: GameState, player: PlayerState, card: Card): boolean {
  if (!state.rules.cannotFinishOnPowerCard) return false;
  if (player.hand.length !== 1) return false;
  return powerRanks(resolvePowersFor(state)).has(card.rank);
}

/** Actions the current player can legally take on their turn (no window actions). */
function turnActions(state: GameState): Action[] {
  const player = state.players[state.currentSeat]!;
  const actions: Action[] = [];
  for (const { card, suits } of matchCandidates(state, player)) {
    if (finishBlocked(state, player, card)) continue;
    if (suits) {
      for (const suit of suits) actions.push({ type: 'play', cardId: card.id, chosenSuit: suit });
    } else {
      actions.push({ type: 'play', cardId: card.id });
    }
  }

  const hasPlay = actions.length > 0;
  if (state.pendingPenalty) {
    // The victim may always draw the pending total instead of stacking.
    actions.push({ type: 'draw' });
    return actions;
  }
  if (state.pendingQuestion) {
    // Answering is mandatory when possible; otherwise fail by drawing.
    if (!hasPlay) actions.push({ type: 'draw' });
    return actions;
  }

  const drawAvailable =
    state.turn.draws === 0 && (state.drawPile.length > 0 || state.discardPile.length > 1);
  if (state.turn.draws === 0 && (!hasPlay || mustDrawToAvoidFinish(state, player)) && drawAvailable) {
    actions.push({ type: 'draw' });
  }
  if (canPassNow(state, player, hasPlay)) actions.push({ type: 'pass' });
  return actions;
}

/** True when the only playable card is a power card that cannot finish the game. */
function mustDrawToAvoidFinish(state: GameState, player: PlayerState): boolean {
  if (player.hand.length !== 1) return false;
  const candidates = matchCandidates(state, player);
  return candidates.length > 0 && candidates.every((c) => finishBlocked(state, player, c.card));
}

function canPassNow(state: GameState, player: PlayerState, hasPlay: boolean): boolean {
  if (state.rules.drawMode === 'drawOneThenPass') return false; // turn auto-passes after drawing
  if (state.pendingPenalty || state.pendingQuestion) return false;
  if (state.turn.draws > 0) return true; // drew this turn: may play or pass
  // Stuck with nothing to draw and nothing playable: a forced pass.
  return !hasPlay && state.drawPile.length === 0 && state.discardPile.length <= 1;
}

/**
 * All legal actions for a player: turn actions when it is their turn, plus
 * out-of-turn window actions (`callLast`, `catchLast`) that the host filters
 * by the catch window.
 */
export function getLegalActions(state: GameState, playerId: string): Action[] {
  if (state.phase === 'finished') return [];
  const seat = seatOf(state, playerId);
  if (seat < 0) return [];
  const player = state.players[seat]!;

  const actions: Action[] = [];
  if (state.currentSeat === seat) {
    actions.push(...turnActions(state));
  }

  if (state.rules.callLastRequired && player.hand.length === 1 && !player.calledLast) {
    actions.push({ type: 'callLast' });
  }
  if (state.rules.callLastRequired) {
    for (const other of state.players) {
      if (other.id !== playerId && other.hand.length === 1 && !other.calledLast) {
        actions.push({ type: 'catchLast', targetId: other.id });
      }
    }
  }
  return actions;
}

/* ------------------------------------------------------------------ */
/* Applying actions                                                    */
/* ------------------------------------------------------------------ */

/**
 * Pure action application. Never mutates the input state. `rng` is used only
 * when a reshuffle is required (tests and hosts inject deterministic/crypto
 * RNGs; default is `Math.random`).
 */
export function applyAction(
  state: GameState,
  playerId: string,
  action: Action,
  rng: Rng = Math.random,
): Result<{ state: GameState; events: GameEvent[] }> {
  const seat = seatOf(state, playerId);
  if (seat < 0) return fail('PLAYER_NOT_FOUND', `unknown player ${playerId}`);

  switch (action.type) {
    case 'play':
      return applyPlay(state, seat, action);
    case 'draw':
      return applyDraw(state, seat, rng);
    case 'pass':
      return applyPass(state, seat);
    case 'callLast':
      return applyCallLast(state, seat);
    case 'catchLast':
      return applyCatchLast(state, seat, action.targetId, rng);
  }
}

function fail(code: RejectCode, message: string) {
  return { ok: false as const, code, message };
}

function ok(state: GameState, events: GameEvent[]) {
  return { ok: true as const, value: { state, events } };
}

/**
 * Draws up to `count` cards for `playerId`, reshuffling the discard pile
 * (minus the top card) into the draw pile when it empties. Returns the number
 * actually drawn (may be less when the whole table is out of cards).
 */
function drawCards(
  state: GameState,
  seat: number,
  count: number,
  rng: Rng,
  events: GameEvent[],
): number {
  const player = state.players[seat]!;
  let drawn = 0;
  while (drawn < count) {
    if (state.drawPile.length === 0) {
      if (
        state.rules.reshuffleDiscardWhenEmpty &&
        state.discardPile.length > 1 &&
        state.reshuffles < MAX_RESHUFFLES
      ) {
        state.reshuffles += 1;
        const top = state.discardPile.pop()!;
        state.drawPile = shuffle(state.discardPile, rng);
        state.discardPile = [top];
        events.push({ type: 'reshuffled', seq: state.seq, newDrawCount: state.drawPile.length });
        continue;
      }
      break; // nothing left anywhere (or reshuffle budget exhausted)
    }
    const card = state.drawPile.pop()!;
    player.hand.push(card);
    drawn += 1;
  }
  if (drawn > 0) {
    events.push({ type: 'drawn', seq: state.seq, playerId: player.id, count: drawn });
  }
  return drawn;
}

/** Advances the turn `steps` seats (skipping finished players) and resets turn state. */
function advanceTurn(state: GameState, events: GameEvent[], steps = 1): void {
  const next = nextActiveSeat(state, state.currentSeat, steps);
  state.currentSeat = next;
  state.turn.draws = 0;
  events.push({ type: 'turnPassed', seq: state.seq, seat: next });
}

/** Marks the game finished, or (playUntilOneLeft) removes the player from rotation. */
function processFinish(state: GameState, playerId: string, events: GameEvent[]): void {
  state.winners.push(playerId);
  const active = activePlayers(state);
  const lastLeft = active.length <= 1;
  if (state.rules.winCondition === 'playUntilOneLeft' && lastLeft) {
    const last = active[0];
    if (last && !state.winners.includes(last.id)) {
      state.winners.push(last.id);
    }
  }
  if (state.rules.winCondition === 'firstOut' || lastLeft) {
    state.phase = 'finished';
    state.pendingPenalty = null;
    state.pendingQuestion = null;
    events.push({ type: 'finished', seq: state.seq, winners: [...state.winners] });
  }
}

/* ------------------------------------------------------------------ */
/* play                                                                */
/* ------------------------------------------------------------------ */

interface PlayAction {
  type: 'play';
  cardId: string;
  chosenSuit?: Suit;
  callLast?: boolean;
}

function applyPlay(
  state: GameState,
  seat: number,
  action: PlayAction,
): Result<{ state: GameState; events: GameEvent[] }> {
  if (state.phase === 'finished') return fail('GAME_OVER', 'the game is over');
  if (state.currentSeat !== seat) return fail('NOT_YOUR_TURN', 'it is not your turn');

  const s = cloneState(state);
  const player = s.players[seat]!;
  const powers = resolvePowersFor(s);
  const cardIndex = player.hand.findIndex((c) => c.id === action.cardId);
  if (cardIndex < 0) return fail('ILLEGAL_CARD', `card ${action.cardId} is not in your hand`);
  const card = player.hand[cardIndex]!;

  const wild = isWildCard(powers, card);
  if (wild && action.chosenSuit === undefined) {
    return fail('WILD_NEEDS_SUIT', 'a wild card requires chosenSuit');
  }
  if (!wild && action.chosenSuit !== undefined) {
    return fail('INVALID_SUIT', 'chosenSuit is only valid on a wild card');
  }
  if (action.callLast === true && player.hand.length !== 2) {
    return fail('NOT_AT_ONE_CARD', 'callLast is only valid when this play leaves one card');
  }

  const top = s.discardPile[s.discardPile.length - 1]!;
  if (s.pendingPenalty) {
    if (!counterRanks(powers, s.pendingPenalty).has(card.rank)) {
      return fail('PENALTY_PENDING', 'a penalty is pending; only a counter card may be played');
    }
  } else if (s.pendingQuestion) {
    if (card.suit !== s.activeSuit && !isQuestionRank(powers, card)) {
      return fail('MUST_ANSWER_QUESTION', 'answer with the same suit or another question card');
    }
  } else if (!(card.suit === s.activeSuit || card.rank === top.rank || wild)) {
    return fail('ILLEGAL_CARD', `${card.rank}${card.suit} does not match the table`);
  }

  if (finishBlocked(s, player, card)) {
    return fail('CANNOT_FINISH_ON_POWER_CARD', 'cannot finish on a power card under these rules');
  }

  const events: GameEvent[] = [];
  s.seq += 1;
  player.hand.splice(cardIndex, 1);
  s.discardPile.push(card);
  s.consecutivePasses = 0;
  s.pendingQuestion = null; // an answer clears the question (a new one may follow)
  events.push({
    type: 'played',
    seq: s.seq,
    playerId: player.id,
    card,
    chosenSuit: action.chosenSuit,
  });

  const newSuit = action.chosenSuit ?? card.suit;
  if (newSuit !== s.activeSuit || wild) {
    events.push({ type: 'suitChanged', seq: s.seq, suit: newSuit, viaWild: wild });
  }
  s.activeSuit = newSuit;

  if (player.hand.length === 1) {
    if (action.callLast) {
      player.calledLast = true;
      events.push({ type: 'lastCalled', seq: s.seq, playerId: player.id });
    }
  } else if (player.hand.length !== 0) {
    player.calledLast = false;
  }

  if (player.hand.length === 0) {
    player.calledLast = false;
    processFinish(s, player.id, events);
    if (s.phase === 'playing') {
      // playUntilOneLeft: hand the turn to the next non-finished player.
      advanceTurn(s, events, 1);
    }
    return ok(s, events);
  }

  return resolveCardEffects(s, seat, card, powers, events);
}

/** Applies the played card's effects and advances the turn. */
function resolveCardEffects(
  s: GameState,
  seat: number,
  card: Card,
  powers: ReturnType<typeof resolvePowersFor>,
  events: GameEvent[],
): Result<{ state: GameState; events: GameEvent[] }> {
  const player = s.players[seat]!;

  if (s.variant === 'crazy8') {
    advanceTurn(s, events, 1);
    return ok(s, events);
  }

  // Penalty cards (and A of spades) stack a pending penalty for the next player.
  const draw = penaltyDraw(powers, card);
  if (draw > 0) {
    const prev = s.pendingPenalty;
    s.pendingPenalty = {
      count: (prev?.count ?? 0) + draw,
      kind: prev ? stackedKind(prev.kind, penaltyKind(card)) : penaltyKind(card),
    };
    const victim = s.players[nextActiveSeat(s, s.currentSeat, 1)]!;
    events.push({
      type: 'penaltyApplied',
      seq: s.seq,
      toPlayerId: victim.id,
      count: s.pendingPenalty.count,
      kind: s.pendingPenalty.kind,
    });
    advanceTurn(s, events, 1);
    return ok(s, events);
  }

  // Question cards hold the turn for an answer.
  if (isQuestionRank(powers, card)) {
    s.pendingQuestion = { suit: s.activeSuit };
    events.push({ type: 'questionAsked', seq: s.seq, playerId: player.id, suit: s.activeSuit });
    return ok(s, events);
  }

  // Skip (Jack, or King configured as skip).
  if ((powers.jackSkip && card.rank === 'J') || (powers.king === 'skip' && card.rank === 'K')) {
    const skipped = nextActiveSeat(s, s.currentSeat, 1);
    events.push({ type: 'skipped', seq: s.seq, seat: skipped });
    advanceTurn(s, events, 2);
    return ok(s, events);
  }

  // Reverse (King); acts as skip in a 2-player game when configured.
  if (powers.king === 'reverse' && card.rank === 'K') {
    if (s.players.length === 2 && powers.reverseIsSkipInTwoPlayer) {
      const skipped = nextActiveSeat(s, s.currentSeat, 1);
      events.push({ type: 'skipped', seq: s.seq, seat: skipped });
      advanceTurn(s, events, 2);
      return ok(s, events);
    }
    s.direction = (s.direction * -1) as 1 | -1;
    events.push({ type: 'directionReversed', seq: s.seq });
    advanceTurn(s, events, 1);
    return ok(s, events);
  }

  // Plain card (wild included): pass the turn.
  advanceTurn(s, events, 1);
  return ok(s, events);
}

/* ------------------------------------------------------------------ */
/* draw                                                                */
/* ------------------------------------------------------------------ */

function applyDraw(
  state: GameState,
  seat: number,
  rng: Rng,
): Result<{ state: GameState; events: GameEvent[] }> {
  if (state.phase === 'finished') return fail('GAME_OVER', 'the game is over');
  if (state.currentSeat !== seat) return fail('NOT_YOUR_TURN', 'it is not your turn');

  const s = cloneState(state);
  const player = s.players[seat]!;
  const events: GameEvent[] = [];
  s.seq += 1;

  if (s.pendingPenalty) {
    // Draw the entire pending total (or whatever is left), then lose the turn.
    const count = s.pendingPenalty.count;
    s.pendingPenalty = null;
    drawCards(s, seat, count, rng, events);
    advanceTurn(s, events, 1);
    return ok(s, events);
  }

  if (s.pendingQuestion) {
    // Failed answer: draw the fail penalty and lose the turn.
    const count = resolvePowersFor(s).questionFailPenalty;
    s.pendingQuestion = null;
    const drawn = drawCards(s, seat, count, rng, events);
    events.push({ type: 'questionFailed', seq: s.seq, playerId: player.id, drawn });
    advanceTurn(s, events, 1);
    return ok(s, events);
  }

  if (s.turn.draws > 0) return fail('CANNOT_DRAW', 'already drew this turn');
  const legal = turnActions(state);
  if (legal.some((a) => a.type === 'play')) {
    return fail('HAS_PLAYABLE_CARD', 'you have a playable card; drawing is not allowed');
  }
  if (s.drawPile.length === 0 && s.discardPile.length <= 1) {
    return fail('CANNOT_DRAW', 'nothing left to draw; pass instead');
  }

  const mode = s.rules.drawMode;
  const maxDraws = s.rules.maxDrawsPerTurn ?? 5;
  const loopEvents: GameEvent[] = [];
  if (mode === 'drawUntilPlayable') {
    let draws = 0;
    while (draws < maxDraws) {
      drawCards(s, seat, 1, rng, loopEvents);
      draws += 1;
      s.turn.draws = draws;
      if (matchCandidates(s, player).some((c) => !finishBlocked(s, player, c.card))) break;
      if (s.drawPile.length === 0 && s.discardPile.length <= 1) break;
    }
    // Merge per-card draws into one event; keep any reshuffle events.
    for (const e of loopEvents) if (e.type === 'reshuffled') events.push(e);
    const total = loopEvents.reduce((t, e) => (e.type === 'drawn' ? t + e.count : t), 0);
    if (total > 0) {
      events.push({ type: 'drawn', seq: s.seq, playerId: player.id, count: total });
    }
  } else {
    drawCards(s, seat, 1, rng, events);
    s.turn.draws = 1;
  }

  // A draw that leaves the hand at any size other than one ends the
  // "One Card!" state.
  if (player.hand.length !== 1) player.calledLast = false;

  if (mode === 'drawOneThenPass') {
    advanceTurn(s, events, 1);
    return ok(s, events);
  }

  // Post-draw: the player may play (any finishable play) or pass.
  const hasPlay = matchCandidates(s, player).some((c) => !finishBlocked(s, player, c.card));
  if (!hasPlay && (s.drawPile.length === 0 && s.discardPile.length <= 1)) {
    // Nothing playable and nothing more to draw: pass now.
    s.consecutivePasses += 1;
    events.push({ type: 'passed', seq: s.seq, playerId: player.id });
    advanceTurn(s, events, 1);
    return checkDeadlock(s, events);
  }
  return ok(s, events);
}

/* ------------------------------------------------------------------ */
/* pass / callLast / catchLast                                         */
/* ------------------------------------------------------------------ */

function applyPass(
  state: GameState,
  seat: number,
): Result<{ state: GameState; events: GameEvent[] }> {
  if (state.phase === 'finished') return fail('GAME_OVER', 'the game is over');
  if (state.currentSeat !== seat) return fail('NOT_YOUR_TURN', 'it is not your turn');

  const s = cloneState(state);
  const player = s.players[seat]!;
  if (state.pendingPenalty) return fail('PENALTY_PENDING', 'you must draw the pending penalty');
  if (state.pendingQuestion) return fail('MUST_ANSWER_QUESTION', 'you must answer the question');
  if (s.rules.drawMode === 'drawOneThenPass') {
    return fail('CANNOT_PASS', 'drawing already ends the turn in this draw mode');
  }
  const hasPlay = matchCandidates(s, player).some((c) => !finishBlocked(s, player, c.card));
  if (s.turn.draws === 0) {
    const nothingToDraw = s.drawPile.length === 0 && s.discardPile.length <= 1;
    if (!(!hasPlay && nothingToDraw)) {
      return fail('CANNOT_PASS', 'passing is only allowed after drawing or when stuck');
    }
  } else if (hasPlay && s.rules.drawMode === 'drawOneThenPlayOrPass') {
    // Allowed: drew this turn; may still choose to pass.
  }

  const events: GameEvent[] = [];
  s.seq += 1;
  s.consecutivePasses += 1;
  events.push({ type: 'passed', seq: s.seq, playerId: player.id });
  advanceTurn(s, events, 1);
  return checkDeadlock(s, events);
}

/** Ends the game when every active player has passed consecutively (spec 5.4 r7). */
function checkDeadlock(
  s: GameState,
  events: GameEvent[],
): Result<{ state: GameState; events: GameEvent[] }> {
  if (s.phase !== 'playing') return ok(s, events);
  const active = activePlayers(s);
  if (s.consecutivePasses >= active.length) {
    // Fewest cards wins; tie broken by lowest card-point total, then seat order.
    const ranked = [...active].sort((a, b) => {
      if (a.hand.length !== b.hand.length) return a.hand.length - b.hand.length;
      const pa = a.hand.reduce((t, c) => t + cardPoints(c), 0);
      const pb = b.hand.reduce((t, c) => t + cardPoints(c), 0);
      if (pa !== pb) return pa - pb;
      return s.players.indexOf(a) - s.players.indexOf(b);
    });
    s.winners = ranked.map((p) => p.id);
    s.phase = 'finished';
    s.pendingPenalty = null;
    s.pendingQuestion = null;
    events.push({ type: 'finished', seq: s.seq, winners: [...s.winners] });
  }
  return ok(s, events);
}

function applyCallLast(
  state: GameState,
  seat: number,
): Result<{ state: GameState; events: GameEvent[] }> {
  if (state.phase === 'finished') return fail('GAME_OVER', 'the game is over');
  if (!state.rules.callLastRequired) {
    return fail('CALL_NOT_REQUIRED', 'the last-card call is not required by these rules');
  }
  const s = cloneState(state);
  const player = s.players[seat]!;
  if (player.hand.length !== 1) return fail('NOT_AT_ONE_CARD', 'not at one card');
  if (player.calledLast) return fail('ALREADY_CALLED', 'already called');

  const events: GameEvent[] = [];
  s.seq += 1;
  player.calledLast = true;
  events.push({ type: 'lastCalled', seq: s.seq, playerId: player.id });
  return ok(s, events);
}

function applyCatchLast(
  state: GameState,
  seat: number,
  targetId: string,
  rng: Rng,
): Result<{ state: GameState; events: GameEvent[] }> {
  if (state.phase === 'finished') return fail('GAME_OVER', 'the game is over');
  if (!state.rules.callLastRequired) {
    return fail('CALL_NOT_REQUIRED', 'the last-card call is not required by these rules');
  }
  const s = cloneState(state);
  const by = s.players[seat]!;
  const targetSeat = seatOf(s, targetId);
  if (targetSeat < 0) return fail('PLAYER_NOT_FOUND', `unknown player ${targetId}`);
  const target = s.players[targetSeat]!;
  if (target.hand.length !== 1 || target.calledLast) {
    return fail('NOT_CATCHABLE', `${targetId} is not catchable`);
  }

  const events: GameEvent[] = [];
  s.seq += 1;
  const drawn = drawCards(s, targetSeat, s.rules.callLastPenalty, rng, events);
  target.calledLast = false;
  events.push({
    type: 'caught',
    seq: s.seq,
    byPlayerId: by.id,
    targetPlayerId: target.id,
    drawn,
  });
  return ok(s, events);
}
