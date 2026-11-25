/**
 * Server-side XP and level math (spec §7: granted server-side only).
 * Bot games grant reduced XP (capped daily) to avoid farming.
 */

/** Total XP required to *reach* a level: level n needs 50·n² cumulative XP. */
export function levelForXp(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1);
}

/** XP still needed to reach the next level (for the profile progress bar). */
export function xpToNextLevel(xp: number): { level: number; current: number; needed: number } {
  const level = levelForXp(xp);
  const currentLevelFloor = 50 * (level - 1) ** 2;
  const nextLevelFloor = 50 * level ** 2;
  return { level, current: xp - currentLevelFloor, needed: nextLevelFloor - currentLevelFloor };
}

export interface XpInput {
  won: boolean;
  playerCount: number;
  isBotGame: boolean;
  stayed: boolean; // connected at the end (leaving early forfeits XP)
}

/**
 * XP for one finished game. Win ≈ 50 + 10 per extra player; loss 15; bot
 * games halved and capped at 200/day (enforced by the user store).
 */
export function xpForGame(input: XpInput): number {
  if (!input.stayed) return 0;
  const base = input.won ? 50 + 10 * (input.playerCount - 1) : 15;
  return input.isBotGame ? Math.round(base / 2) : base;
}

/** Daily cap on bot-game XP (anti-farming, spec §7). */
export const DAILY_BOT_XP_CAP = 200;
