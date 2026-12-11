/** Local progression, daily reward ladder, achievements, and cosmetic settings tests. */

import {
  canClaimDailyRewardLocal,
  claimDailyRewardLocal,
  DEFAULT_SETTINGS,
  getStore,
  recordLocalGameResult,
  saveProfile,
  useSettings,
} from '../src/services/storage.js';

function resetLocalState(): void {
  const store = getStore();
  store.delete('profile');
  store.delete('settings');
  saveProfile({
    name: 'Tester',
    avatarId: 'av1',
    deviceId: 'test-device',
    xp: 0,
    level: 1,
    coins: 0,
    streak: 0,
    gamesPlayed: 0,
    gamesWon: 0,
    bestStreak: 0,
    cardsPlayed: 0,
    fastestWinTurns: null,
    lastDailyDate: null,
    catchesMade: 0,
    unlockedAchievements: [],
  });
}

describe('Daily reward ladder', () => {
  beforeEach(() => {
    resetLocalState();
  });

  it('awards day 1 reward, prevents duplicate claim same UTC day, and increments on consecutive days', () => {
    const day1 = new Date('2026-05-01T10:00:00Z');
    expect(canClaimDailyRewardLocal(day1)).toBe(true);

    const first = claimDailyRewardLocal(day1);
    expect(first.claimed).toBe(true);
    expect(first.coinsAwarded).toBe(25);
    expect(first.xpAwarded).toBe(15);
    expect(first.streak).toBe(1);
    expect(canClaimDailyRewardLocal(day1)).toBe(false);

    const dup = claimDailyRewardLocal(new Date('2026-05-01T22:00:00Z'));
    expect(dup.claimed).toBe(false);
    expect(dup.alreadyClaimed).toBe(true);
    expect(dup.profile.coins).toBe(25);

    const day2 = new Date('2026-05-02T09:00:00Z');
    const second = claimDailyRewardLocal(day2);
    expect(second.claimed).toBe(true);
    expect(second.streak).toBe(2);
    expect(second.coinsAwarded).toBe(40);
    expect(second.xpAwarded).toBe(20);

    // Skipping a day resets streak to 1.
    const day4 = new Date('2026-05-04T09:00:00Z');
    const fourth = claimDailyRewardLocal(day4);
    expect(fourth.streak).toBe(1);
    expect(fourth.profile.bestStreak).toBe(2);
  });
});

describe('Local game result & achievements', () => {
  beforeEach(() => {
    resetLocalState();
  });

  it('grants XP, updates stats, and unlocks achievements', () => {
    const res = recordLocalGameResult({
      won: true,
      playersCount: 4,
      variant: 'crazy8',
      turnsPlayed: 6,
      cardsPlayed: 6,
      maxHandSize: 11,
      wonWithWildEight: true,
      catchesMade: 5,
    });

    expect(res.xpGained).toBeGreaterThan(0);
    expect(res.profile.gamesPlayed).toBe(1);
    expect(res.profile.gamesWon).toBe(1);
    expect(res.profile.fastestWinTurns).toBe(6);
    expect(res.profile.cardsPlayed).toBe(6);
    expect(res.newlyUnlockedAchievements).toEqual(
      expect.arrayContaining(['first_win', 'comeback_kid', 'eight_wonder', 'catch_master', 'fast_win']),
    );
  });
});

describe('Cosmetic & deck style settings', () => {
  it('persists cardStyle, equippedCardBack, equippedTableTheme, and equippedAvatarFrame', () => {
    expect(DEFAULT_SETTINGS.cardStyle).toBe('artisan');
    useSettings.getState().set('cardStyle', 'lounge');
    useSettings.getState().set('equippedCardBack', 'ruby');
    useSettings.getState().set('equippedTableTheme', 'midnight');
    useSettings.getState().set('equippedAvatarFrame', 'gold');

    const state = useSettings.getState();
    expect(state.cardStyle).toBe('lounge');
    expect(state.equippedCardBack).toBe('ruby');
    expect(state.equippedTableTheme).toBe('midnight');
    expect(state.equippedAvatarFrame).toBe('gold');
  });
});
