/**
 * OneCard engine — core types (spec §5.1, §5.2, §5.3).
 *
 * Extensions to the spec's `GameState` (documented in DECISIONS.md):
 * - `turn.draws`: how many cards the current player drew this turn (needed to
 *   validate draw/pass legality).
 * - `consecutivePasses`: consecutive pass count, for the all-pass deadlock rule.
 */

export const APP_NAME = 'OneCard';

export type Suit = 'S' | 'H' | 'D' | 'C';
export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];

export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
export const RANKS: readonly Rank[] = [
  'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K',
];

export interface Card {
  /** Unique across all decks in play, e.g. "d0-H-7". */
  id: string;
  suit: Suit;
  rank: Rank;
}

export type Direction = 1 | -1;

export interface PlayerState {
  id: string;
  hand: Card[];
  /** Last-card call declared ("One Card!" / "Niko Kadi!"). */
  calledLast: boolean;
}

export type PendingPenaltyKind = 'two' | 'three' | 'ace' | 'mixed';

export interface PendingPenalty {
  count: number;
  kind: PendingPenaltyKind;
}

export interface PendingQuestion {
  /** The suit that must be matched to answer. */
  suit: Suit;
}

export type Phase = 'playing' | 'finished';
export type Variant = 'crazy8' | 'switch';

/** Per-turn bookkeeping for the current player. */
export interface TurnState {
  /** Cards drawn by the current player this turn (0 = has not drawn). */
  draws: number;
}

export interface GameState {
  variant: Variant;
  rules: RuleConfig;
  players: PlayerState[];
  drawPile: Card[];
  /** Top = last element. */
  discardPile: Card[];
  currentSeat: number;
  direction: Direction;
  /** The suit that must be matched (differs from top card after a wild). */
  activeSuit: Suit;
  pendingPenalty: PendingPenalty | null;
  /** Switch: Q/8 "question" the current player must answer. */
  pendingQuestion: PendingQuestion | null;
  phase: Phase;
  /** Player ids in finishing order. */
  winners: string[];
  seq: number;
  /** Consecutive passes by all active players; ends the game at player count. */
  consecutivePasses: number;
  /** Reshuffles performed this game (termination guard, see MAX_RESHUFFLES). */
  reshuffles: number;
  /** Current player's turn bookkeeping. */
  turn: TurnState;
  /** Test-only deterministic shuffles. */
  rngSeed?: string;
}

export type DrawMode = 'drawUntilPlayable' | 'drawOneThenPlayOrPass' | 'drawOneThenPass';

export interface RuleConfig {
  presetId: string;
  handSize: number;
  decks: 1 | 2;
  drawMode: DrawMode;
  maxDrawsPerTurn?: number;
  startCardMustBePlain: boolean;
  reshuffleDiscardWhenEmpty: boolean;

  /** Crazy Eights: the wild rank (default '8'); null = no wild rank. */
  wildRank: Rank | null;

  switch: {
    two: { enabled: boolean; draw: number };
    three: { enabled: boolean; draw: number };
    stackPenalties: 'off' | 'sameRank' | 'twoAndThree';
    ace: { enabled: boolean; effect: 'wildSuit'; aceOfSpadesDraws: number };
    jack: { enabled: boolean; effect: 'skip' };
    king: { enabled: boolean; effect: 'reverse' | 'skip' };
    questionCards: { enabled: boolean; ranks: Rank[] };
    questionAnswerRule: 'sameSuitOrQuestion';
    questionFailPenalty: number;
    reverseIsSkipInTwoPlayer: boolean;
  };

  callLastRequired: boolean;
  callLastPenalty: number;
  cannotFinishOnPowerCard: boolean;
  winCondition: 'firstOut' | 'playUntilOneLeft';

  turnTimerSeconds: number | null;
}

export interface NewGameConfig {
  variant: Variant;
  rules: RuleConfig;
  /** Seat order; 2–6 players; ids must be unique. */
  players: { id: string }[];
  /** Test-only: stored on the state for reproducibility. */
  rngSeed?: string;
  /** Overrides the (random) starting seat. */
  firstSeat?: number;
}

