/** Turn timers, disconnect takeover, reconnect handback, full bot games. */

import { switchClassic } from '@onecard/engine';
import type { GameSummary } from '../src/index.js';
import { C, makeRoom, makeSink, rig } from './helpers.js';

const timerRules = { ...switchClassic(3), turnTimerSeconds: 5 };

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('turn timers (spec §4.3)', () => {
  it('auto-plays for an idle human on the first miss', () => {
    const { room, sink, humans } = makeRoom({
      rules: timerRules,
      humans: 2,
      ready: true,
      start: true,
    });
    rig(room, {
      hands: [[C('H', '2'), C('H', '9')], [C('S', 'K'), C('S', 'Q')]],
      topCard: C('H', '7'),
      currentSeat: 0,
    });
    const me = humans[0]!.playerId;
    expect(sink.messagesTo(me).some((m) => m.t === 'turnTimer')).toBe(true);

    vi.advanceTimersByTime(5_000);
    // Miss #1: the bot logic covered the turn — events were broadcast.
    expect(
      sink.messagesTo(me).some((m) => m.t === 'events' && m.events.some((e) => e.type === 'played')),
    ).toBe(true);
    expect(room.state!.currentSeat).not.toBe(0);
  });

  it('takes the seat over after two missed timers', async () => {
    const { room, sink, humans } = makeRoom({
      rules: timerRules,
      humans: 2,
      bots: 2,
      ready: true,
      start: true,
      roomOptions: { botDelay: () => 50 },
    });
    rig(room, {
      hands: [
        [C('H', '2'), C('H', '9'), C('H', 'J')],
        [C('S', 'K'), C('S', 'Q'), C('S', '2')],
        [C('D', '4'), C('D', '5'), C('D', '7')],
        [C('C', '9'), C('C', '10'), C('C', '6')],
      ],
      topCard: C('H', '7'),
      currentSeat: 0,
    });
    const me = humans[0]!.playerId;
    // First miss, then bots play, then the human's turn comes again → miss 2.
    for (let i = 0; i < 400 && room.status === 'playing'; i++) {
      await vi.advanceTimersByTimeAsync(250);
    }
    const status = sink.messagesTo(me).find(
      (m) => m.t === 'playerStatus' && m.playerId === me && m.status === 'bot',
    );
    expect(status).toBeDefined();
  });
});

describe('disconnect takeover and reconnect (spec §4.3)', () => {
  it('a bot takes over after the grace period and hands back on return', async () => {
    // Two humans: the first observes the status broadcasts for the second.
    const { room, sink, humans } = makeRoom({
      rules: timerRules,
      humans: 2,
      bots: 2,
      ready: true,
      start: true,
      roomOptions: { botDelay: () => 50, disconnectTimeoutMs: 200 },
    });
    const me = humans[1]!;
    const observer = humans[0]!;
    rig(room, {
      hands: [
        [C('H', '2'), C('H', '9'), C('H', 'J')],
        [C('S', 'K'), C('S', 'Q'), C('S', '4')],
        [C('D', '4'), C('D', '5'), C('D', '7')],
        [C('C', '9'), C('C', '10'), C('C', '6')],
      ],
      topCard: C('H', '7'),
      currentSeat: 2, // a bot's turn
    });

    room.handleDisconnect(me.playerId);
    expect(
      sink.messagesTo(observer.playerId).some(
        (m) => m.t === 'playerStatus' && m.playerId === me.playerId && m.status === 'disconnected',
      ),
    ).toBe(true);

    vi.advanceTimersByTime(250); // past the 200ms grace
    expect(
      sink.messagesTo(observer.playerId).some(
        (m) => m.t === 'playerStatus' && m.playerId === me.playerId && m.status === 'bot',
      ),
    ).toBe(true);

    // Reconnect with the seat token: snapshot + connected.
    const resumed = room.join({ name: 'Player 2', avatarId: 'av2' }, me.seatToken);
    expect(resumed.ok).toBe(true);
    expect(sink.messagesTo(me.playerId).some((m) => m.t === 'snapshot')).toBe(true);

    // Run bots until it is the human's turn: handback + a fresh turn timer.
    let handedBack = false;
    let timerForMe = false;
    for (let i = 0; i < 600 && room.status === 'playing' && !(handedBack && timerForMe); i++) {
      await vi.advanceTimersByTimeAsync(100);
      handedBack =
        handedBack ||
        sink.messagesTo(me.playerId).some(
          (m) => m.t === 'playerStatus' && m.playerId === me.playerId && m.status === 'connected',
        );
      timerForMe =
        timerForMe || sink.messagesTo(me.playerId).some((m) => m.t === 'turnTimer' && m.seat === 1);
    }
    expect(handedBack).toBe(true);
    expect(timerForMe).toBe(true);
  });
});

describe('full bot game', () => {
  it('plays to completion with one idle human and delivers a summary', async () => {
    const summaries: GameSummary[] = [];
    const sink = makeSink((s) => summaries.push(s as GameSummary));
    const { room } = makeRoom({
      sink,
      rules: timerRules,
      humans: 1,
      bots: 3,
      ready: true,
      start: true,
      roomOptions: { botDelay: () => 50, disconnectTimeoutMs: 200 },
    });
    for (let i = 0; i < 2_000 && room.status === 'playing'; i++) {
      await vi.advanceTimersByTimeAsync(250);
    }
    expect(room.status).toBe('finished');
    expect(summaries).toHaveLength(1);
    expect(summaries[0]!.winners.length).toBeGreaterThanOrEqual(1);
    expect(summaries[0]!.actionsApplied).toBeGreaterThan(10);
    expect(summaries[0]!.players).toHaveLength(4);

    // One-tap rematch (§9.13.5): the host restarts from the finished room.
    room.startGame('host-1');
    expect(room.status).toBe('playing');
    expect(room.state!.seq).toBe(0);
  });
});
