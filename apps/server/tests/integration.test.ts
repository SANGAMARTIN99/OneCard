/**
 * Spec §7 integration: four real socket clients play a full game; one
 * disconnects mid-game (bot takeover), reconnects with the seat token, and
 * the game finishes with stats + XP granted. Includes the secrecy check.
 */

import { switchClassic } from '@onecard/engine';
import { authDevice, startTestServer, type TestServer } from './helpers.js';
import { TestPlayer } from './player.js';

let server: TestServer;

afterEach(async () => {
  if (server) await server.close();
});

it('plays a full 4-player game with a mid-game disconnect and reconnect', async () => {
  // Seeded host RNG: deterministic deal and turn order (spec §7 "full seeded game").
  server = await startTestServer({}, 'int-seed-1');
  const [t1o, t2o, t3o, t4o] = await Promise.all(
    ['int-a-0001', 'int-b-0002', 'int-c-0003', 'int-d-0004'].map((d) => authDevice(server.baseUrl, d)),
  );
  const [t1, t2, t3, t4] = [t1o!, t2o!, t3o!, t4o!];
  const p1 = new TestPlayer(server.baseUrl, t1, { name: 'Amina' });
  const p2 = new TestPlayer(server.baseUrl, t2, { name: 'Brian' });
  const p3 = new TestPlayer(server.baseUrl, t3, { name: 'Chidi' });
  const p4 = new TestPlayer(server.baseUrl, t4, { name: 'Dalia' });

  const step = <T>(name: string, promise: Promise<T>): Promise<T> =>
    promise.catch((err: Error) => {
      console.error('STEP FAILED:', name);
      throw err;
    });

  await Promise.all([p1.hello(), p2.hello(), p3.hello(), p4.hello()]);
  p1.send({ t: 'createRoom', rules: switchClassic(4), maxPlayers: 4, isPrivate: false });
  const roomState = await step('roomState', p1.log.waitFor((m) => m.t === 'roomState'));
  const code = roomState.t === 'roomState' ? roomState.room.code : '';
  for (const player of [p2, p3, p4]) player.send({ t: 'joinRoom', code });
  await step('guest welcome', Promise.all([p2, p3, p4].map((p) => p.log.waitFor((m) => m.t === 'welcome'))));
  for (const player of [p1, p2, p3, p4]) player.send({ t: 'ready', ready: true });
  await step(
    'all ready',
    p1.log.waitFor(
      (m) =>
        m.t === 'roomState' &&
        m.room.status === 'lobby' &&
        m.room.seats.length === 4 &&
        m.room.seats.every((s) => s.ready),
    ),
  );
  p1.send({ t: 'startGame' });
  await step('deal', Promise.all([p1, p2, p3, p4].map((p) => p.log.waitFor((m) => m.t === 'events'))));

  // Let the game run; after a few actions, hard-disconnect player 3.
  await step('seq>3', p1.log.waitFor((m) => m.t === 'events' && m.seq > 3, 15_000));
  p3.socket.disconnect();

  // The others see the disconnect, then the bot takes the seat (200ms).
  await step(
    'disconnected status',
    p1.log.waitFor((m) => m.t === 'playerStatus' && m.playerId === p3.playerId && m.status === 'disconnected'),
  );
  await step(
    'bot status',
    p1.log.waitFor((m) => m.t === 'playerStatus' && m.playerId === p3.playerId && m.status === 'bot'),
  );
  expect(p3.playerId).toBeTruthy();

  // Give the bot a couple of turns, then reconnect with the seat token.
  await step('seq>6', p1.log.waitFor((m) => m.t === 'events' && m.seq > 6, 15_000));
  const p3b = new TestPlayer(server.baseUrl, t3, { name: 'Chidi' });
  // Continue the intent sequence: the host drops clientSeq <= lastClientSeq
  // (idempotent retries), so a resumed seat must not reset its counter.
  p3b.clientSeq = p3.clientSeq;
  await step('resume hello', p3b.hello(p3.seatToken ?? undefined));
  await step('resume snapshot', p3b.log.waitFor((m) => m.t === 'snapshot'));
  // The seat is handed back at the start of the player's next turn — unless
  // the seeded game already finished while the seat was bot-held.
  if (p3b.view?.phase !== 'finished') {
    await p3b.log.waitFor(
      (m) => m.t === 'playerStatus' && m.playerId === p3.playerId && m.status === 'connected',
      20_000,
    );
  }

  // The game finishes; every connected player sees the finished view.
  const finished = await Promise.race(
    [p1, p2, p4, p3b].map((p) => p.log.waitFor((m) => m.t === 'events' && m.view.phase === 'finished', 60_000)),
  );
  expect(finished.t).toBe('events');

  // Result recording + XP (server-side only, §7).
  const results = server.userStore.recordedResults();
  expect(results).toHaveLength(1);
  const result = results[0]!;
  expect(result.players).toHaveLength(4);
  expect(result.winners.length).toBeGreaterThanOrEqual(1);
  const allUsers = await Promise.all([t1, t2, t3, t4].map((t) => server.userStore.getUser(t.userId)));
  const winnerIds = new Set(result.players.filter((p) => p.won).map((p) => p.userId));
  for (const user of allUsers) {
    if (!user) continue;
    if (winnerIds.has(user.id)) expect(user.xp).toBe(80); // 50 + 10×3
    else expect(user.xp).toBe(15);
  }
  const stats = await server.userStore.getStats(t1.userId);
  expect(stats.gamesPlayed).toBe(1);

  for (const player of [p1, p2, p4, p3b]) player.close();

  // ----- secrecy (§7): no other player's cards ever reached player 1 -----
  const room = server.manager.getByCode(code);
  expect(room).toBeDefined();
  const finalState = room!.state!;
  const othersFinalHands = finalState.players
    .filter((p) => p.id !== p1.playerId)
    .flatMap((p) => p.hand.map((c) => c.id));
  const json = JSON.stringify(p1.log.messages);
  for (const secretId of othersFinalHands) {
    expect(json).not.toContain(secretId);
  }
  for (const message of p1.log.messages) {
    if (message.t === 'events' || message.t === 'snapshot') {
      expect(message.view.players.every((p) => !('hand' in p))).toBe(true);
      // Drawn cards only ever carry a count.
      for (const event of message.t === 'events' ? message.events : []) {
        if (event.type === 'drawn' && event.playerId !== p1.playerId) {
          expect(event.count).toBeGreaterThanOrEqual(0);
        }
      }
    }
  }
}, 120_000);
