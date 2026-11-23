/** Intents, rejections, snapshots, emotes, leave/close. */

import { C, makeRoom, rig } from './helpers.js';

describe('intents', () => {
  it('accepts a legal play, broadcasts events with per-player views, drops duplicates', () => {
    const { room, sink, humans } = makeRoom({ humans: 2, ready: true, start: true });
    // Rig a deterministic turn: host-1 (seat 0) has a playable heart.
    rig(room, {
      hands: [[C('H', '2'), C('H', '9')], [C('S', 'K'), C('S', 'Q')]],
      topCard: C('H', '7'),
      currentSeat: 0,
    });
    const human = humans[0]!;
    const other = humans[1]!;
    room.handleMessage(human.playerId, {
      t: 'intent',
      clientSeq: 1,
      action: { type: 'play', cardId: C('H', '2').id },
    });

    const events = sink.messagesTo(other.playerId).filter((m) => m.t === 'events');
    expect(events.length).toBeGreaterThanOrEqual(2); // deal + play
    const playMsg = events[events.length - 1]!;
    if (playMsg.t === 'events') {
      expect(playMsg.events.some((e) => e.type === 'played')).toBe(true);
      expect(playMsg.view.you.hand).toHaveLength(2); // the other player did not play
      expect(playMsg.seq).toBe(1);
    }
    const before = sink.messagesTo(other.playerId).length;
    // Duplicate sequence number: silently dropped (idempotent retry).
    room.handleMessage(human.playerId, {
      t: 'intent',
      clientSeq: 1,
      action: { type: 'play', cardId: C('H', '2').id },
    });
    room.handleMessage(human.playerId, {
      t: 'intent',
      clientSeq: 0,
      action: { type: 'play', cardId: C('H', '2').id },
    });
    expect(sink.messagesTo(other.playerId).length).toBe(before);
  });

  it('rejects wrong-turn and illegal intents with engine reason codes', () => {
    const { room, sink, humans } = makeRoom({ humans: 2, ready: true, start: true });
    const state = room.state!;
    const currentId = state.players[state.currentSeat]!.id;
    const current = humans.find((h) => h.playerId === currentId)!;
    const notCurrent = humans.find((h) => h.playerId !== currentId)!;

    const cardId = state.players.find((p) => p.id === currentId)!.hand[0]!.id;
    room.handleMessage(notCurrent.playerId, {
      t: 'intent',
      clientSeq: 1,
      action: { type: 'play', cardId },
    });
    expect(sink.lastTo(notCurrent.playerId)).toMatchObject({ t: 'rejected', reason: 'NOT_YOUR_TURN' });

    const ghostId = state.players.find((p) => p.id !== currentId)!.hand[0]!.id;
    room.handleMessage(current.playerId, {
      t: 'intent',
      clientSeq: 1,
      action: { type: 'play', cardId: ghostId },
    });
    expect(sink.lastTo(current.playerId)).toMatchObject({ t: 'rejected', reason: 'ILLEGAL_CARD' });
  });

  it('answers ping with pong and snapshot on request', () => {
    const { room, sink, humans } = makeRoom({ humans: 2, ready: true, start: true });
    const me = humans[0]!;
    room.handleMessage(me.playerId, { t: 'ping', ts: 42 });
    expect(sink.lastTo(me.playerId)).toMatchObject({ t: 'pong', ts: 42 });
    room.handleMessage(me.playerId, { t: 'requestSnapshot' });
    const snap = sink.lastTo(me.playerId);
    expect(snap?.t).toBe('snapshot');
    if (snap?.t === 'snapshot') {
      expect(snap.seq).toBe(room.state!.seq);
      expect(snap.view.you.id).toBe(me.playerId);
    }
  });

  it('rate-limits emotes but broadcasts allowed ones', () => {
    const { room, sink, humans } = makeRoom({ humans: 2 });
    const [a, b] = humans;
    room.handleMessage(a!.playerId, { t: 'emote', emoteId: 'clap' });
    expect(sink.lastTo(b!.playerId)).toMatchObject({ t: 'emote', from: a!.playerId, emoteId: 'clap' });
    room.handleMessage(a!.playerId, { t: 'emote', emoteId: 'fire' });
    expect(sink.lastTo(a!.playerId)).toMatchObject({ t: 'rejected', reason: 'RATE_LIMITED' });
  });
});

describe('leave and close', () => {
  it('host leaving the lobby closes the room', () => {
    const { room, sink, humans } = makeRoom({ humans: 2 });
    room.handleMessage(humans[0]!.playerId, { t: 'leave' });
    expect(room.closed).toBe(true);
    expect(sink.lastTo(humans[1]!.playerId)).toMatchObject({ t: 'error', code: 'ROOM_CLOSED' });
  });

  it('a mid-game leave hands the seat to a bot (no handback)', () => {
    const { room, sink, humans } = makeRoom({ humans: 3, ready: true, start: true });
    const leaver = humans[1]!;
    room.handleMessage(leaver.playerId, { t: 'leave' });
    expect(
      sink.messagesTo(humans[0]!.playerId).some(
        (m) => m.t === 'playerStatus' && m.playerId === leaver.playerId && m.status === 'bot',
      ),
    ).toBe(true);
    // Rejoining with the old seat token is refused.
    expect(room.join({ name: 'Back', avatarId: 'av1' }, leaver.seatToken)).toEqual({
      ok: false,
      reason: 'BAD_SEAT_TOKEN',
    });
  });
});
