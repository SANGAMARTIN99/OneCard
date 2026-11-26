/** Server test harness: in-process server, REST auth, message log. */

import { createRng } from '@onecard/engine';
import { defaultHostDeps, RoomManager, type RoomManager as Manager } from '@onecard/host';
import type { ServerMessage } from '@onecard/protocol';
import { Server as SocketServer } from 'socket.io';
import { buildApp, type AppDeps } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { attachRealtime } from '../src/realtime.js';
import { MemoryUserStore } from '../src/users.js';

const silentLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

export interface TestServer {
  baseUrl: string;
  userStore: MemoryUserStore;
  manager: Manager;
  close(): Promise<void>;
}

export async function startTestServer(
  overrides: Partial<Record<'DISCONNECT_TIMEOUT_MS' | 'BOT_DELAY_MS' | 'MAX_ROOMS', string>> = {},
  seed?: string,
): Promise<TestServer> {
  const env: Record<string, string | undefined> = {
    JWT_SECRET: 'test-secret-0123456789abcdef',
    PORT: '0',
    LOG_LEVEL: 'silent',
    DISCONNECT_TIMEOUT_MS: '200',
    BOT_DELAY_MS: '50',
    ...overrides,
  };
  const config = loadConfig(env);
  const userStore = new MemoryUserStore();
  const hostDeps = defaultHostDeps();
  if (seed !== undefined) {
    // Seeded host RNG → deterministic deals and first seats (spec §7).
    // Tokens must be unique after the host's `.slice(0, 12)` (player ids) and
    // satisfy the wire schema's min(8) length — so the counter comes first.
    hostDeps.rng = createRng(seed);
    let tokenCounter = 0;
    hostDeps.randomToken = () => `tk${(tokenCounter += 1).toString().padStart(8, '0')}`;
  }
  const manager = new RoomManager(hostDeps, { maxRooms: config.maxRooms });
  const deps: AppDeps = { userStore, activeRooms: () => manager.size };
  const app = await buildApp(config, deps);
  const io = new SocketServer(app.server, { cors: { origin: false } });
  attachRealtime({ io, manager, userStore, config, metrics: app.metrics, logger: silentLogger });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const address = app.server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    userStore,
    manager,
    close: async () => {
      await io.close();
      await app.close();
    },
  };
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  userId: string;
}

export async function authDevice(baseUrl: string, deviceId: string): Promise<AuthTokens> {
  const res = await fetch(`${baseUrl}/auth/device`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ deviceId }),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as {
    accessToken: string;
    refreshToken: string;
    profile: { id: string };
  };
  return { accessToken: body.accessToken, refreshToken: body.refreshToken, userId: body.profile.id };
}

/** Buffers every server message and lets tests await specific ones. */
export class MessageLog {
  readonly messages: ServerMessage[] = [];
  private readonly waiters: {
    predicate: (m: ServerMessage) => boolean;
    resolve: (m: ServerMessage) => void;
  }[] = [];

  attach(socket: SocketLike): void {
    socket.on('msg', (msg: ServerMessage) => {
      this.messages.push(msg);
      for (let i = this.waiters.length - 1; i >= 0; i--) {
        if (this.waiters[i]!.predicate(msg)) {
          this.waiters[i]!.resolve(msg);
          this.waiters.splice(i, 1);
        }
      }
    });
  }

  waitFor(predicate: (m: ServerMessage) => boolean, timeoutMs = 8_000): Promise<ServerMessage> {
    const found = this.messages.find(predicate);
    if (found) return Promise.resolve(found);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout waiting for message')), timeoutMs);
      this.waiters.push({
        predicate: (m) => {
          if (predicate(m)) {
            clearTimeout(timer);
            resolve(m);
            return true;
          }
          return false;
        },
        resolve,
      });
    });
  }
}

export interface SocketLike {
  on(event: string, handler: (msg: ServerMessage) => void): void;
  emit(event: string, msg: unknown): void;
  disconnect(): void;
}

import { io as ioClient, type Socket } from 'socket.io-client';

/** Raw socket connection with a JWT (or garbage) in the handshake. */
export function connectSocket(baseUrl: string, token: string): Socket {
  return ioClient(`${baseUrl}/play`, {
    auth: { token },
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
  });
}
