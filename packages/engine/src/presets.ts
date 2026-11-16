import type { RuleConfig, Variant } from './types';

export interface PresetDef {
  id: string;
  variant: Variant;
  label: string;
  /** Builds the concrete rules for a table of `playerCount` (decks, hand size). */
  build(playerCount: number): RuleConfig;
}

/** Fresh copy each call — callers may mutate the returned rules freely. */
function classicSwitchPowers(): RuleConfig['switch'] {
  return {
    two: { enabled: true, draw: 2 },
    three: { enabled: true, draw: 3 },
    stackPenalties: 'twoAndThree',
    ace: { enabled: true, effect: 'wildSuit', aceOfSpadesDraws: 0 },
    jack: { enabled: true, effect: 'skip' },
    king: { enabled: true, effect: 'reverse' },
    questionCards: { enabled: true, ranks: ['Q', '8'] },
    questionAnswerRule: 'sameSuitOrQuestion',
    questionFailPenalty: 1,
    reverseIsSkipInTwoPlayer: true,
  };
}

/** Spec §5.5: "crazy8.classic" — deal 7 each for 2 players, 5 for 3-6. */
export function crazy8Classic(playerCount: number): RuleConfig {
  return {
    presetId: 'crazy8.classic',
    handSize: playerCount === 2 ? 7 : 5,
    decks: playerCount > 5 ? 2 : 1,
    drawMode: 'drawUntilPlayable',
    maxDrawsPerTurn: 5,
    startCardMustBePlain: true,
    reshuffleDiscardWhenEmpty: true,
    wildRank: '8',
    switch: {
      two: { enabled: false, draw: 2 },
      three: { enabled: false, draw: 3 },
      stackPenalties: 'off',
      ace: { enabled: false, effect: 'wildSuit', aceOfSpadesDraws: 0 },
      jack: { enabled: false, effect: 'skip' },
      king: { enabled: false, effect: 'reverse' },
      questionCards: { enabled: false, ranks: [] },
      questionAnswerRule: 'sameSuitOrQuestion',
      questionFailPenalty: 1,
      reverseIsSkipInTwoPlayer: true,
    },
    callLastRequired: false,
    callLastPenalty: 2,
    cannotFinishOnPowerCard: true,
    winCondition: 'firstOut',
    turnTimerSeconds: null,
  };
}

/** Spec §5.5: "switch.classic" — the defaults in the rules table. */
export function switchClassic(playerCount: number): RuleConfig {
  return {
    presetId: 'switch.classic',
    handSize: 4,
    decks: playerCount > 5 ? 2 : 1,
    drawMode: 'drawOneThenPlayOrPass',
    maxDrawsPerTurn: 5,
    startCardMustBePlain: true,
    reshuffleDiscardWhenEmpty: true,
    wildRank: null,
    switch: classicSwitchPowers(),
    callLastRequired: true,
    callLastPenalty: 2,
    cannotFinishOnPowerCard: true,
    winCondition: 'firstOut',
    turnTimerSeconds: null,
  };
}

/** "switch.simple" — only 2, A, J, K active; no stacking, no question cards. */
export function switchSimple(playerCount: number): RuleConfig {
  return {
    ...switchClassic(playerCount),
    presetId: 'switch.simple',
    switch: {
      ...classicSwitchPowers(),
      three: { enabled: false, draw: 3 },
      stackPenalties: 'off',
      questionCards: { enabled: false, ranks: [] },
    },
  };
}

/** "switch.hardcore" — stacking on, Ace of spades draws 5, strict finishing. */
export function switchHardcore(playerCount: number): RuleConfig {
  return {
    ...switchClassic(playerCount),
    presetId: 'switch.hardcore',
    switch: {
      ...classicSwitchPowers(),
      ace: { enabled: true, effect: 'wildSuit', aceOfSpadesDraws: 5 },
    },
  };
}

export const PRESETS: readonly PresetDef[] = [
  { id: 'crazy8.classic', variant: 'crazy8', label: 'Crazy Eights', build: crazy8Classic },
  { id: 'switch.classic', variant: 'switch', label: 'Switch (Classic)', build: switchClassic },
  { id: 'switch.simple', variant: 'switch', label: 'Switch (Simple)', build: switchSimple },
  { id: 'switch.hardcore', variant: 'switch', label: 'Switch (Hardcore)', build: switchHardcore },
];

/** Resolves a preset id to concrete rules for a given table size. */
export function buildPresetRules(presetId: string, playerCount: number): RuleConfig {
  const preset = PRESETS.find((p) => p.id === presetId);
  if (!preset) {
    throw new Error(`Unknown preset: ${presetId}. Known: ${PRESETS.map((p) => p.id).join(', ')}`);
  }
  return preset.build(playerCount);
}
