import type { Card, PendingPenalty, PendingPenaltyKind, Rank, RuleConfig, Variant } from './types';

/**
 * Variant-resolved view of `RuleConfig` used by the state machine.
 *
 * Crazy Eights ignores all Switch power cards (only `wildRank` is special);
 * Switch ignores `wildRank` (its wild is the Ace). This keeps one RuleConfig
 * shape for both variants without hardcoding behavior into the engine.
 */
export interface PowerRules {
  variant: Variant;
  /** Draw count for the 2 penalty (0 = disabled). */
  two: number;
  /** Draw count for the 3 penalty (0 = disabled). */
  three: number;
  aceWild: boolean;
  /** Extra draw count when the Ace of Spades is played (0 = off). */
  aceOfSpadesDraws: number;
  jackSkip: boolean;
  king: 'reverse' | 'skip' | 'none';
  /** Ranks that trigger a question (empty when disabled). */
  questionRanks: ReadonlySet<Rank>;
  questionFailPenalty: number;
  reverseIsSkipInTwoPlayer: boolean;
  /** Crazy Eights wild rank (null in Switch). */
  wildRank: Rank | null;
  stackPenalties: RuleConfig['switch']['stackPenalties'];
  cannotFinishOnPowerCard: boolean;
}

export function resolvePowers(variant: Variant, rules: RuleConfig): PowerRules {
  const s = rules.switch;
  if (variant === 'crazy8') {
    return {
      variant,
      two: 0,
      three: 0,
      aceWild: false,
      aceOfSpadesDraws: 0,
      jackSkip: false,
      king: 'none',
      questionRanks: new Set<Rank>(),
      questionFailPenalty: 0,
      reverseIsSkipInTwoPlayer: s.reverseIsSkipInTwoPlayer,
      wildRank: rules.wildRank,
      stackPenalties: 'off',
      cannotFinishOnPowerCard: rules.cannotFinishOnPowerCard,
    };
  }
  return {
    variant,
    two: s.two.enabled ? s.two.draw : 0,
    three: s.three.enabled ? s.three.draw : 0,
    aceWild: s.ace.enabled,
    aceOfSpadesDraws: s.ace.enabled ? s.ace.aceOfSpadesDraws : 0,
    jackSkip: s.jack.enabled,
    king: s.king.enabled ? s.king.effect : 'none',
    questionRanks: s.questionCards.enabled ? new Set(s.questionCards.ranks) : new Set<Rank>(),
    questionFailPenalty: s.questionCards.enabled ? s.questionFailPenalty : 0,
    reverseIsSkipInTwoPlayer: s.reverseIsSkipInTwoPlayer,
    wildRank: null,
    stackPenalties: s.stackPenalties,
    cannotFinishOnPowerCard: rules.cannotFinishOnPowerCard,
  };
}

/** Ranks that may be played to counter a pending penalty, per stacking mode. */
export function counterRanks(powers: PowerRules, pending: PendingPenalty): ReadonlySet<Rank> {
  const ranks = new Set<Rank>();
  if (powers.stackPenalties === 'off') return ranks;
  if (powers.two > 0) ranks.add('2');
  if (powers.three > 0) ranks.add('3');
  if (powers.stackPenalties === 'sameRank') {
    // Only a card of the same rank as the pending penalty may counter.
    if (pending.kind === 'two') return powers.two > 0 ? new Set<Rank>(['2']) : new Set<Rank>();
    if (pending.kind === 'three') return powers.three > 0 ? new Set<Rank>(['3']) : new Set<Rank>();
    // 'ace' and 'mixed' have no same-rank counter.
    return new Set<Rank>();
  }
  return ranks; // 'twoAndThree': any enabled 2 or 3 counters any pending penalty.
}

/** Merges pending penalty kinds when stacking (2 on 3 -> 'mixed', etc.). */
export function stackedKind(prev: PendingPenaltyKind, next: PendingPenaltyKind): PendingPenaltyKind {
  if (prev === next) return prev;
  return 'mixed';
}

