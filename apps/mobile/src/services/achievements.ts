/** V1 achievements catalog & evaluation (spec §9.13.4). */

export interface AchievementDef {
  id: string;
  icon: string;
  titleKey: string;
  descKey: string;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'first_win', icon: '👑', titleKey: 'achievements.firstWinTitle', descKey: 'achievements.firstWinDesc' },
  { id: 'games_5', icon: '🃏', titleKey: 'achievements.games5Title', descKey: 'achievements.games5Desc' },
  { id: 'games_25', icon: '🌟', titleKey: 'achievements.games25Title', descKey: 'achievements.games25Desc' },
  { id: 'streak_3', icon: '🔥', titleKey: 'achievements.streak3Title', descKey: 'achievements.streak3Desc' },
  { id: 'streak_7', icon: '🏆', titleKey: 'achievements.streak7Title', descKey: 'achievements.streak7Desc' },
  { id: 'comeback_kid', icon: '⚡', titleKey: 'achievements.comebackTitle', descKey: 'achievements.comebackDesc' },
  { id: 'eight_wonder', icon: '8️⃣', titleKey: 'achievements.eightWonderTitle', descKey: 'achievements.eightWonderDesc' },
  { id: 'switch_master', icon: '✦', titleKey: 'achievements.switchMasterTitle', descKey: 'achievements.switchMasterDesc' },
  { id: 'catch_master', icon: '🎯', titleKey: 'achievements.catchMasterTitle', descKey: 'achievements.catchMasterDesc' },
  { id: 'fast_win', icon: '⏱️', titleKey: 'achievements.fastWinTitle', descKey: 'achievements.fastWinDesc' },
] as const;

export interface AchievementCheckContext {
  gamesPlayed: number;
  gamesWon: number;
  streak: number;
  bestStreak: number;
  catchesMade: number;
  won: boolean;
  variant: 'switch' | 'crazy8';
  turnsPlayed?: number;
  maxHandSize?: number;
  wonWithWildEight?: boolean;
  wonWithPowerCard?: boolean;
  alreadyUnlocked: readonly string[];
}

export function evaluateAchievements(ctx: AchievementCheckContext): string[] {
  const existing = new Set(ctx.alreadyUnlocked);
  const unlocked: string[] = [];

  const maybeAdd = (id: string, condition: boolean): void => {
    if (condition && !existing.has(id)) {
      existing.add(id);
      unlocked.push(id);
    }
  };

  maybeAdd('first_win', ctx.gamesWon >= 1);
  maybeAdd('games_5', ctx.gamesPlayed >= 5);
  maybeAdd('games_25', ctx.gamesPlayed >= 25);
  maybeAdd('streak_3', ctx.streak >= 3 || ctx.bestStreak >= 3);
  maybeAdd('streak_7', ctx.streak >= 7 || ctx.bestStreak >= 7);
  maybeAdd('comeback_kid', ctx.won && (ctx.maxHandSize ?? 0) >= 10);
  maybeAdd('eight_wonder', ctx.won && ctx.variant === 'crazy8' && Boolean(ctx.wonWithWildEight));
  maybeAdd('switch_master', ctx.won && ctx.variant === 'switch' && Boolean(ctx.wonWithPowerCard));
  maybeAdd('catch_master', ctx.catchesMade >= 5);
  maybeAdd('fast_win', ctx.won && ctx.turnsPlayed !== undefined && ctx.turnsPlayed > 0 && ctx.turnsPlayed <= 8);

  return unlocked;
}
