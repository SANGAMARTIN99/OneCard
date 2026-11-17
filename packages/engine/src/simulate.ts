import { botChooseAction } from './bots';
import { createRng } from './cards';
import { applyAction, createGame } from './game';
import { assertCardConservation } from './invariant';
import type { Action, BotLevel, GameEvent, GameState, RuleConfig, Variant } from './types';

export interface SimulateOptions {
  variant: Variant;
  rules: RuleConfig;
  playerIds: string[];
  /** Distinct seeds make distinct games; the same seed replays identically. */
  seed: string;
  level?: BotLevel;
  /** Safety cap on applied actions (spec: 2,000). */
  maxActions?: number;
  /** Check the full card-conservation invariant after every action. */
  checkEachAction?: boolean;
  /** Resume from an existing state (used by host-side bot-takeover tests). */
  initialState?: GameState;
}

export interface SimulationResult {
  state: GameState;
  events: GameEvent[];
  actions: number;
  endedByCap: boolean;
}

/**
 * Runs a full bot-vs-bot game. After every action each bot gets a chance to
 * catch a forgotten "One Card!" call (the engine exposes the candidates; the
 * host applies the real time window in live games).
 */
export function simulateBotGame(opts: SimulateOptions): SimulationResult {
  const rng = createRng(opts.seed);
  const level = opts.level ?? 'normal';
  const maxActions = opts.maxActions ?? 2000;
  let state =
    opts.initialState ??
    createGame(
      { variant: opts.variant, rules: opts.rules, players: opts.playerIds.map((id) => ({ id })), rngSeed: opts.seed },
      rng,
    );
  const events: GameEvent[] = [];
  let actions = 0;

  while (state.phase === 'playing' && actions < maxActions) {
    // Out-of-turn catch opportunities for every bot.
    if (state.rules.callLastRequired) {
      for (const player of state.players) {
        if (player.hand.length !== 1 || player.calledLast) continue;
        for (const other of state.players) {
          if (other.id === player.id) continue;
          const maybeCatch = botChooseAction(state, other.id, level, rng);
          if (maybeCatch && maybeCatch.type === 'catchLast') {
            const result = applyAction(state, other.id, maybeCatch, rng);
            if (result.ok) {
              state = result.value.state;
              events.push(...result.value.events);
              actions += 1;
            }
            break;
          }
          if (rng() < 0.5) break; // only probe one other bot per candidate
        }
      }
    }
    if (state.phase !== 'playing') break;

    const current = state.players[state.currentSeat]!;
    const action: Action | null = botChooseAction(state, current.id, level, rng);
    if (!action) throw new Error(`bot ${current.id} has no legal action at seq ${state.seq}`);
    const result = applyAction(state, current.id, action, rng);
    if (!result.ok) {
      throw new Error(
        `bot ${current.id} chose illegal action ${JSON.stringify(action)} at seq ${state.seq}: ${result.code}`,
      );
    }
    state = result.value.state;
    events.push(...result.value.events);
    actions += 1;
    if (opts.checkEachAction) assertCardConservation(state);
  }

  assertCardConservation(state);
  return { state, events, actions, endedByCap: state.phase !== 'finished' };
}
