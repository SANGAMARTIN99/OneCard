/** Lobby flow: joins, readiness, host-only controls, game start, deal events. */

import type { GameEvent } from '@onecard/engine';
import { makeRoom } from './helpers.js';

describe('lobby', () => {
  it('joins players, tracks readiness, and broadcasts room state', () => {
    const { room, sink, humans } = makeRoom({ humans: 3 });
    expect(humans).toHaveLength(3);
    expect(room.status).toBe('lobby');
    room.handleMessage(humans[1]!.playerId, { t: 'ready', ready: true });
    const last = sink.lastTo(humans[0]!.playerId);
    expect(last?.t).toBe('roomState');
    if (last?.t === 'roomState') {
      expect(last.room.seats.find((s) => s.playerId === humans[1]!.playerId)?.ready).toBe(true);
      expect(last.room.seats.find((s) => s.playerId === humans[0]!.playerId)?.ready).toBe(false);
      expect(last.room.hostPlayerId).toBe(humans[0]!.playerId);
      expect(last.room.code).toBe('KD4X');
    }
  });

  it('rejects joins when the game already started and when the room is full', () => {
    const { room } = makeRoom({ humans: 2, maxPlayers: 2, ready: true, start: true });
    expect(room.join({ name: 'Late', avatarId: 'av9' })).toEqual({ ok: false, reason: 'GAME_STARTED' });

    const { room: fullRoom } = makeRoom({ humans: 2, maxPlayers: 2 });
    expect(fullRoom.join({ name: 'Third', avatarId: 'av9' })).toEqual({ ok: false, reason: 'ROOM_FULL' });
  });

  it('addBot/removePlayer/startGame are host-only', () => {
    const { room, sink, humans } = makeRoom({ humans: 2 });
    room.handleMessage(humans[1]!.playerId, { t: 'addBot', level: 'easy' });
    expect(sink.lastTo(humans[1]!.playerId)).toMatchObject({ t: 'rejected', reason: 'NOT_HOST' });
    room.handleMessage(humans[1]!.playerId, { t: 'startGame' });
    expect(sink.lastTo(humans[1]!.playerId)).toMatchObject({ t: 'rejected', reason: 'NOT_HOST' });
    room.handleMessage(humans[1]!.playerId, { t: 'removePlayer', playerId: humans[0]!.playerId });
    expect(sink.lastTo(humans[1]!.playerId)).toMatchObject({ t: 'rejected', reason: 'NOT_HOST' });
    room.handleMessage(humans[0]!.playerId, { t: 'addBot', level: 'normal' });
    const view = room.roomView();
    expect(view.seats.filter((s) => s.isBot)).toHaveLength(1);
    expect(view.seats.find((s) => s.isBot)?.botLevel).toBe('normal');
  });

  it('refuses to start until everyone is ready and there are two seats', () => {
    const { room, sink, humans } = makeRoom({ humans: 2, ready: false });
    room.startGame(humans[0]!.playerId);
    expect(sink.lastTo(humans[0]!.playerId)).toMatchObject({ t: 'rejected', reason: 'NOT_READY' });
    const { room: solo } = makeRoom({ humans: 1, ready: true });
    solo.startGame('host-1');
    expect(solo.status).toBe('lobby');
  });

  it('starts and broadcasts deal events with other players card ids hidden', () => {
    const { room, sink, humans } = makeRoom({ humans: 2, bots: 1, ready: true, start: true });
    expect(room.status).toBe('playing');
    const dealMsg = sink.messagesTo(humans[0]!.playerId).find((m) => m.t === 'events');
    expect(dealMsg).toBeDefined();
    if (dealMsg?.t === 'events') {
      type Dealt = Extract<GameEvent, { type: 'dealt' }>;
      const dealt = dealMsg.events.filter((e): e is Dealt => e.type === 'dealt');
      const own = dealt.find((e) => e.playerId === humans[0]!.playerId);
      const other = dealt.filter((e) => e.playerId !== humans[0]!.playerId);
      expect(own?.cardIds).toHaveLength(4); // switch.classic hand size
      for (const event of other) expect(event.cardIds).toEqual([]);
      expect(dealMsg.view.you.hand).toHaveLength(4);
      expect(dealMsg.view.players.every((p) => !('hand' in p))).toBe(true);
    }
    const state = room.state!;
    expect(state.players).toHaveLength(3);
    expect(state.players.every((p) => p.hand.length === 4)).toBe(true);
  });
});
