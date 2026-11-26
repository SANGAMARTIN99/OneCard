/**
 * Socket.IO realtime layer (spec §6, §7): namespace `/play`, JWT handshake
 * auth, zod validation of every inbound message, per-socket intent token
 * bucket (10/s), and room wiring with per-player message routing.
 */

import type { RuleConfig, ServerMessage } from '@onecard/protocol';
import { safeParseClientMessage } from '@onecard/protocol';
import type { Room, RoomManager, RoomSink } from '@onecard/host';
import type { Socket, Server as SocketServer } from 'socket.io';
import { verifyToken } from './auth.js';
import type { ServerConfig } from './config.js';
import type { Metrics } from './metrics.js';
import type { UserStore } from './users.js';

/** Custom preset ids must start with the variant name (documented). */
function variantFromRules(rules: RuleConfig): 'crazy8' | 'switch' {
  return rules.presetId.startsWith('crazy8') ? 'crazy8' : 'switch';
}

/** Per-socket token bucket: 10 intents/second (spec §7). */
class TokenBucket {
  private tokens = 10;
  private last = Date.now();

  tryTake(): boolean {
    const now = Date.now();
    this.tokens = Math.min(10, this.tokens + ((now - this.last) / 1000) * 10);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

export interface RealtimeDeps {
  io: SocketServer;
  manager: RoomManager;
  userStore: UserStore;
  config: ServerConfig;
  metrics: Metrics;
  logger: { info: (obj: object, msg: string) => void; warn: (obj: object, msg: string) => void; error: (obj: object, msg: string) => void };
}

export function attachRealtime(deps: RealtimeDeps): void {
  const { io, manager, userStore, config, metrics, logger } = deps;
  const namespace = io.of('/play');
  const socketByPlayerId = new Map<string, Socket>();
  const userIdByPlayerId = new Map<string, string>();

  /** Per-room sink: routes host messages to the right sockets. */
  const makeSink = (): RoomSink => ({
    send: (playerId, msg: ServerMessage) => {
      socketByPlayerId.get(playerId)?.emit('msg', msg);
    },
    onGameFinished: (summary) => {
      metrics.gameFinished(summary.endedAt - summary.startedAt);
      const record = {
        roomCode: summary.code,
        variant: summary.variant,
        rulesPresetId: summary.rulesPresetId,
        startedAt: summary.startedAt,
        endedAt: summary.endedAt,
        turns: summary.actionsApplied,
        winners: summary.winners,
        players: summary.players.map((p) => ({
          playerId: p.playerId,
          won: p.won,
          stayed: p.connected && !p.left,
          isBot: p.isBot,
          userId: userIdByPlayerId.get(p.playerId),
        })),
      };
      void userStore.recordGameResult(record).catch((err: unknown) => {
        logger.error({ err: err as Error, roomCode: summary.code }, 'failed to record game result');
      });
    },
    onRoomClosed: (code) => {
      logger.info({ roomCode: code }, 'room closed');
    },
  });

  // ----- connection handling ------------------------------------------------

  interface SocketBinding {
    roomCode?: string;
    playerId?: string;
    profile?: { name: string; avatarId: string };
    userId?: string;
  }

  async function authenticateSocket(
    socket: Socket,
    next: (err?: Error) => void,
  ): Promise<void> {
    const token = (socket.handshake.auth as { token?: unknown }).token;
    if (typeof token !== 'string') {
      next(new Error('auth token required'));
      return;
    }
    const verified = await verifyToken(config, token, 'access');
    if (!verified) {
      next(new Error('invalid or expired token'));
      return;
    }
    (socket.data as SocketBinding).userId = verified.userId;
    next();
  }

  namespace.use((socket, next) => {
    void authenticateSocket(socket, next);
  });

  namespace.on('connection', (socket) => {
    metrics.socketConnected();
    const bucket = new TokenBucket();
    const send = (msg: ServerMessage): void => {
      socket.emit('msg', msg);
    };
    const sendError = (code: string, message: string): void =>
      send({ t: 'error', code, message });
    const binding = socket.data as SocketBinding;

    const bind = (room: Room, playerId: string): void => {
      binding.roomCode = room.code;
      binding.playerId = playerId;
      socketByPlayerId.set(playerId, socket);
      userIdByPlayerId.set(playerId, (socket.data as SocketBinding).userId as string);
      logger.info({ roomCode: room.code, playerId }, 'seat bound');
    };

    socket.on('msg', (raw: unknown) => {
      metrics.message();
      const msg = safeParseClientMessage(raw);
      if (!msg) {
        metrics.rejection();
        return sendError('INVALID_MESSAGE', 'That message could not be read.');
      }

      // Per-socket intent rate limit (§7: 10 intents/second).
      if (msg.t === 'intent') {
        if (!bucket.tryTake()) {
          metrics.rejection();
          return sendError('RATE_LIMITED', 'Easy there — too many moves at once.');
        }
        metrics.intent();
      }

      switch (msg.t) {
        case 'hello': {
          binding.profile = msg.profile;
          if (msg.seatToken) {
            const room = manager.findBySeatToken(msg.seatToken);
            if (!room) return sendError('BAD_SEAT_TOKEN', 'That table is no longer available.');
            // Bind BEFORE joining so the resume snapshot reaches this socket.
            const existingPlayerId = room.playerIdForSeatToken(msg.seatToken);
            if (existingPlayerId) bind(room, existingPlayerId);
            const joined = room.join(msg.profile, msg.seatToken);
            if (!joined.ok) return sendError(joined.reason, 'Could not rejoin that table.');
            send({
              t: 'welcome',
              v: 1,
              playerId: joined.playerId,
              seatToken: joined.seatToken,
            });
            // room.join sent the snapshot, statuses, and room state.
            return;
          }
          return; // welcome arrives with the room join/create below
        }
        case 'createRoom': {
          if (!binding.profile) return sendError('NOT_IN_ROOM', 'Say hello first.');
          const created = manager.create(
            {
              profile: binding.profile,
              variant: variantFromRules(msg.rules),
              rules: msg.rules,
              maxPlayers: msg.maxPlayers,
              isPrivate: msg.isPrivate,
              roomOptions: {
                disconnectTimeoutMs: config.disconnectTimeoutMs,
                ...(config.botDelayMs !== undefined
                  ? { botDelay: () => config.botDelayMs ?? 1_000 }
                  : {}),
              },
            },
            makeSink(),
          );
          if (!created.ok) return sendError(created.reason, 'Could not create that table.');
          bind(created.room, created.playerId);
          send({ t: 'welcome', v: 1, playerId: created.playerId, seatToken: created.seatToken });
          send({ t: 'roomState', room: created.room.roomView() });
          return;
        }
        case 'joinRoom': {
          if (!binding.profile) return sendError('NOT_IN_ROOM', 'Say hello first.');
          const room = manager.getByCode(msg.code);
          if (!room) {
            metrics.rejection();
            return sendError('ROOM_NOT_FOUND', 'No table with that code. Double-check and try again.');
          }
          const joined = room.join(binding.profile);
          if (!joined.ok) return sendError(joined.reason, 'Could not join that table.');
          bind(room, joined.playerId);
          send({ t: 'welcome', v: 1, playerId: joined.playerId, seatToken: joined.seatToken });
          return; // room.join broadcasts roomState to everyone
        }
        default: {
          const room = binding.roomCode ? manager.getByCode(binding.roomCode) : undefined;
          const playerId = binding.playerId;
          if (!room || !playerId) return sendError('NOT_IN_ROOM', 'Join a table first.');
          room.handleMessage(playerId, msg);
        }
      }
    });

    socket.on('disconnect', () => {
      metrics.socketDisconnected();
      const room = binding.roomCode ? manager.getByCode(binding.roomCode) : undefined;
      if (room && binding.playerId) room.handleDisconnect(binding.playerId);
      if (binding.playerId && socketByPlayerId.get(binding.playerId) === socket) {
        socketByPlayerId.delete(binding.playerId);
      }
    });
  });
}

