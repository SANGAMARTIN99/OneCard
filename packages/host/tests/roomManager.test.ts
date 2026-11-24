/** RoomManager: unique codes, capacity, registry removal, expiry sweeps. */
import { switchClassic } from '@onecard/engine';

import { RoomManager } from '../src/roomManager.js';
import { defaultHostDeps, type GameSummary } from '../src/index.js';
import { makeDeps, makeSink, rig, C } from './helpers.js';

describe('RoomManager', () => {
  it('creates rooms with valid unique codes and registers them', () => {
    const manager = new RoomManager(makeDeps('mgr'), {});
    const a = manager.create(
      { profile: { name: 'A', avatarId: 'av1' }, variant: 'switch', rules: switchClassic(3), maxPlayers: 4, isPrivate: false },
      makeSink(),
    );
    const b = manager.create(
      { profile: { name: 'B', avatarId: 'av1' }, variant: 'switch', rules: switchClassic(3), maxPlayers: 4, isPrivate: false },
      makeSink(),
    );
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) {
      expect(a.room.code).not.toBe(b.room.code);
      expect(manager.getByCode(a.room.code.toLowerCase())).toBe(a.room); // case-insensitive
      expect(manager.size).toBe(2);
      manager.remove(a.room.code);
      expect(manager.size).toBe(1);
    }
  });

  it('enforces the room cap with a friendly rejection', () => {
    const manager = new RoomManager(makeDeps('cap'), { maxRooms: 1 });
    const first = manager.create(
      { profile: { name: 'A', avatarId: 'av1' }, variant: 'switch', rules: switchClassic(3), maxPlayers: 2, isPrivate: false },
      makeSink(),
    );
    const second = manager.create(
      { profile: { name: 'B', avatarId: 'av1' }, variant: 'switch', rules: switchClassic(3), maxPlayers: 2, isPrivate: false },
      makeSink(),
    );
    expect(first.ok).toBe(true);
    expect(second).toEqual({ ok: false, reason: 'RATE_LIMITED' });
  });

  it('sweeps lobby-idle and post-game rooms', () => {
    vi.useFakeTimers();
    try {
      const manager = new RoomManager(makeDeps('sweep'), { lobbyIdleMs: 1_000, finishedIdleMs: 2_000 });
      const idle = manager.create(
        { profile: { name: 'A', avatarId: 'av1' }, variant: 'switch', rules: switchClassic(3), maxPlayers: 4, isPrivate: false },
        makeSink(),
      );
      vi.advanceTimersByTime(1_500);
      expect(manager.sweep()).toBe(1);
      expect(manager.size).toBe(0);
      expect(idle.ok && idle.room.closed).toBe(true);

      // A finished room expires after its post-game window.
      const summaries: GameSummary[] = [];
      const sink = makeSink((s) => summaries.push(s as GameSummary));
      const finished = manager.create(
        { profile: { name: 'A', avatarId: 'av1' }, variant: 'switch', rules: switchClassic(3), maxPlayers: 4, isPrivate: false },
        sink,
      );
      if (finished.ok) {
        const room = finished.room;
        room.handleMessage(finished.playerId, { t: 'addBot', level: 'easy' });
        room.handleMessage(finished.playerId, { t: 'addBot', level: 'easy' });
        room.startGame(finished.playerId);
        // Host plays their last card → instant win.
        rig(room, {
          hands: [[C('H', '9')], [C('S', '2'), C('S', '3')], [C('D', '2'), C('D', '3')]],
          topCard: C('H', '7'),
          currentSeat: 0,
        });
        room.handleMessage(finished.playerId, {
          t: 'intent',
          clientSeq: 1,
          action: { type: 'play', cardId: C('H', '9').id },
        });
        expect(room.status).toBe('finished');
        expect(summaries).toHaveLength(1);
        vi.advanceTimersByTime(2_500);
        expect(manager.sweep()).toBe(1);
        expect(manager.size).toBe(0);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('removes rooms from the registry when they close', () => {
    const manager = new RoomManager(defaultHostDeps(), {});
    const created = manager.create(
      { profile: { name: 'A', avatarId: 'av1' }, variant: 'switch', rules: switchClassic(3), maxPlayers: 4, isPrivate: false },
      makeSink(),
    );
    if (created.ok) {
      created.room.handleMessage(created.playerId, { t: 'leave' }); // host leaves the lobby
      expect(manager.size).toBe(0);
    }
  });
});
