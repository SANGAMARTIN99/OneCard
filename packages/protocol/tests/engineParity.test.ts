/**
 * Engine ↔ protocol parity: the zod schemas must accept everything the
 * engine actually produces (views, events, rules), and the inferred wire
 * types must be assignable to (and from) the engine's types — compile-time
 * drift protection.
 */

import {
  applyAction,
  botChooseAction,
  createGame,
  createRng,
  toPlayerView,
  switchClassic,
  crazy8Classic,
  type Action as EngineAction,
  type GameEvent as EngineGameEvent,
  type PlayerView as EnginePlayerView,
  type RuleConfig as EngineRuleConfig,
  type Direction as EngineDirection,
  type PendingPenalty as EnginePenalty,
  type PendingQuestion as EngineQuestion,
  type Variant as EngineVariant,
  type BotLevel as EngineBotLevel,
} from '@onecard/engine';
import {
  actionSchema,
  gameEventSchema,
  playerViewSchema,
  ruleConfigSchema,
  type Action,
  type BotLevel,
  type Direction,
  type GameEvent,
  type PendingPenalty,
  type PendingQuestion,
  type PlayerView,
  type RuleConfig,
  type Variant,
} from '../src/index.js';

// --- compile-time compatibility (engine type → wire type and back) ---
const _engineAction: EngineAction = null as unknown as Action;
const _wireAction: Action = null as unknown as EngineAction;
const _engineView: EnginePlayerView = null as unknown as PlayerView;
const _wireView: PlayerView = null as unknown as EnginePlayerView;
const _engineEvent: EngineGameEvent = null as unknown as GameEvent;
const _wireEvent: GameEvent = null as unknown as EngineGameEvent;
const _engineRules: EngineRuleConfig = null as unknown as RuleConfig;
const _wireRules: RuleConfig = null as unknown as EngineRuleConfig;
const _engineDirection: EngineDirection = null as unknown as Direction;
const _enginePenalty: EnginePenalty = null as unknown as PendingPenalty;
const _engineQuestion: EngineQuestion = null as unknown as PendingQuestion;
const _engineVariant: EngineVariant = null as unknown as Variant;
const _engineBotLevel: EngineBotLevel = null as unknown as BotLevel;
void [_engineAction, _wireAction, _engineView, _wireView, _engineEvent, _wireEvent, _engineRules, _wireRules, _engineDirection, _enginePenalty, _engineQuestion, _engineVariant, _engineBotLevel];

describe('engine round-trip', () => {
  it('accepts the engine presets as rule configs', () => {
    for (const build of [switchClassic, crazy8Classic]) {
      for (const playerCount of [2, 3, 4, 5, 6]) {
        const rules = build(playerCount);
        expect(ruleConfigSchema.parse(rules)).toEqual(rules);
      }
    }
  });

  it('accepts views and events produced by a real game', () => {
    const rng = createRng('protocol-parity');
    let state = createGame(
      {
        variant: 'switch',
        rules: switchClassic(4),
        players: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }],
        rngSeed: 'protocol-parity',
        firstSeat: 0,
      },
      rng,
    );

    for (let step = 0; step < 60 && state.phase === 'playing'; step++) {
      const playerId = state.players[state.currentSeat]!.id;
      const action = botChooseAction(state, playerId, 'normal', createRng(`bot-${step}`));
      if (!action) break; // no legal action available
      // The wire schema must accept any action the engine's bots produce.
      expect(actionSchema.parse(action)).toEqual(action);

      const result = applyAction(state, playerId, action, createRng(`apply-${step}`));
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error(result.message);
      state = result.value.state;

      for (const event of result.value.events) {
        expect(gameEventSchema.parse(event)).toEqual(event);
      }
      for (const player of state.players) {
        const view = toPlayerView(state, player.id);
        expect(playerViewSchema.parse(view)).toEqual(view);
      }
    }
  });

  it('accepts every action shape the engine validates', () => {
    const actions: Action[] = [
      { type: 'play', cardId: 'd0-H-7' },
      { type: 'play', cardId: 'd0-C-A', chosenSuit: 'S' },
      { type: 'play', cardId: 'd0-D-2', callLast: true },
      { type: 'play', cardId: 'd0-S-8', chosenSuit: 'H', callLast: false },
      { type: 'draw' },
      { type: 'pass' },
      { type: 'callLast' },
      { type: 'catchLast', targetId: 'p3' },
    ];
    for (const action of actions) {
      expect(actionSchema.parse(action)).toEqual(action);
    }
  });
});
