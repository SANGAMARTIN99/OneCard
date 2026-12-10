/** Client core: game store routing, event queue, LocalTransport end-to-end. */

import { createRng, switchClassic, type GameEvent } from '@onecard/engine';
import { LocalTransport } from '../src/transport/LocalTransport.js';
import { routeMessage, useGameStore, type GameStoreState } from '../src/game/gameStore.js';
import { EventQueue, EVENT_DURATIONS } from '../src/game/eventQueue.js';

function baseState(): GameStoreState {
  return useGameStore.getState();
}

describe('routeMessage', () => {
  it('routes welcome, roomState, events, and rejections', () => {
    const state = baseState();
    expect(routeMessage(state, { t: 'welcome', v: 1, playerId: 'p1', seatToken: 'token-123456' })).toEqual({
      playerId: 'p1',
      seatToken: 'token-123456',
    });
    const room = {
      code: 'KD4X',
      status: 'lobby',
      variant: 'switch',
      rules: switchClassic(3),
      maxPlayers: 4,
      isPrivate: false,
      hostPlayerId: 'p1',
      seats: [],
    } as const;
    expect(routeMessage(state, { t: 'roomState', room: room as never })).toEqual({ room });
    const events: GameEvent[] = [{ type: 'played', seq: 1, playerId: 'p1', card: { id: 'd0-H-2', suit: 'H', rank: '2' } }];
    const view = { seq: 1 } as never;
    expect(routeMessage(state, { t: 'events', seq: 1, events, view })).toEqual({
      view,
      pendingEvents: events,
    });
    expect(routeMessage(state, { t: 'rejected', clientSeq: 2, reason: 'NOT_YOUR_TURN' })).toEqual({
      lastReject: { clientSeq: 2, reason: 'NOT_YOUR_TURN' },
    });
  });

  it('accumulates player statuses, emotes, errors, and clock offset', () => {
    const state = baseState();
    const withStatus = routeMessage(state, { t: 'playerStatus', playerId: 'p2', status: 'bot' });
    expect(withStatus.playerStatuses).toEqual({ p2: 'bot' });
    const withEmote = routeMessage({ ...baseState(), emotes: [] }, {
      t: 'emote',
      from: 'p2',
      emoteId: 'fire',
    });
    expect(withEmote.emotes).toHaveLength(1);
    expect(withEmote.emotes?.[0]?.emoteId).toBe('fire');
    const withError = routeMessage(state, { t: 'error', code: 'ROOM_CLOSED', message: 'bye' });
    expect(withError.error).toEqual({ code: 'ROOM_CLOSED', message: 'bye' });
    const before = Date.now();
    const withPong = routeMessage(state, { t: 'pong', ts: before, serverNow: before + 120 });
    expect((withPong.clockOffsetMs as number) >= 100).toBe(true);
  });
});

describe('EventQueue', () => {
  it('plays events one at a time in order and calls onIdle when drained', async () => {
    const played: string[] = [];
    let idle = 0;
    const queue = new EventQueue({
      onEvent: async (event) => {
        played.push(event.type);
        await new Promise((resolve) => setTimeout(resolve, 5));
      },
      onIdle: () => {
        idle += 1;
      },
    });
    queue.enqueue([
      { type: 'played', seq: 1, playerId: 'a', card: { id: 'd0-H-2', suit: 'H', rank: '2' } },
      { type: 'turnPassed', seq: 1, seat: 1 },
    ]);
    queue.enqueue([{ type: 'passed', seq: 2, playerId: 'b' }]);
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(played).toEqual(['played', 'turnPassed', 'passed']);
    expect(idle).toBeGreaterThanOrEqual(1);
  });

  it('defines a duration for every event type the engine emits', () => {
    const eventTypes = [
      'dealt', 'played', 'drawn', 'penaltyApplied', 'suitChanged', 'directionReversed',
      'skipped', 'reshuffled', 'questionAsked', 'questionFailed', 'lastCalled', 'caught',
      'passed', 'turnPassed', 'finished',
    ] as const;
    for (const type of eventTypes) {
      expect(EVENT_DURATIONS[type]).toBeGreaterThan(0);
    }
  });
});

describe('LocalTransport (vs bots, Phase 3)', () => {
  it('creates a local table, delivers protocol messages, and plays to completion', async () => {
    const messages = [] as unknown[];
    const transport = new LocalTransport({
      rules: switchClassic(3),
      playerCount: 3,
      hostDeps: {
        clock: {
          now: () => Date.now(),
          setTimeout: (fn, ms) => setTimeout(fn, ms),
          clearTimeout: (h) => clearTimeout(h),
        },
        rng: createRng('local-transport'),
        randomToken: () => Math.random().toString(36).slice(2, 14),
      },
      roomOptions: { botDelay: () => 5 },
    });
    transport.onMessage((msg) => messages.push(msg));
    await transport.connect({ profile: { name: 'Amina', avatarId: 'av1' } });
    expect(messages.some((m) => (m as { t: string }).t === 'welcome')).toBe(true);
    expect(messages.some((m) => (m as { t: string }).t === 'roomState')).toBe(true);

    // The host player readies and starts; bots are already seated and ready.
    transport.send({ t: 'ready', ready: true });
    transport.send({ t: 'startGame' });

    // Auto-drive the human like the real client (play / draw / pass / catch).
    let clientSeq = 0;
    transport.onMessage((msg) => {
      if (msg.t !== 'events' && msg.t !== 'snapshot') return;
      const view = msg.view;
      if (view.phase !== 'playing' || view.currentSeat !== view.you.seat) return;
      const wilds = new Set(view.you.wildCardIds);
      const cardId = view.you.playableCardIds.find((id) => !wilds.has(id)) ?? view.you.playableCardIds[0];
      const action = cardId
        ? { type: 'play' as const, cardId, ...(wilds.has(cardId) ? { chosenSuit: 'S' as const } : {}), ...(view.you.hand.length === 2 ? { callLast: true } : {}) }
        : view.yourTurn.canDraw
          ? { type: 'draw' as const }
          : { type: 'pass' as const };
      transport.send({ t: 'intent', clientSeq: ++clientSeq, action });
    });

    // Wait for the game to finish.
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      const events = messages.filter((m) => (m as { t: string }).t === 'events');
      const last = events.at(-1) as { view?: { phase?: string } } | undefined;
      if (last?.view?.phase === 'finished') break;
    }
    const events = messages.filter((m) => (m as { t: string }).t === 'events');
    const last = events.at(-1) as { view: { phase: string; winners: string[]; players: { handCount: number }[] } };
    expect(last.view.phase).toBe('finished');
    expect(last.view.winners.length).toBeGreaterThanOrEqual(1);
    // Secrecy: the local human's own hand arrived in full; others are counts.
    expect(last.view.players.every((p) => !('hand' in p))).toBe(true);
    transport.disconnect();
  }, 40_000);
});
