/** Settings + local profile, persisted with react-native-mmkv (spec §3). */

import { create } from 'zustand';
import { evaluateAchievements } from './achievements';

interface KVStore {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  delete(key: string): void;
}

class MemoryStore implements KVStore {
  private readonly map = new Map<string, string>();
  getString(key: string): string | undefined {
    return this.map.get(key);
  }
  set(key: string, value: string): void {
    this.map.set(key, value);
  }
  delete(key: string): void {
    this.map.delete(key);
  }
}

let store: KVStore | null = null;

/** MMKV when available; in-memory fallback (tests, web, pre-native builds). */
export function getStore(): KVStore {
  if (store) return store;
  try {
    // react-native-mmkv v4 (Nitro) resolves as a value only at runtime.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-mmkv') as { MMKV: new (o: { id: string }) => KVStore };
    store = new mod.MMKV({ id: 'onecard' });
  } catch {
    store = new MemoryStore();
  }
  return store;
}

export type PlayStyle = 'tap' | 'drag' | 'both';
export type CardStyle = 'lounge' | 'artisan';
export type CardBackId = 'classic' | 'royal' | 'safari' | 'kente' | 'lattice' | 'ruby';
export type TableThemeId = 'emerald' | 'midnight' | 'crimson' | 'sahara';
export type AvatarFrameId = 'none' | 'gold' | 'emerald' | 'royal';

export interface Settings {
  sound: boolean;
  music: boolean;
  haptics: boolean;
  fourColorSuits: boolean;
  largeCards: boolean;
  powerHints: boolean;
  tapToConfirm: boolean;
  reduceMotion: boolean;
  dataSaver: boolean;
  language: 'en' | 'sw' | null;
  playStyle: PlayStyle;
  cardStyle: CardStyle;
  equippedCardBack: CardBackId;
  equippedTableTheme: TableThemeId;
  equippedAvatarFrame: AvatarFrameId;
  muteEmotes: boolean;
  onboardingComplete: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  music: false,
  haptics: true,
  fourColorSuits: false,
  largeCards: false,
  powerHints: true,
  tapToConfirm: false,
  reduceMotion: false,
  dataSaver: false,
  language: null,
  playStyle: 'both',
  cardStyle: 'artisan',
  equippedCardBack: 'kente',
  equippedTableTheme: 'emerald',
  equippedAvatarFrame: 'none',
  muteEmotes: false,
  onboardingComplete: false,
};

const SETTINGS_KEY = 'settings';
const PROFILE_KEY = 'profile';

export interface LocalProfile {
  name: string;
  avatarId: string;
  deviceId: string;
  xp: number;
  level: number;
  coins: number;
  streak: number;
  gamesPlayed: number;
  gamesWon: number;
  bestStreak?: number;
  cardsPlayed?: number;
  fastestWinTurns?: number | null;
  lastDailyDate?: string | null;
  catchesMade?: number;
  unlockedAchievements?: string[];
}

