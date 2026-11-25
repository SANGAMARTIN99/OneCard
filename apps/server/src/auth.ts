/** JWT auth for anonymous device accounts (spec §7). */

import { SignJWT, jwtVerify } from 'jose';
import type { ServerConfig } from './config.js';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

const secret = (config: ServerConfig) => new TextEncoder().encode(config.jwtSecret);

export async function issueTokens(
  config: ServerConfig,
  userId: string,
): Promise<TokenPair> {
  const make = (typ: 'access' | 'refresh', ttlSec: number) =>
    new SignJWT({ typ })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(`${ttlSec}s`)
      .sign(secret(config));
  const [accessToken, refreshToken] = await Promise.all([
    make('access', config.accessTokenTtlSec),
    make('refresh', config.refreshTokenTtlSec),
  ]);
  return { accessToken, refreshToken };
}

export async function verifyToken(
  config: ServerConfig,
  token: string,
  expected: 'access' | 'refresh',
): Promise<{ userId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, secret(config));
    if (payload.typ !== expected || typeof payload.sub !== 'string') return null;
    return { userId: payload.sub };
  } catch {
    return null;
  }
}
