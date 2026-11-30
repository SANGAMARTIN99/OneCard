/** Device identity + guest profile bootstrap (§3 anonymous accounts). */

const ADJ = ['Swift', 'Calm', 'Bold', 'Sunny', 'Clever', 'Kind', 'Lucky', 'Brave'];
const NOUN = ['Zebra', 'Falcon', 'Baobab', 'River', 'Star', 'Drum', 'Lion', 'Acacia'];

export function guestName(): string {
  const a = ADJ[Math.floor(Math.random() * ADJ.length)]!;
  const n = NOUN[Math.floor(Math.random() * NOUN.length)]!;
  return `${a} ${n}`;
}

/** Stable anonymous device id (spec: UUID in secure storage; v1: storage). */
export function deviceId(): string {
  try {
    const key = 'device-id';
    const existing = localGet(key);
    if (existing) return existing;
    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `dev-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    localSet(key, id);
    return id;
  } catch {
    return 'dev-fallback-0001';
  }
}

// Minimal storage shim decoupled from MMKV import cycles.
function localGet(key: string): string | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('../services/storage') as { getStore: () => KV };
    return mod.getStore().getString(key);
  } catch {
    return memory.get(key);
  }
}

function localSet(key: string, value: string): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('../services/storage') as { getStore: () => KV };
    mod.getStore().set(key, value);
  } catch {
    memory.set(key, value);
  }
}

interface KV {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
}

const memory = new Map<string, string>();

/** Creates the local guest profile on first launch. */
export function ensureProfile(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('../services/storage') as {
      loadProfile: () => { name: string; avatarId: string; deviceId: string } | null;
      saveProfile: (p: unknown) => void;
    };
    if (!mod.loadProfile()) {
      mod.saveProfile({
        name: guestName(),
        avatarId: `av${Math.floor(Math.random() * 12) + 1}`,
        deviceId: deviceId(),
        xp: 0,
        level: 1,
        coins: 0,
        streak: 0,
        gamesPlayed: 0,
        gamesWon: 0,
      });
    }
  } catch {
    // Tests: in-memory profile only.
  }
}
