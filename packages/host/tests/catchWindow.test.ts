/**
 * Turn timers, bot takeover, reconnect handback, and the "One Card!" catch
 * window — driven with fake timers (spec §7 backend tests).
 */

import { C, makeRoom, rig } from './helpers.js';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('catch window (spec §5.5)', () => {
  it('catch inside the window applies the penalty', () => {
    const { room, sink, humans } = makeRoom({ humans: 3, ready: true, start: true });
    rig(room, {
      hands: [[C('H', '2'), C('H', '9')], [C('S', 'K'), C('S', 'Q')], [C('D', '4'), C('D', '5')]],
      topCard: C('H', '7'),
      currentSeat: 0,
    });
    room.handleMessage(humans[0]!.playerId, {
      t: 'intent',
      clientSeq: 1,
      action: { type: 'play', cardId: C('H', '2').id },
    });
    expect(
      sink.messagesTo(humans[1]!.playerId).some((m) => m.t === 'events' && m.events.some((e) => e.type === 'played')),
    ).toBe(true);

    vi.advanceTimersByTime(1_000); // inside the 3s window
    room.handleMessage(humans[1]!.playerId, {
      t: 'intent',
      clientSeq: 1,
      action: { type: 'catchLast', targetId: humans[0]!.playerId },
    });
    expect(
      sink.messagesTo(humans[0]!.playerId).some((m) => m.t === 'events' && m.events.some((e) => e.type === 'caught')),
    ).toBe(true);
    expect(room.state!.players[0]!.hand.length).toBe(3); // 1 left + penalty 2
  });

  it('catch after the window is rejected with OUT_OF_CATCH_WINDOW', () => {
    const { room, sink, humans } = makeRoom({ humans: 3, ready: true, start: true });
    rig(room, {
      hands: [[C('H', '2'), C('H', '9')], [C('S', 'K'), C('S', 'Q')], [C('D', '4'), C('D', '5')]],
      topCard: C('H', '7'),
      currentSeat: 0,
    });
    room.handleMessage(humans[0]!.playerId, {
      t: 'intent',
      clientSeq: 1,
      action: { type: 'play', cardId: C('H', '2').id },
    });
    vi.advanceTimersByTime(3_100); // window closed
    room.handleMessage(humans[1]!.playerId, {
      t: 'intent',
      clientSeq: 1,
      action: { type: 'catchLast', targetId: humans[0]!.playerId },
    });
    expect(sink.lastTo(humans[1]!.playerId)).toMatchObject({
      t: 'rejected',
      reason: 'OUT_OF_CATCH_WINDOW',
    });
    expect(room.state!.players[0]!.hand.length).toBe(1); // untouched
  });

  it('the player can still call inside the window; the catch then fails', () => {
    const { room, sink, humans } = makeRoom({ humans: 3, ready: true, start: true });
    rig(room, {
      hands: [[C('H', '2'), C('H', '9')], [C('S', 'K'), C('S', 'Q')], [C('D', '4'), C('D', '5')]],
      topCard: C('H', '7'),
      currentSeat: 0,
    });
    room.handleMessage(humans[0]!.playerId, {
      t: 'intent',
      clientSeq: 1,
      action: { type: 'play', cardId: C('H', '2').id },
    });
    vi.advanceTimersByTime(500);
    room.handleMessage(humans[0]!.playerId, { t: 'intent', clientSeq: 2, action: { type: 'callLast' } });
    expect(
      sink.messagesTo(humans[0]!.playerId).some((m) => m.t === 'events' && m.events.some((e) => e.type === 'lastCalled')),
    ).toBe(true);
    // The call closed the window; a catch now fails.
    room.handleMessage(humans[1]!.playerId, {
      t: 'intent',
      clientSeq: 1,
      action: { type: 'catchLast', targetId: humans[0]!.playerId },
    });
    expect(sink.lastTo(humans[1]!.playerId)).toMatchObject({
      t: 'rejected',
      reason: 'OUT_OF_CATCH_WINDOW',
    });
    expect(room.state!.players[0]!.hand.length).toBe(1);
  });
});
