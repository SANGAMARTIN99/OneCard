/** Socket.IO realtime: auth, hello/create/join flows, validation, rate limits. */

import { switchClassic } from '@onecard/engine';
import { authDevice, connectSocket, startTestServer, type TestServer } from './helpers.js';
import { TestPlayer } from './player.js';

let server: TestServer;

afterEach(async () => {
  if (server) await server.close();
});

describe('socket auth', () => {
  it('rejects connections without a token', async () => {
    server = await startTestServer();
    const socket = connectSocket(server.baseUrl, '');
    const error = await new Promise<Error>((resolve) => socket.once('connect_error', resolve));
    expect(error.message).toContain('token');
    socket.disconnect();
  });

  it('rejects connections with an invalid token', async () => {
    server = await startTestServer();
    const socket = connectSocket(server.baseUrl, 'not-a-jwt');
    const error = await new Promise<Error>((resolve) => socket.once('connect_error', resolve));
    expect(error.message).toBeTruthy();
    socket.disconnect();
  });
});

describe('room lifecycle over sockets', () => {
  it('creates a room, joins by code, readies, and starts a game', async () => {
    server = await startTestServer();
    const [hostTokens, guestTokens] = await Promise.all([
      authDevice(server.baseUrl, 'rt-host-0001'),
      authDevice(server.baseUrl, 'rt-guest-0002'),
    ]);
    const host = new TestPlayer(server.baseUrl, hostTokens, { name: 'Amina', autoPlay: false });
    await host.hello();
    host.send({
      t: 'createRoom',
      rules: switchClassic(2),
      maxPlayers: 2,
      isPrivate: false,
    });
    const roomState = await host.log.waitFor((m) => m.t === 'roomState');
    expect(roomState.t).toBe('roomState');
    const code = roomState.t === 'roomState' ? roomState.room.code : '';
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);

    const guest = new TestPlayer(server.baseUrl, guestTokens, { name: 'Brian', autoPlay: false });
    await guest.hello();
    guest.send({ t: 'joinRoom', code: code.toLowerCase() }); // case-insensitive
    const guestWelcome = await guest.log.waitFor((m) => m.t === 'welcome');
    expect(guestWelcome.t).toBe('welcome');
    expect(guest.playerId).toBeTruthy();
    expect(guest.seatToken).toBeTruthy();

    host.send({ t: 'ready', ready: true });
    guest.send({ t: 'ready', ready: true });
    await host.log.waitFor(
      (m) => m.t === 'roomState' && m.room.seats.every((s) => s.ready || s.isBot),
    );

    host.send({ t: 'startGame' });
    const deal = await host.log.waitFor((m) => m.t === 'events');
    expect(deal.t).toBe('events');
    if (deal.t === 'events') {
      expect(deal.view.you.hand).toHaveLength(4);
      expect(deal.view.variant).toBe('switch');
    }
    const guestDeal = await guest.log.waitFor((m) => m.t === 'events');
    expect(guestDeal.t).toBe('events');

    // Ping/pong with server clock (skew handling, §11).
    host.send({ t: 'ping', ts: 123 });
    const pong = await host.log.waitFor((m) => m.t === 'pong');
    expect(pong.t === 'pong' && pong.ts).toBe(123);
    host.close();
    guest.close();
  });

  it('rejects invalid messages and unknown room codes with friendly errors', async () => {
    server = await startTestServer();
    const tokens = await authDevice(server.baseUrl, 'rt-err-0003');
    const player = new TestPlayer(server.baseUrl, tokens, { name: 'Amina', autoPlay: false });
    await player.hello();

    player.socket.emit('msg', { t: 'nonsense' });
    const invalid = await player.log.waitFor((m) => m.t === 'error' && m.code === 'INVALID_MESSAGE');
    expect(invalid.t).toBe('error');

    player.send({ t: 'joinRoom', code: 'ZZZZ' });
    const notFound = await player.log.waitFor((m) => m.t === 'error' && m.code === 'ROOM_NOT_FOUND');
    expect(notFound.t === 'error' && notFound.message).toContain('code');

    // Messages before joining a room.
    player.send({ t: 'ready', ready: true });
    const notInRoom = await player.log.waitFor((m) => m.t === 'error' && m.code === 'NOT_IN_ROOM');
    expect(notInRoom.t).toBe('error');
    player.close();
  });

  it('rate-limits intents beyond 10 per second per socket (§7)', async () => {
    server = await startTestServer();
    const tokens = await authDevice(server.baseUrl, 'rt-rate-0004');
    const player = new TestPlayer(server.baseUrl, tokens, { name: 'Amina', autoPlay: false });
    await player.hello();
    player.send({ t: 'createRoom', rules: switchClassic(2), maxPlayers: 6, isPrivate: false });
    await player.log.waitFor((m) => m.t === 'roomState');

    // 15 rapid intents: the bucket holds 10, so the tail must be rejected.
    for (let i = 0; i < 15; i++) {
      player.send({ t: 'intent', clientSeq: i + 1, action: { type: 'pass' } });
    }
    const rateLimited = await player.log.waitFor(
      (m) => m.t === 'error' && m.code === 'RATE_LIMITED',
      4_000,
    );
    expect(rateLimited.t).toBe('error');
    player.close();
  });
});
