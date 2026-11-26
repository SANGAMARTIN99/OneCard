/** Fastify REST app (spec §7): device auth, profile, stats, daily reward. */

import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { z } from 'zod';
import { issueTokens, verifyToken } from './auth.js';
import type { ServerConfig } from './config.js';
import { Metrics } from './metrics.js';
import type { UserRecord, UserStore } from './users.js';

const deviceIdSchema = z.string().min(8).max(64);
const profilePatchSchema = z
  .strictObject({
    name: z
      .string()
      .min(1)
      .max(24)
      .regex(/^[\p{L}\p{N} .'-]+$/u, 'letters, numbers and spaces only')
      .optional(),
    avatarId: z.string().regex(/^av\d{1,2}$/).optional(),
  })
  .refine((v) => v.name !== undefined || v.avatarId !== undefined, { message: 'nothing to update' });

const refreshSchema = z.strictObject({ refreshToken: z.string().min(20) });

/** Minimal name blocklist (basic abuse control, §7). */
const BLOCKED_NAMES = ['fuck', 'shit', 'bitch', 'asshole', 'cunt', 'dick', 'bastard'];

function cleanName(name: string): boolean {
  const lower = name.toLowerCase();
  return !BLOCKED_NAMES.some((word) => lower.includes(word));
}

function publicProfile(user: UserRecord) {
  return {
    id: user.id,
    name: user.name,
    avatarId: user.avatarId,
    xp: user.xp,
    level: user.level,
    coins: user.coins,
    streak: user.streak,
  };
}

export interface AppDeps {
  userStore: UserStore;
  /** Live room count for the /metrics endpoint (wired by realtime). */
  activeRooms?: () => number;
}

export async function buildApp(config: ServerConfig, deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: config.logLevel, redact: ['req.headers.authorization'] },
  });
  const metrics = new Metrics();
  app.decorate('metrics', metrics);

  await app.register(helmet);
  // `origin: undefined` is invalid in @fastify/cors; unset means allow-all (dev).
  await app.register(cors, { origin: config.origin ?? true });
  await app.register(rateLimit, { global: true, max: 100, timeWindow: '1 minute' });

  app.setErrorHandler((error: FastifyError, _request, reply) => {
    app.log.error({ err: error }, 'request failed');
    reply.status(error.statusCode ?? 500).send({
      error: error.statusCode === 400 ? 'BAD_REQUEST' : 'INTERNAL',
      message: error.statusCode === 400 ? (error.message ?? 'Bad request') : 'Something went wrong on our side.',
    });
  });

  // --- auth ---------------------------------------------------------------

  app.post<{ Body: unknown }>(
    '/auth/device',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = deviceIdSchema.safeParse((request.body as { deviceId?: unknown })?.deviceId);
      if (!parsed.success) {
        return reply.status(400).send({ error: 'BAD_REQUEST', message: 'deviceId must be 8-64 characters' });
      }
      const existing = await deps.userStore.findByDeviceId(parsed.data);
      const user = existing ?? (await deps.userStore.createUser(parsed.data));
      const tokens = await issueTokens(config, user.id);
      return { ...tokens, profile: publicProfile(user) };
    },
  );

  app.post<{ Body: unknown }>('/auth/refresh', async (request, reply) => {
    const parsed = refreshSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'BAD_REQUEST', message: 'refreshToken required' });
    }
    const verified = await verifyToken(config, parsed.data.refreshToken, 'refresh');
    if (!verified) return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Invalid refresh token' });
    const user = await deps.userStore.getUser(verified.userId);
    if (!user) return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Unknown user' });
    const tokens = await issueTokens(config, user.id);
    return { ...tokens, profile: publicProfile(user) };
  });

  // --- auth guard -----------------------------------------------------------

  app.decorateRequest('userId', '');
  app.addHook('preHandler', async (request, reply) => {
    // Guard /me and /me/* — but NOT /metrics.
    if (!/^\/me(\/|$)/.test(request.url)) return;
    const header = request.headers.authorization;
    if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
      return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Bearer token required' });
    }
    const verified = await verifyToken(config, header.slice('Bearer '.length), 'access');
    if (!verified) return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Invalid token' });
    request.userId = verified.userId;
  });

  // --- profile --------------------------------------------------------------

  app.get('/me', async (request, reply) => {
    const user = await deps.userStore.getUser(request.userId);
    if (!user) return reply.status(404).send({ error: 'NOT_FOUND', message: 'User not found' });
    return { profile: publicProfile(user) };
  });

  app.patch<{ Body: unknown }>('/me', async (request, reply) => {
    const parsed = profilePatchSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'BAD_REQUEST',
        message: parsed.error.issues[0]?.message ?? 'invalid profile',
      });
    }
    if (parsed.data.name !== undefined && !cleanName(parsed.data.name)) {
      return reply.status(400).send({ error: 'BAD_REQUEST', message: 'Please pick a friendlier name.' });
    }
    const user = await deps.userStore.updateUser(request.userId, parsed.data);
    if (!user) return reply.status(404).send({ error: 'NOT_FOUND', message: 'User not found' });
    return { profile: publicProfile(user) };
  });

  app.get('/me/stats', async (request) => {
    const stats = await deps.userStore.getStats(request.userId);
    return { stats };
  });

  app.post('/me/daily-reward', async (request) => {
    // The server clock decides eligibility — the client clock is untrusted (§7).
    const result = await deps.userStore.claimDailyReward(request.userId);
    const user = await deps.userStore.getUser(request.userId);
    return { claimed: result.ok, reward: result, profile: user ? publicProfile(user) : null };
  });

  // --- ops ------------------------------------------------------------------

  app.get('/health', () => ({ ok: true, uptime: process.uptime() }));

  app.get('/metrics', async (_request, reply) => {
    reply.header('content-type', 'text/plain; version=0.0.4');
    return metrics.render(deps.activeRooms?.() ?? -1);
  });

  return app;
}

