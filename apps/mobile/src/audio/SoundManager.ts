/**
 * SoundManager (spec §9.11): play-by-key with per-category volume, respecting
 * the Settings toggles. v1 ships the manager with graceful no-asset
 * behavior: audio files must be licensed recordings (royalty-free or
 * original; licenses recorded in assets/LICENSES.md) — `play()` no-ops
 * until assets are added to SOURCES.
 */

import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';

export type SoundKey =
  | 'card_deal' | 'card_pick' | 'card_play' | 'card_draw' | 'shuffle'
  | 'your_turn' | 'penalty' | 'wild' | 'skip' | 'reverse' | 'last_card'
  | 'catch' | 'win' | 'lose' | 'ui_tap' | 'ui_toggle' | 'ui_back'
  | 'music_lobby';

type Category = 'ui' | 'cards' | 'music';

let enabled = { ui: true, cards: true, music: false };
const players = new Map<SoundKey, AudioPlayer>();

/**
 * Asset sources — intentionally empty until licensed audio lands
 * (each effect < 60 KB, AAC/OGG, per spec §9.11).
 */
const SOURCES: Partial<Record<SoundKey, string>> = {};

export function preload(): void {
  if (Platform.OS === 'web') return;
  for (const [key, source] of Object.entries(SOURCES) as [SoundKey, string][]) {
    try {
      players.set(key, createAudioPlayer({ uri: source }));
    } catch {
      // Asset missing on this build — play() will no-op.
    }
  }
}

export function setVolumes(opts: { ui?: boolean; cards?: boolean; music?: boolean }): void {
  enabled = { ...enabled, ...opts };
}

export function play(key: SoundKey): void {
  const category: Category = key.startsWith('ui_') ? 'ui' : key.startsWith('music_') ? 'music' : 'cards';
  if (!enabled[category]) return;
  const player = players.get(key);
  if (!player) return;
  try {
    void player.seekTo(0);
    void player.play();
  } catch {
    // Audio must never break the game.
  }
}

export function stopMusic(): void {
  try {
    players.get('music_lobby')?.pause();
  } catch {
    // Ignored.
  }
}
