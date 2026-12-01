/**
 * LocalTransport (spec §4, Phase 3): "Play vs Bots" runs the SAME
 * authoritative room controller (@onecard/host) in-process, bridged to the
 * game store over an in-memory link. Identical rules to online play.
 */

import type { Room} from '@onecard/host';
import { RoomManager, defaultHostDeps, type HostDeps, type RoomOptions } from '@onecard/host';
import { switchClassic, type RuleConfig, type Variant } from '@onecard/engine';
import type { ClientMessage, ServerMessage } from '@onecard/protocol';
import type { ConnectOptions, Transport, TransportStatus } from './Transport';

export interface LocalTransportOptions {
  variant?: Variant;
  rules?: RuleConfig;
  /** Seat count including the human (2–6). */
  playerCount?: number;
  botLevel?: 'easy' | 'normal' | 'hard';
  hostDeps?: HostDeps;
  /** Room tuning (bot delay etc.) — tests pass tiny delays. */
  roomOptions?: Partial<Omit<RoomOptions, 'code' | 'variant' | 'rules' | 'maxPlayers' | 'isPrivate' | 'hostPlayerId' | 'hostProfile'>>;
}

export class LocalTransport implements Transport {
  readonly kind = 'local' as const;
  private room: Room | null = null;
  private playerId = '';
  private profile: ConnectOptions['profile'] | null = null;
  private readonly messageHandlers = new Set<(msg: ServerMessage) => void>();
  private readonly statusHandlers = new Set<(status: TransportStatus) => void>();
  private seatCount: number;

  constructor(private readonly options: LocalTransportOptions = {}) {
    this.seatCount = Math.min(6, Math.max(2, options.playerCount ?? 3));
  }

  private sink = {
    send: (playerId: string, msg: ServerMessage): void => {
      if (playerId === this.playerId) {
        for (const handler of this.messageHandlers) handler(msg);
      }
    },
    onRoomClosed: () => {
      for (const handler of this.messageHandlers) {
        handler({ t: 'error', code: 'ROOM_CLOSED', message: 'The table is closed.' });
      }
    },
  };

  connect(opts: ConnectOptions): Promise<void> {
    this.profile = opts.profile;
    this.setStatus('connecting');
    const rules = this.options.rules ?? switchClassic(this.seatCount);
    const deps = this.options.hostDeps ?? defaultHostDeps();
    const manager = new RoomManager(deps, { maxRooms: 1 });
    const created = manager.create(
      {
        profile: opts.profile,
        variant: this.options.variant ?? 'switch',
        rules,
        maxPlayers: this.seatCount,
        isPrivate: true,
        roomOptions: this.options.roomOptions,
      },
      this.sink,
    );
    if (!created.ok) throw new Error('Could not create the local table.');
    this.room = created.room;
    this.playerId = created.playerId;
    // Fill the remaining seats with bots, ready up, and start.
    while (this.room.roomView().seats.length < this.seatCount) {
      this.room.handleMessage(this.playerId, {
        t: 'addBot',
        level: this.options.botLevel ?? 'normal',
      });
    }
    this.setStatus('connected');
    this.emit({ t: 'welcome', v: 1, playerId: this.playerId, seatToken: created.seatToken });
    this.emit({ t: 'roomState', room: this.room.roomView() });
    return Promise.resolve();
  }

  disconnect(): void {
    this.room?.leave(this.playerId);
    this.room = null;
    this.setStatus('closed');
  }

  send(msg: ClientMessage): void {
    const room = this.room;
    if (!room) return;
    switch (msg.t) {
      case 'hello':
        // Already bound in connect(); profile updates are a no-op locally.
        return;
      case 'createRoom':
      case 'joinRoom':
        // The local table is created in connect().
        return;
      default:
        room.handleMessage(this.playerId, msg);
    }
  }

  onMessage(handler: (msg: ServerMessage) => void): () => void {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  onStatus(handler: (status: TransportStatus) => void): () => void {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  private emit(msg: ServerMessage): void {
    for (const handler of this.messageHandlers) handler(msg);
  }

  private setStatus(status: TransportStatus): void {
    for (const handler of this.statusHandlers) handler(status);
  }
}
