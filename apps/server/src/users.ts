/**
 * User persistence (spec §7: PostgreSQL via Prisma in production; the
 * in-memory store backs tests and tiny deploys). Room state deliberately
 * stays in memory (packages/host) — only durable identity/progression
 * lives here.
 */

import type { Variant } from '@onecard/engine';
import { DAILY_BOT_XP_CAP, levelForXp, xpForGame } from './progression.js';

export interface UserRecord {
  id: string;
  deviceId: string;
  name: string;
  avatarId: string;
  xp: number;
  level: number;
  coins: number;
  streak: number;
  /** UTC day (YYYY-MM-DD) of the last daily-reward claim. */
  lastDailyAt: string | null;
  createdAt: number;
}

export interface VariantStats {
  played: number;
  won: number;
}

export interface StatsRecord {
  gamesPlayed: number;
  gamesWon: number;
  byVariant: Record<string, VariantStats>;
  fastestWinTurns: number | null;
  cardsPlayed: number;
}

export interface GameResultInput {
  roomCode: string;
  variant: Variant;
  rulesPresetId: string;
  startedAt: number;
  endedAt: number;
  turns: number;
  winners: string[];
  /** playerId → outcome, for stats and anti-abuse. */
  players: { playerId: string; won: boolean; stayed: boolean; isBot: boolean; userId?: string }[];
}

export interface DailyRewardResult {
  ok: boolean;
  coins: number;
  streak: number;
  day: number;
}

export interface UserStore {
  findByDeviceId(deviceId: string): Promise<UserRecord | null>;
  createUser(deviceId: string): Promise<UserRecord>;
  getUser(id: string): Promise<UserRecord | null>;
  updateUser(id: string, patch: { name?: string; avatarId?: string }): Promise<UserRecord | null>;
  getStats(userId: string): Promise<StatsRecord>;
  recordGameResult(result: GameResultInput): Promise<void>;
  claimDailyReward(userId: string): Promise<DailyRewardResult>;
}

const ADJ = ['Swift', 'Calm', 'Bold', 'Sunny', 'Clever', 'Kind', 'Lucky', 'Brave'];
const NOUN = ['Zebra', 'Falcon', 'Baobab', 'River', 'Star', 'Drum', 'Lion', 'Acacia'];

export function generateGuestName(rng: () => number = Math.random): string {
  const a = ADJ[Math.floor(rng() * ADJ.length)]!;
  const n = NOUN[Math.floor(rng() * NOUN.length)]!;
  return `${a} ${n}`;
}

export function defaultAvatarId(rng: () => number = Math.random): string {
  return `av${Math.floor(rng() * 12) + 1}`;
}

function utcDay(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

/** 7-day streak ladder (§9.13.1). */
const DAILY_COINS = [10, 15, 20, 25, 30, 40, 75];

const emptyStats = (): StatsRecord => ({
  gamesPlayed: 0,
  gamesWon: 0,
  byVariant: {},
  fastestWinTurns: null,
  cardsPlayed: 0,
});

/**
 * In-memory store with deterministic ids. Fine for tests and single-node
 * dev; production uses Postgres via Prisma (prisma/schema.prisma, DEPLOY.md).
 */
export class MemoryUserStore implements UserStore {
  private readonly users = new Map<string, UserRecord>();
  private readonly stats = new Map<string, StatsRecord>();
  private readonly results: GameResultInput[] = [];
  private readonly botXpToday = new Map<string, { day: string; xp: number }>();
  private idCounter = 0;

  constructor(private readonly now: () => number = Date.now) {}

  findByDeviceId(deviceId: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (user.deviceId === deviceId) return Promise.resolve({ ...user });
    }
    return Promise.resolve(null);
  }

  createUser(deviceId: string): Promise<UserRecord> {
    const id = `u${(this.idCounter += 1)}`;
    const user: UserRecord = {
      id,
      deviceId,
      name: generateGuestName(),
      avatarId: defaultAvatarId(),
      xp: 0,
      level: 1,
      coins: 0,
      streak: 0,
      lastDailyAt: null,
      createdAt: this.now(),
    };
    this.users.set(id, user);
    this.stats.set(id, emptyStats());
    return Promise.resolve({ ...user });
  }

  getUser(id: string): Promise<UserRecord | null> {
    const user = this.users.get(id);
    return Promise.resolve(user ? { ...user } : null);
  }

  updateUser(id: string, patch: { name?: string; avatarId?: string }): Promise<UserRecord | null> {
    const user = this.users.get(id);
    if (!user) return Promise.resolve(null);
    if (patch.name !== undefined) user.name = patch.name;
    if (patch.avatarId !== undefined) user.avatarId = patch.avatarId;
    return Promise.resolve({ ...user });
  }

  getStats(userId: string): Promise<StatsRecord> {
    const stats = this.stats.get(userId);
    return Promise.resolve(stats ? { ...stats, byVariant: { ...stats.byVariant } } : emptyStats());
  }

  recordGameResult(result: GameResultInput): Promise<void> {
    this.results.push(result);
    const humans = result.players.filter((p) => !p.isBot && p.userId);
    const isBotGame = result.players.some((p) => p.isBot);
    for (const player of humans) {
      const userId = player.userId!;
      const stats = this.stats.get(userId) ?? emptyStats();
      stats.gamesPlayed += 1;
      if (player.won) stats.gamesWon += 1;
      const variant = stats.byVariant[result.variant] ?? { played: 0, won: 0 };
      variant.played += 1;
      if (player.won) variant.won += 1;
      stats.byVariant[result.variant] = variant;
      if (player.won && (stats.fastestWinTurns === null || result.turns < stats.fastestWinTurns)) {
        stats.fastestWinTurns = result.turns;
      }
      this.stats.set(userId, stats);

      // XP: granted server-side only; bot games capped daily (§7).
      const user = this.users.get(userId);
      if (!user) continue;
      let xp = xpForGame({
        won: player.won,
        playerCount: result.players.length,
        isBotGame,
        stayed: player.stayed,
      });
      if (isBotGame && xp > 0) {
        const today = utcDay(this.now());
        const record = this.botXpToday.get(userId);
        const current = record?.day === today ? record.xp : 0;
        xp = Math.min(xp, Math.max(0, DAILY_BOT_XP_CAP - current));
        this.botXpToday.set(userId, { day: today, xp: current + xp });
      }
      user.xp += xp;
      user.level = levelForXp(user.xp);
    }
    return Promise.resolve();
  }

  claimDailyReward(userId: string): Promise<DailyRewardResult> {
    const user = this.users.get(userId);
    if (!user) return Promise.resolve({ ok: false, coins: 0, streak: 0, day: 0 });
    const today = utcDay(this.now());
    if (user.lastDailyAt === today) {
      return Promise.resolve({ ok: false, coins: 0, streak: user.streak, day: 0 });
    }
    const continuing = user.lastDailyAt !== null && dayDiff(user.lastDailyAt, today) === 1;
    user.streak = continuing ? user.streak + 1 : 1;
    const day = ((user.streak - 1) % 7) + 1;
    const coins = DAILY_COINS[day - 1]!;
    user.coins += coins;
    user.lastDailyAt = today;
    return Promise.resolve({ ok: true, coins, streak: user.streak, day });
  }

  /** Test/ops helper: recorded game results. */
  recordedResults(): readonly GameResultInput[] {
    return this.results;
  }
}

