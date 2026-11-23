/**
 * Room registry: creates rooms with unique codes, enforces the per-instance
 * room cap, and sweeps expired rooms (spec §6, §7).
 */

import type { Profile, RejectReason, RuleConfig, Variant } from '@onecard/protocol';
import { generateRoomCode, normalizeRoomCode } from '@onecard/protocol';
import { Room, type RoomStatus } from './room';
import type { HostDeps, RoomOptions, RoomSink } from './types';

export interface RoomManagerOptions {
  /** Max concurrent rooms per instance (spec §7: 5,000, configurable). */
  maxRooms?: number;
  /** Lobby idle expiry (spec §6: 10 minutes). */
  lobbyIdleMs?: number;
  /** Post-game expiry (spec §6: 2 hours). */
  finishedIdleMs?: number;
}

export interface CreateRoomInput {
  profile: Profile;
  variant: Variant;
  rules: RuleConfig;
  maxPlayers: number;
  isPrivate: boolean;
  /** Extra room tuning (timeouts, windows) — mostly for tests and Nearby. */
  roomOptions?: Partial<
    Omit<RoomOptions, 'code' | 'variant' | 'rules' | 'maxPlayers' | 'isPrivate' | 'hostPlayerId' | 'hostProfile'>
  >;
}

export type CreateRoomResult =
  | { ok: true; room: Room; playerId: string; seatToken: string }
  | { ok: false; reason: RejectReason };

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly deps: HostDeps;
  private readonly maxRooms: number;
  private readonly lobbyIdleMs: number;
  private readonly finishedIdleMs: number;

  constructor(deps: HostDeps, options: RoomManagerOptions = {}) {
    this.deps = deps;
    this.maxRooms = options.maxRooms ?? 5_000;
    this.lobbyIdleMs = options.lobbyIdleMs ?? 600_000;
    this.finishedIdleMs = options.finishedIdleMs ?? 7_200_000;
  }

  get size(): number {
    return this.rooms.size;
  }

  /** Creates a room; the creator becomes the host seat. */
  create(input: CreateRoomInput, sink: RoomSink): CreateRoomResult {
    if (this.rooms.size >= this.maxRooms) {
      return { ok: false, reason: 'RATE_LIMITED' };
    }
    let code = '';
    for (let attempt = 0; attempt < 64; attempt++) {
      const candidate = generateRoomCode(this.deps.rng);
      if (!this.rooms.has(candidate)) {
        code = candidate;
        break;
      }
    }
    if (!code) return { ok: false, reason: 'RATE_LIMITED' };

    const hostPlayerId = `p-${this.deps.randomToken().slice(0, 12)}`;
    const room = new Room(
      {
        code,
        variant: input.variant,
        rules: input.rules,
        maxPlayers: input.maxPlayers,
        isPrivate: input.isPrivate,
        hostPlayerId,
        hostProfile: input.profile,
        ...input.roomOptions,
      },
      this.wrapSink(sink),
      this.deps,
    );
    this.rooms.set(code, room);
    return {
      ok: true,
      room,
      playerId: hostPlayerId,
      seatToken: room.seatTokenOf(hostPlayerId)!,
    };
  }

  getByCode(rawCode: string): Room | undefined {
    return this.rooms.get(normalizeRoomCode(rawCode));
  }

  /** Finds the room holding a seat token (reconnects). Linear scan; resume is rare. */
  findBySeatToken(token: string): Room | undefined {
    for (const room of this.rooms.values()) {
      if (room.playerIdForSeatToken(token) !== undefined) return room;
    }
    return undefined;
  }

  remove(code: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    room.close('Room removed.');
    this.rooms.delete(code);
  }

  /** Closes and removes expired rooms; returns how many were swept. */
  sweep(): number {
    const now = this.deps.clock.now();
    let swept = 0;
    for (const [code, room] of this.rooms) {
      if (room.isExpired(now, this.lobbyIdleMs, this.finishedIdleMs)) {
        room.close('This table has expired.');
        this.rooms.delete(code);
        swept += 1;
      }
    }
    return swept;
  }

  statusOf(code: string): RoomStatus | undefined {
    return this.getByCode(code)?.status;
  }

  /** Auto-deletes the room from the registry when it closes. */
  private wrapSink(sink: RoomSink): RoomSink {
    return {
      send: (playerId, msg) => sink.send(playerId, msg),
      onGameFinished: (summary) => sink.onGameFinished?.(summary),
      onRoomClosed: (code) => {
        this.rooms.delete(code);
        sink.onRoomClosed?.(code);
      },
    };
  }
}
