/**
 * Server entry (spec §7): Fastify REST + Socket.IO realtime rooms.
 * Run with `pnpm --filter @onecard/server dev` (tsx watch).
 */

import { randomBytes, randomInt } from 'node:crypto';
import { Server as SocketServer } from 'socket.io';
import { defaultHostDeps, RoomManager, systemClock, type HostDeps } from '@onecard/host';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { attachRealtime } from './realtime.js';
import { MemoryUserStore } from './users.js';

/** Crypto-backed host deps: server RNG never uses Math.random (spec §3). */
function cryptoHostDeps(): HostDeps {
  const deps = defaultHostDeps();
  return {
    ...deps,
    clock: systemClock,
    rng: () => randomInt(1, 0x1_0000_0000) / 0x1_0000_0000,
    randomToken: () => randomBytes(16).toString('hex'),
  };
}

export interface RunningServer {
  port: number;
  close(): Promise<void>;
}

export async function startServer(): Promise<RunningServer> {
  const config = loadConfig();
  const userStore = new MemoryUserStore();
  const hostDeps = cryptoHostDeps();
  const manager = new RoomManager(hostDeps, { maxRooms: config.maxRooms });

  const app = await buildApp(config, {
    userStore,
    activeRooms: () => manager.size,
  });
  const io = new SocketServer(app.server, {
    cors: { origin: config.origin },
  });
  attachRealtime({ io, manager, userStore, config, metrics: app.metrics, logger: app.log });

  await app.listen({ port: config.port, host: config.host });
  const address = app.server.address();
  const port = typeof address === 'object' && address ? address.port : config.port;
  app.log.info({ port }, 'onecard server listening');

  const sweeper = setInterval(() => {
    const swept = manager.sweep();
    if (swept > 0) app.log.info({ swept }, 'swept expired rooms');
  }, 60_000);

  return {
    port,
    close: async () => {
      clearInterval(sweeper);
      await io.close();
      await app.close();
    },
  };
}

const isMain = process.argv[1]?.includes('index.ts');
if (isMain) {
  void startServer().catch((err) => {
    console.error('fatal:', err);
    process.exit(1);
  });
}