export type BotLevel = 'easy' | 'normal' | 'hard';

/** Deterministic RNG factory (see `createRng`). */
export type Rng = () => number;

export type Action =
  | { type: 'play'; cardId: string; chosenSuit?: Suit; callLast?: boolean }
  | { type: 'draw' }
  | { type: 'pass' }
  | { type: 'callLast' }
  | { type: 'catchLast'; targetId: string };

/** Reasons an action can be rejected (superset of the protocol's list). */
export type RejectCode =
  | 'NOT_YOUR_TURN'
  | 'ILLEGAL_CARD'
  | 'MUST_ANSWER_QUESTION'
  | 'PENALTY_PENDING'
  | 'WILD_NEEDS_SUIT'
  | 'HAS_PLAYABLE_CARD'
  | 'CANNOT_DRAW'
  | 'CANNOT_PASS'
  | 'CANNOT_FINISH_ON_POWER_CARD'
  | 'NOT_AT_ONE_CARD'
  | 'ALREADY_CALLED'
  | 'CALL_NOT_REQUIRED'
  | 'NOT_CATCHABLE'
  | 'PLAYER_NOT_FOUND'
  | 'GAME_OVER'
  | 'INVALID_SUIT';

export type Result<T> = { ok: true; value: T } | { ok: false; code: RejectCode; message: string };

/** Sequenced event emitted by `applyAction` (spec §5.2 event list + extensions). */
export type GameEvent =
  | { type: 'dealt'; seq: number; playerId: string; cardIds: string[] }
  | { type: 'played'; seq: number; playerId: string; card: Card; chosenSuit?: Suit }
  | { type: 'drawn'; seq: number; playerId: string; count: number }
  | {
      type: 'penaltyApplied';
      seq: number;
      toPlayerId: string;
      count: number;
      kind: PendingPenaltyKind;
    }
  | { type: 'suitChanged'; seq: number; suit: Suit; viaWild: boolean }
  | { type: 'directionReversed'; seq: number }
  | { type: 'skipped'; seq: number; seat: number }
  | { type: 'reshuffled'; seq: number; newDrawCount: number }
  | { type: 'questionAsked'; seq: number; playerId: string; suit: Suit }
  | { type: 'questionFailed'; seq: number; playerId: string; drawn: number }
  | { type: 'lastCalled'; seq: number; playerId: string }
  | { type: 'caught'; seq: number; byPlayerId: string; targetPlayerId: string; drawn: number }
  | { type: 'passed'; seq: number; playerId: string }
  | { type: 'turnPassed'; seq: number; seat: number }
  | { type: 'finished'; seq: number; winners: string[] };

/** Per-player projection of hidden state (spec §4.2). */
export interface PlayerView {
  seq: number;
  variant: Variant;
  phase: Phase;
  winners: string[];
  activeSuit: Suit;
  direction: Direction;
  currentSeat: number;
  /** Seat of the player who must answer a pending question, if any. */
  questionPendingForSeat: number | null;
  /** Only set when the viewer is the one answering. */
  pendingQuestion: PendingQuestion | null;
  pendingPenalty: PendingPenalty | null;
  topCard: Card | null;
  /** Most recent discards, oldest first (for animations). */
  recentDiscards: Card[];
  drawPileCount: number;
  you: {
    id: string;
    seat: number;
    hand: Card[];
    calledLast: boolean;
    /** Cards the viewer may legally play on their turn (for the glow/dim cue). */
    playableCardIds: string[];
    /** Playable wilds that require a chosen suit (opens the SuitPicker). */
    wildCardIds: string[];
  };
  players: {
    id: string;
    seat: number;
    handCount: number;
    calledLast: boolean;
    finished: boolean;
  }[];
  /** Engine-level catch candidates: at one card, uncalled. Host applies the time window. */
  catchablePlayerIds: string[];
  /** Only meaningful when it is the viewer's turn. */
  yourTurn: {
    canPlay: boolean;
    canDraw: boolean;
    canPass: boolean;
  };
}