/** Ranks with special power effects under the given rules (for finish restriction). */
export function powerRanks(powers: PowerRules): ReadonlySet<Rank> {
  const ranks = new Set<Rank>();
  if (powers.variant === 'crazy8') {
    if (powers.wildRank) ranks.add(powers.wildRank);
    return ranks;
  }
  if (powers.two > 0) ranks.add('2');
  if (powers.three > 0) ranks.add('3');
  if (powers.aceWild) ranks.add('A');
  if (powers.jackSkip) ranks.add('J');
  if (powers.king !== 'none') ranks.add('K');
  for (const r of powers.questionRanks) ranks.add(r);
  return ranks;
}

/** Draw count this card's play imposes on the next player (0 = none). */
export function penaltyDraw(powers: PowerRules, card: Card): number {
  if (powers.variant === 'crazy8') return 0;
  if (card.rank === '2' && powers.two > 0) return powers.two;
  if (card.rank === '3' && powers.three > 0) return powers.three;
  if (card.rank === 'A' && powers.aceOfSpadesDraws > 0 && card.suit === 'S') {
    return powers.aceOfSpadesDraws;
  }
  return 0;
}

/** Penalty kind a fresh penalty card creates. */
export function penaltyKind(card: Card): PendingPenaltyKind {
  if (card.rank === '2') return 'two';
  if (card.rank === '3') return 'three';
  return 'ace';
}

export function isWild(powers: PowerRules, card: Card): boolean {
  if (powers.variant === 'crazy8') return powers.wildRank !== null && card.rank === powers.wildRank;
  return powers.aceWild && card.rank === 'A';
}

export function isQuestion(powers: PowerRules, card: Card): boolean {
  return powers.questionRanks.has(card.rank);
}

/** True when the card has any special effect at all (start-card check). */
export function isPowerCard(powers: PowerRules, card: Card): boolean {
  if (powers.variant === 'crazy8') return isWild(powers, card);
  return (
    penaltyDraw(powers, card) > 0 ||
    isWild(powers, card) ||
    (powers.jackSkip && card.rank === 'J') ||
    (powers.king !== 'none' && card.rank === 'K') ||
    isQuestion(powers, card)
  );
}

/** Validates a RuleConfig; returns a list of human-readable errors (empty = ok). */
export function validateRuleConfig(rules: RuleConfig): string[] {
  const errors: string[] = [];
  const s = rules.switch;
  if (!Number.isInteger(rules.handSize) || rules.handSize < 3 || rules.handSize > 10) {
    errors.push(`handSize must be an integer in 3-10, got ${rules.handSize}`);
  }
  if (rules.decks !== 1 && rules.decks !== 2) errors.push('decks must be 1 or 2');
  if ((rules.maxDrawsPerTurn ?? 5) < 1) errors.push('maxDrawsPerTurn must be >= 1');
  if (s.two.enabled && (s.two.draw < 1 || s.two.draw > 52)) {
    errors.push('switch.two.draw must be 1-52');
  }
  if (s.three.enabled && (s.three.draw < 1 || s.three.draw > 52)) {
    errors.push('switch.three.draw must be 1-52');
  }
  if (s.ace.aceOfSpadesDraws < 0 || s.ace.aceOfSpadesDraws > 52) {
    errors.push('switch.ace.aceOfSpadesDraws must be 0-52');
  }
  if (s.questionCards.enabled && s.questionCards.ranks.length === 0) {
    errors.push('switch.questionCards.ranks must not be empty when enabled');
  }
  if (s.questionFailPenalty < 0) errors.push('switch.questionFailPenalty must be >= 0');
  if (rules.callLastPenalty < 0) errors.push('callLastPenalty must be >= 0');
  if (rules.turnTimerSeconds !== null && rules.turnTimerSeconds < 5) {
    errors.push('turnTimerSeconds must be null or >= 5');
  }
  if (!rules.presetId) errors.push('presetId must be set');
  return errors;
}
