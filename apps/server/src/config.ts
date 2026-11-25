/** Environment-driven server configuration (spec §7). Secrets only via env. */

export interface ServerConfig {
  port: number;
  host: string;
  jwtSecret: string;
  /** CORS origin (undefined = allow all, dev only). */
  origin: string | undefined;
  /** Prisma/Postgres URL; when absent, the in-memory user store is used. */
  databaseUrl: string | undefined;
  maxRooms: number;
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace';
  /** Disconnect grace before a bot takes over (§4.3: 20s default). */
  disconnectTimeoutMs: number;
  /** Fixed bot delay (tests); undefined = human-like 700–1600ms. */
  botDelayMs: number | undefined;
  accessTokenTtlSec: number;
  refreshTokenTtlSec: number;
}

function num(env: Record<string, string | undefined>, key: string, fallback: number): number {
  const raw = env[key];
  const parsed = raw === undefined ? NaN : Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  const jwtSecret = env['JWT_SECRET'];
  if (!jwtSecret || jwtSecret.length < 16) {
    throw new Error(
      'JWT_SECRET must be set (>= 16 chars). Generate one with: openssl rand -hex 32',
    );
  }
  const logLevelRaw = env['LOG_LEVEL'] ?? 'info';
  const logLevels = ['silent', 'fatal', 'error', 'warn', 'info', 'debug', 'trace'] as const;
  const logLevel = (logLevels as readonly string[]).includes(logLevelRaw)
    ? (logLevelRaw as ServerConfig['logLevel'])
    : 'info';
  return {
    port: num(env, 'PORT', 4000),
    host: env['HOST'] ?? '0.0.0.0',
    jwtSecret,
    origin: env['ORIGIN'],
    databaseUrl: env['DATABASE_URL'],
    maxRooms: num(env, 'MAX_ROOMS', 5_000),
    logLevel,
    disconnectTimeoutMs: num(env, 'DISCONNECT_TIMEOUT_MS', 20_000),
    botDelayMs: env['BOT_DELAY_MS'] !== undefined ? num(env, 'BOT_DELAY_MS', 0) : undefined,
    accessTokenTtlSec: num(env, 'ACCESS_TOKEN_TTL_SEC', 900),
    refreshTokenTtlSec: num(env, 'REFRESH_TOKEN_TTL_SEC', 60 * 60 * 24 * 30),
  };
}