export function loadSettings(): Settings {
  const raw = getStore().getString(SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function loadProfile(): LocalProfile | null {
  const raw = getStore().getString(PROFILE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LocalProfile;
  } catch {
    return null;
  }
}

export function saveProfile(profile: LocalProfile): void {
  getStore().set(PROFILE_KEY, JSON.stringify(profile));
}

function getOrCreateProfile(): LocalProfile {
  const existing = loadProfile();
  if (existing) return existing;
  const fresh: LocalProfile = {
    name: 'Player',
    avatarId: 'av1',
    deviceId: 'local-device',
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
  };
  saveProfile(fresh);
  return fresh;
}

interface SettingsState extends Settings {
  set<K extends keyof Settings>(key: K, value: Settings[K]): void;
}

export const useSettings = create<SettingsState>((set, get) => ({
  ...loadSettings(),
  set(key, value) {
    set({ [key]: value } as Partial<Settings>);
    const state = get();
    const persisted: Settings = {
      sound: state.sound,
      music: state.music,
      haptics: state.haptics,
      fourColorSuits: state.fourColorSuits,
      largeCards: state.largeCards,
      powerHints: state.powerHints,
      tapToConfirm: state.tapToConfirm,
      reduceMotion: state.reduceMotion,
      dataSaver: state.dataSaver,
      language: state.language,
      playStyle: state.playStyle,
      cardStyle: state.cardStyle,
      equippedCardBack: state.equippedCardBack,
      equippedTableTheme: state.equippedTableTheme,
      equippedAvatarFrame: state.equippedAvatarFrame,
      muteEmotes: state.muteEmotes,
      onboardingComplete: state.onboardingComplete,
    };
    getStore().set(SETTINGS_KEY, JSON.stringify(persisted));
  },
}));

/** Local-only progression (server sync lands with online profiles, §5). */
export function levelForXpLocal(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1);
}

/** UTC date key (YYYY-MM-DD) for daily reward tracking (§7). */
export function utcDayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

const DAILY_COIN_LADDER = [25, 40, 60, 80, 100, 150, 250] as const;
const DAILY_XP_LADDER = [15, 20, 25, 30, 40, 50, 100] as const;

export interface DailyRewardClaimResult {
  claimed: boolean;
  alreadyClaimed: boolean;
  coinsAwarded: number;
  xpAwarded: number;
  streak: number;
  dayIndex: number;
  profile: LocalProfile;
}

export function canClaimDailyRewardLocal(now = new Date()): boolean {
  const profile = loadProfile();
  if (!profile) return true;
  return profile.lastDailyDate !== utcDayKey(now);
}

export function claimDailyRewardLocal(now = new Date()): DailyRewardClaimResult {
  const profile = getOrCreateProfile();
  const today = utcDayKey(now);
  if (profile.lastDailyDate === today) {
    const currentDayIndex = Math.max(0, ((profile.streak || 1) - 1) % 7);
    return {
      claimed: false,
      alreadyClaimed: true,
      coinsAwarded: 0,
      xpAwarded: 0,
      streak: profile.streak,
      dayIndex: currentDayIndex,
      profile,
    };
  }

  const yesterdayDate = new Date(now.getTime() - 86_400_000);
  const yesterday = utcDayKey(yesterdayDate);
  const nextStreak = profile.lastDailyDate === yesterday ? profile.streak + 1 : 1;
  const dayIndex = (nextStreak - 1) % 7;
  const coinsAwarded = DAILY_COIN_LADDER[dayIndex]!;
  const xpAwarded = DAILY_XP_LADDER[dayIndex]!;
  const newXp = profile.xp + xpAwarded;
  const updated: LocalProfile = {
    ...profile,
    xp: newXp,
    level: levelForXpLocal(newXp),
    coins: profile.coins + coinsAwarded,
    streak: nextStreak,
    bestStreak: Math.max(profile.bestStreak ?? 0, nextStreak),
    lastDailyDate: today,
  };
  saveProfile(updated);
  return {
    claimed: true,
    alreadyClaimed: false,
    coinsAwarded,
    xpAwarded,
    streak: nextStreak,
    dayIndex,
    profile: updated,
  };
}

export interface LocalGameResultInput {
  won: boolean;
  playersCount: number;
  variant: 'switch' | 'crazy8';
  turnsPlayed?: number;
  cardsPlayed?: number;
  maxHandSize?: number;
  wonWithWildEight?: boolean;
  wonWithPowerCard?: boolean;
  catchesMade?: number;
}

export interface LocalGameResultSummary {
  xpGained: number;
  leveledUp: boolean;
  newLevel: number;
  newlyUnlockedAchievements: string[];
  profile: LocalProfile;
}

export function recordLocalGameResult(input: LocalGameResultInput): LocalGameResultSummary {
  const profile = getOrCreateProfile();
  const prevLevel = levelForXpLocal(profile.xp);
  const rawXp = input.won ? 50 + 10 * Math.max(1, input.playersCount - 1) : 15;
  const xpGained = Math.round(rawXp * 0.75);
  const nextXp = profile.xp + xpGained;
  const newLevel = levelForXpLocal(nextXp);

  const nextGamesPlayed = profile.gamesPlayed + 1;
  const nextGamesWon = profile.gamesWon + (input.won ? 1 : 0);
  const nextCatches = (profile.catchesMade ?? 0) + (input.catchesMade ?? 0);
  const nextCardsPlayed = (profile.cardsPlayed ?? 0) + (input.cardsPlayed ?? 0);

  let nextFastestWin = profile.fastestWinTurns ?? null;
  if (input.won && input.turnsPlayed !== undefined && input.turnsPlayed > 0) {
    nextFastestWin = nextFastestWin === null ? input.turnsPlayed : Math.min(nextFastestWin, input.turnsPlayed);
  }

  const newlyUnlocked = evaluateAchievements({
    gamesPlayed: nextGamesPlayed,
    gamesWon: nextGamesWon,
    streak: profile.streak,
    bestStreak: profile.bestStreak ?? profile.streak,
    catchesMade: nextCatches,
    won: input.won,
    variant: input.variant,
    ...(input.turnsPlayed !== undefined ? { turnsPlayed: input.turnsPlayed } : {}),
    ...(input.maxHandSize !== undefined ? { maxHandSize: input.maxHandSize } : {}),
    ...(input.wonWithWildEight !== undefined ? { wonWithWildEight: input.wonWithWildEight } : {}),
    ...(input.wonWithPowerCard !== undefined ? { wonWithPowerCard: input.wonWithPowerCard } : {}),
    alreadyUnlocked: profile.unlockedAchievements ?? [],
  });

  const updated: LocalProfile = {
    ...profile,
    xp: nextXp,
    level: newLevel,
    coins: profile.coins + (input.won ? 20 : 5),
    gamesPlayed: nextGamesPlayed,
    gamesWon: nextGamesWon,
    cardsPlayed: nextCardsPlayed,
    fastestWinTurns: nextFastestWin,
    catchesMade: nextCatches,
    unlockedAchievements: [...(profile.unlockedAchievements ?? []), ...newlyUnlocked],
  };
  saveProfile(updated);

  return {
    xpGained,
    leveledUp: newLevel > prevLevel,
    newLevel,
    newlyUnlockedAchievements: newlyUnlocked,
    profile: updated,
  };
}
