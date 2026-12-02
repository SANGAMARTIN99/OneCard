/** Starts game sessions: vs bots (local), create table, or join by code. */

import type { RuleConfig, Variant } from '@onecard/engine';
import type { BotLevel } from '@onecard/protocol';
import { LocalTransport } from '../transport/LocalTransport';
import { OnlineTransport } from '../transport/OnlineTransport';
import { useGameStore } from './gameStore';
import { useSettings } from '../services/storage';

export interface BotGameMode {
  kind: 'bots';
  playerCount: number;
  botLevel: BotLevel;
  variant: Variant;
  rules: RuleConfig;
}

export interface CreateOnlineMode {
  kind: 'online-create';
  url: string;
  token: string;
  rules: RuleConfig;
  maxPlayers: number;
  isPrivate: boolean;
}

export interface JoinOnlineMode {
  kind: 'online-join';
  url: string;
  token: string;
  code: string;
}

export type SessionMode = BotGameMode | CreateOnlineMode | JoinOnlineMode;

export interface SessionProfile {
  name: string;
  avatarId: string;
  seatToken?: string;
}

/** Creates a transport for the mode, attaches it to the store, and connects. */
export async function startSession(mode: SessionMode, profile: SessionProfile): Promise<void> {
  const store = useGameStore.getState();
  store.detach();
  const sound = useSettings.getState().sound;

  if (mode.kind === 'bots') {
    const transport = new LocalTransport({
      variant: mode.variant,
      rules: mode.rules,
      playerCount: mode.playerCount,
      botLevel: mode.botLevel,
    });
    store.attach(transport);
    await transport.connect({ profile });
    useGameStore.getState().send({ t: 'ready', ready: true });
    useGameStore.getState().send({ t: 'startGame' });
    return;
  }

  const transport = new OnlineTransport();
  store.attach(transport);
  await transport.connect({ url: mode.url, token: mode.token, profile, seatToken: profile.seatToken });
  if (mode.kind === 'online-create') {
    useGameStore.getState().send({
      t: 'createRoom',
      rules: mode.rules,
      maxPlayers: mode.maxPlayers,
      isPrivate: mode.isPrivate,
    });
  } else {
    useGameStore.getState().send({ t: 'joinRoom', code: mode.code.toUpperCase() });
    if (sound) {
      useGameStore.getState().send({ t: 'ping', ts: Date.now() }); // seed clock offset
    }
  }
}
