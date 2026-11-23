/**
 * The authoritative room controller (spec §4, §7).
 *
 * Runs the engine, validates intents, sequences events, drives bots, applies
 * turn timers, hands seats to bots when players drop, and projects
 * hidden-information views per player. The same class runs on the Node
 * server (online), a host phone (Nearby), and in-app (vs bots).
 */

import {
  applyAction,
  botChooseAction,
  createGame,
  getDealEvents,
  toPlayerView,
  type Action,
  type BotLevel,
  type GameEvent,
  type GameState,
} from '@onecard/engine';
import type {
  ClientMessage,
  Profile,
  RejectReason,
  RuleConfig,
  RoomView,
  ServerMessage,
  Variant,
} from '@onecard/protocol';
import { BOT_NAMES, botAvatarId } from './botIdentity';
import type {
  GameSummary,
  HostDeps,
  HostTimer,
  JoinResult,
  RoomOptions,
  RoomSink,
} from './types';

export type RoomStatus = 'lobby' | 'playing' | 'finished';

interface Seat {
  playerId: string;
  name: string;
  avatarId: string;
  isBot: boolean;
  botLevel: BotLevel | null;
  ready: boolean;
  connected: boolean;
  seatToken: string;
  /** A bot covers this seat for a disconnected or absent human. */
  takenOver: boolean;
  /** The player left intentionally: the bot keeps the seat, no handback. */
  left: boolean;
  missedTimers: number;
}

export class Room {
  readonly code: string;
  readonly variant: Variant;
  readonly rules: RuleConfig;
  readonly maxPlayers: number;
  readonly isPrivate: boolean;
  readonly hostPlayerId: string;
  status: RoomStatus = 'lobby';
  /** Current engine state; null while in the lobby. Tests may rig it. */
  state: GameState | null = null;
  lastActivity: number;
  startedAt = 0;
  endedAt = 0;
  actionsApplied = 0;
  closed = false;

  private readonly sink: RoomSink;
  private readonly deps: HostDeps;
  private readonly seats: Seat[] = [];
  private readonly disconnectTimeoutMs: number;
  private readonly catchWindowMs: number;
  private readonly botDelay: () => number;
  private readonly emoteIntervalMs: number;
  private readonly lastClientSeq = new Map<string, number>();
  private readonly lastEmoteAt = new Map<string, number>();
  private readonly catchWindows = new Map<string, number>();
  private readonly disconnectTimers = new Map<string, HostTimer>();
  private botTimer: HostTimer | null = null;
  private turnTimer: HostTimer | null = null;
  private botNameCursor = 0;

  constructor(options: RoomOptions, sink: RoomSink, deps: HostDeps) {
    this.code = options.code;
    this.variant = options.variant;
    this.rules = options.rules;
    this.maxPlayers = options.maxPlayers;
    this.isPrivate = options.isPrivate;
    this.hostPlayerId = options.hostPlayerId;
    this.disconnectTimeoutMs = options.disconnectTimeoutMs ?? 20_000;
    this.catchWindowMs = options.catchWindowMs ?? 3_000;
    this.botDelay = options.botDelay ?? (() => 700 + Math.random() * 900);
    this.emoteIntervalMs = options.emoteIntervalMs ?? 1_500;
    this.sink = sink;
    this.deps = deps;
    this.lastActivity = deps.clock.now();

    this.seats.push({
      playerId: options.hostPlayerId,
      name: options.hostProfile.name,
      avatarId: options.hostProfile.avatarId,
      isBot: false,
      botLevel: null,
      ready: false,
      connected: true,
      seatToken: deps.randomToken(),
      takenOver: false,
      left: false,
      missedTimers: 0,
    });
  }

  // ------------------------------------------------------------------ seats

  seatTokenOf(playerId: string): string | undefined {
    return this.seats.find((s) => s.playerId === playerId)?.seatToken;
  }

  /** Resolves a seat token to its playerId (reconnect lookups). */
  playerIdForSeatToken(token: string): string | undefined {
    return this.seats.find((s) => s.seatToken === token)?.playerId;
  }

  private seatOf(playerId: string): Seat | undefined {
    return this.seats.find((s) => s.playerId === playerId);
  }

  private currentSeat(): Seat | undefined {
    const state = this.state;
    if (!state) return undefined;
    const playerId = state.players[state.currentSeat]?.id;
    return playerId ? this.seatOf(playerId) : undefined;
  }

  // ------------------------------------------------------------------ join

  join(profile: Profile, seatToken?: string): JoinResult {
    this.touch();
    if (this.closed) return { ok: false, reason: 'ROOM_CLOSED' };
    if (seatToken) {
      const seat = this.seats.find((s) => s.seatToken === seatToken);
      if (!seat || seat.left || seat.isBot) return { ok: false, reason: 'BAD_SEAT_TOKEN' };
      seat.connected = true;
      seat.name = profile.name;
      seat.avatarId = profile.avatarId;
      this.clearDisconnectTimer(seat.playerId);
      this.broadcast({ t: 'playerStatus', playerId: seat.playerId, status: 'connected' });
      if (this.state) {
        // Fresh snapshot for the returning player (§4.3) — also for a
        // finished game, so late returners see the final board.
        this.sink.send(seat.playerId, {
          t: 'snapshot',
          seq: this.state.seq,
          view: toPlayerView(this.state, seat.playerId),
        });
      }
      this.broadcastRoomState();
      return { ok: true, playerId: seat.playerId, seatToken: seat.seatToken, resumed: true };
    }
    if (this.status !== 'lobby') return { ok: false, reason: 'GAME_STARTED' };
    if (this.seats.length >= this.maxPlayers) return { ok: false, reason: 'ROOM_FULL' };
    const playerId = `p-${this.deps.randomToken().slice(0, 12)}`;
    this.seats.push({
      playerId,
      name: profile.name,
      avatarId: profile.avatarId,
      isBot: false,
      botLevel: null,
      ready: false,
      connected: true,
      seatToken: this.deps.randomToken(),
      takenOver: false,
      left: false,
      missedTimers: 0,
    });
    this.broadcastRoomState();
    return { ok: true, playerId, seatToken: this.seatTokenOf(playerId)!, resumed: false };
  }

  // ------------------------------------------------------------------ messages

  handleMessage(playerId: string, msg: ClientMessage): void {
    this.touch();
    if (this.closed) return;
    switch (msg.t) {
      case 'ready':
        this.setReady(playerId, msg.ready);
        break;
      case 'addBot':
        this.addBot(playerId, msg.level);
        break;
      case 'removePlayer':
        this.removePlayer(playerId, msg.playerId);
        break;
      case 'startGame':
        this.startGame(playerId);
        break;
      case 'intent':
        this.handleIntent(playerId, msg.clientSeq, msg.action);
        break;
      case 'emote':
        this.handleEmote(playerId, msg.emoteId);
        break;
      case 'requestSnapshot':
        this.sendSnapshot(playerId);
        break;
      case 'leave':
        this.leave(playerId);
        break;
      case 'ping':
        this.sink.send(playerId, { t: 'pong', ts: msg.ts, serverNow: this.deps.clock.now() });
        break;
      case 'hello':
      case 'createRoom':
      case 'joinRoom':
        // Routed by the server / room manager before reaching the room.
        break;
    }
  }

  private setReady(playerId: string, ready: boolean): void {
    const seat = this.seatOf(playerId);
    if (!seat || seat.isBot || this.status === 'playing') return;
    seat.ready = ready;
    this.broadcastRoomState();
  }

  private addBot(fromId: string, level: BotLevel): void {
    if (fromId !== this.hostPlayerId) return this.reject(fromId, -1, 'NOT_HOST');
    if (this.status === 'playing') return this.reject(fromId, -1, 'GAME_STARTED');
    if (this.seats.length >= this.maxPlayers) return this.reject(fromId, -1, 'ROOM_FULL');
    const used = new Set(this.seats.map((s) => s.name));
    const baseName = BOT_NAMES.find((n) => !used.has(n)) ?? BOT_NAMES[0]!;
    const name = used.has(baseName) ? `${baseName} ${this.botNameCursor + 2}` : baseName;
    this.botNameCursor += 1;
    this.seats.push({
      playerId: `bot-${this.deps.randomToken().slice(0, 10)}`,
      name,
      avatarId: botAvatarId(this.botNameCursor - 1),
      isBot: true,
      botLevel: level,
      ready: true,
      connected: true,
      seatToken: this.deps.randomToken(),
      takenOver: false,
      left: false,
      missedTimers: 0,
    });
    this.broadcastRoomState();
  }

  private removePlayer(fromId: string, targetId: string): void {
    if (fromId !== this.hostPlayerId) return this.reject(fromId, -1, 'NOT_HOST');
    if (this.status === 'playing') return this.reject(fromId, -1, 'GAME_STARTED');
    if (targetId === this.hostPlayerId) return this.reject(fromId, -1, 'NOT_HOST');
    const index = this.seats.findIndex((s) => s.playerId === targetId);
    if (index < 0) return this.reject(fromId, -1, 'PLAYER_NOT_FOUND');
    this.seats.splice(index, 1);
    this.broadcastRoomState();
    if (this.seats.length === 0) this.close('The table is empty.');
  }

  /** Starts (or rematches) the game. Host only; one-tap rematch from finished. */
  startGame(fromId: string): void {
    if (fromId !== this.hostPlayerId) return this.reject(fromId, -1, 'NOT_HOST');
    if (this.status === 'playing') return;
    if (this.seats.length < 2) return this.reject(fromId, -1, 'NOT_ENOUGH_PLAYERS');
    if (this.status === 'lobby') {
      const humans = this.seats.filter((s) => !s.isBot);
      if (!humans.every((s) => s.ready)) return this.reject(fromId, -1, 'NOT_READY');
    }
    this.clearAllTimers();
    this.disconnectTimers.clear();
    this.catchWindows.clear();
    this.lastClientSeq.clear();
    for (const seat of this.seats) {
      seat.missedTimers = 0;
      seat.takenOver = false;
      seat.ready = seat.isBot;
    }
    this.state = createGame(
      {
        variant: this.variant,
        rules: this.rules,
        players: this.seats.map((s) => ({ id: s.playerId })),
      },
      this.deps.rng,
    );
    this.status = 'playing';
    this.startedAt = this.deps.clock.now();
    this.actionsApplied = 0;
    this.broadcastRoomState();
    this.broadcastEvents(getDealEvents(this.state));
    this.scheduleNext();
  }

  // ------------------------------------------------------------------ intents

  private handleIntent(playerId: string, clientSeq: number, action: Action): void {
    const seat = this.seatOf(playerId);
    if (!seat) return this.reject(playerId, clientSeq, 'NOT_IN_ROOM');
    // Stale or duplicate intents are dropped silently (idempotent retries).
    const lastSeq = this.lastClientSeq.get(playerId) ?? -1;
    if (clientSeq <= lastSeq) return;
    this.lastClientSeq.set(playerId, clientSeq);

    const state = this.state;
    if (this.status !== 'playing' || !state || state.phase !== 'playing') {
      return this.reject(playerId, clientSeq, 'GAME_OVER');
    }
    // Turn ownership (callLast/catchLast are legal out of turn).
    const isCurrent = state.players[state.currentSeat]?.id === playerId;
    if (action.type !== 'callLast' && action.type !== 'catchLast' && !isCurrent) {
      return this.reject(playerId, clientSeq, 'NOT_YOUR_TURN');
    }
    // The host owns the catch/call time window (spec §5.5).
    if (action.type === 'callLast' || action.type === 'catchLast') {
      const target = action.type === 'callLast' ? playerId : action.targetId;
      const windowEnd = this.catchWindows.get(target);
      if (windowEnd === undefined || this.deps.clock.now() > windowEnd) {
        return this.reject(playerId, clientSeq, 'OUT_OF_CATCH_WINDOW');
      }
    }

    if (!this.commit(playerId, action)) return;
    // A returning player acting on their own behalf reclaims the seat.
    if (seat.takenOver && !seat.left) {
      seat.takenOver = false;
      seat.missedTimers = 0;
      this.broadcast({ t: 'playerStatus', playerId, status: 'connected' });
    }
    seat.missedTimers = 0;
    this.afterAction();
  }

  /** Applies an action to the engine and broadcasts the sequenced events. */
  private commit(playerId: string, action: Action): boolean {
    const state = this.state;
    if (!state) return false;
    const result = applyAction(state, playerId, action, this.deps.rng);
    if (!result.ok) {
      const seq = this.lastClientSeq.get(playerId) ?? -1;
      this.reject(playerId, seq, result.code);
      return false;
    }
    this.state = result.value.state;
    this.actionsApplied += 1;
    this.updateCatchWindows();
    this.broadcastEvents(result.value.events);
    return true;
  }

  /** Opens/closes the 3s "One Card!" catch windows after every action. */
  private updateCatchWindows(): void {
    const state = this.state;
    if (!state || !state.rules.callLastRequired || state.phase !== 'playing') {
      this.catchWindows.clear();
      return;
    }
    const candidates = new Set(
      state.players.filter((p) => p.hand.length === 1 && !p.calledLast).map((p) => p.id),
    );
    for (const id of [...this.catchWindows.keys()]) {
      if (!candidates.has(id)) this.catchWindows.delete(id);
    }
    const now = this.deps.clock.now();
    for (const id of candidates) {
      if (!this.catchWindows.has(id)) this.catchWindows.set(id, now + this.catchWindowMs);
    }
  }

  /** Gives seated bots a chance to catch a forgotten "One Card!" call. */
  private maybeBotCatches(): void {
    const state = this.state;
    if (!state || state.phase !== 'playing' || this.catchWindows.size === 0) return;
    for (const seat of [...this.seats]) {
      if (!seat.isBot && !seat.takenOver) continue;
      const action = botChooseAction(state, seat.playerId, seat.botLevel ?? 'normal', this.deps.rng);
      if (action?.type !== 'catchLast') continue;
      if (this.commit(seat.playerId, action) && this.state!.phase === 'finished') {
        this.finishGame();
        return;
      }
    }
  }

  /** Standard post-action flow: bot catches → finish → next turn. */
  private afterAction(): void {
    this.maybeBotCatches();
    const state = this.state;
    if (!state) return;
    if (state.phase === 'finished') this.finishGame();
    else this.scheduleNext();
  }

  // ------------------------------------------------------------------ views

  private reject(playerId: string, clientSeq: number, reason: RejectReason): void {
    this.sink.send(playerId, { t: 'rejected', clientSeq, reason });
  }

  private sendSnapshot(playerId: string): void {
    const state = this.state;
    if (!state || this.status !== 'playing') return;
    this.sink.send(playerId, {
      t: 'snapshot',
      seq: state.seq,
      view: toPlayerView(state, playerId),
    });
  }

  /**
   * Broadcasts events with a per-player view. Deal events are projected:
   * only the viewer's own `cardIds` are included — other players' dealt
   * cards are hidden (their count arrives via the view's hand sizes).
   */
  private broadcastEvents(events: GameEvent[]): void {
    const state = this.state;
    if (!state) return;
    for (const seat of this.seats) {
      if (seat.isBot || !seat.connected) continue;
      const projected = events.map((event) =>
        event.type === 'dealt' && event.playerId !== seat.playerId
          ? { ...event, cardIds: [] as string[] }
          : event,
      );
      this.sink.send(seat.playerId, {
        t: 'events',
        seq: state.seq,
        events: projected,
        view: toPlayerView(state, seat.playerId),
      });
    }
  }

  roomView(): RoomView {
    return {
      code: this.code,
      status: this.status,
      variant: this.variant,
      rules: this.rules,
      maxPlayers: this.maxPlayers,
      isPrivate: this.isPrivate,
      hostPlayerId: this.hostPlayerId,
      seats: this.seats.map((s) => ({
        playerId: s.playerId,
        name: s.name,
        avatarId: s.avatarId,
        isBot: s.isBot,
        botLevel: s.botLevel,
        ready: s.ready,
        connected: s.connected,
      })),
    };
  }

  private broadcastRoomState(): void {
    this.broadcast({ t: 'roomState', room: this.roomView() });
  }

  private broadcast(msg: ServerMessage): void {
    for (const seat of this.seats) {
      if (seat.isBot || !seat.connected) continue;
      this.sink.send(seat.playerId, msg);
    }
  }

  // ------------------------------------------------------------------ timers

  /** Schedules the next bot move or turn timer for the current seat. */
  private scheduleNext(): void {
    this.clearBotTimer();
    this.clearTurnTimer();
    const state = this.state;
    if (this.status !== 'playing' || !state || state.phase !== 'playing') return;
    const seat = this.currentSeat();
    if (!seat) return;

    // A reconnected player gets their seat back at the start of their turn (§4.3).
    if (seat.takenOver && seat.connected && !seat.left) {
      seat.takenOver = false;
      seat.missedTimers = 0;
      this.broadcast({ t: 'playerStatus', playerId: seat.playerId, status: 'connected' });
    }

    if (seat.isBot || seat.takenOver) {
      this.botTimer = this.deps.clock.setTimeout(() => this.runBotTurn(seat), this.botDelay());
      return;
    }
    if (this.rules.turnTimerSeconds) {
      const now = this.deps.clock.now();
      this.broadcast({
        t: 'turnTimer',
        seat: state.currentSeat,
        endsAt: now + this.rules.turnTimerSeconds * 1000,
        serverNow: now,
      });
      this.turnTimer = this.deps.clock.setTimeout(
        () => this.onTurnTimer(seat),
        this.rules.turnTimerSeconds * 1000,
      );
    }
  }

  /** Fires a bot turn for a seat controlled by a bot. */
  private runBotTurn(seat: Seat): void {
    this.botTimer = null;
    const state = this.state;
    if (!state || this.status !== 'playing' || state.phase !== 'playing') return;
    if (state.players[state.currentSeat]?.id !== seat.playerId) return; // stale timer
    const action = botChooseAction(state, seat.playerId, seat.botLevel ?? 'normal', this.deps.rng);
    if (!action) return; // the engine guarantees a legal action on your turn
    if (!this.commit(seat.playerId, action)) return;
    this.afterAction();
  }

  /** A connected player's turn timer expired: auto-play, then takeover. */
  private onTurnTimer(seat: Seat): void {
    this.turnTimer = null;
    const state = this.state;
    if (!state || this.status !== 'playing' || state.phase !== 'playing') return;
    if (state.players[state.currentSeat]?.id !== seat.playerId) return; // stale timer
    seat.missedTimers += 1;
    if (seat.missedTimers >= 2) {
      // Two missed turn timers: a bot takes over the seat (§4.3).
      this.takeOver(seat);
      return;
    }
    // Miss #1: the bot logic covers this turn so the game keeps flowing.
    const action = botChooseAction(state, seat.playerId, 'normal', this.deps.rng);
    if (action && this.commit(seat.playerId, action)) this.afterAction();
    else this.scheduleNext(); // schedules the next (final) timer for this seat
  }

  /** Hands the seat to a bot and announces it. */
  private takeOver(seat: Seat): void {
    if (seat.isBot || seat.takenOver) return;
    seat.takenOver = true;
    seat.missedTimers = 0;
    this.clearDisconnectTimer(seat.playerId);
    this.broadcast({ t: 'playerStatus', playerId: seat.playerId, status: 'bot' });
    // If it was their turn, the bot must pick it up now.
    if (this.currentSeat()?.playerId === seat.playerId) this.scheduleNext();
  }

  /** Called by the transport when a player's connection drops. */
  handleDisconnect(playerId: string): void {
    this.touch();
    const seat = this.seatOf(playerId);
    if (!seat || seat.isBot || !seat.connected) return;
    seat.connected = false;
    this.broadcast({ t: 'playerStatus', playerId, status: 'disconnected' });
    if (this.status === 'playing' && !seat.takenOver) {
      const timer = this.deps.clock.setTimeout(() => {
        this.disconnectTimers.delete(playerId);
        const s = this.seatOf(playerId);
        if (s && !s.connected && !s.left) this.takeOver(s);
      }, this.disconnectTimeoutMs);
      this.disconnectTimers.set(playerId, timer);
    }
  }

  private clearDisconnectTimer(playerId: string): void {
    const timer = this.disconnectTimers.get(playerId);
    if (timer !== undefined) {
      this.deps.clock.clearTimeout(timer);
      this.disconnectTimers.delete(playerId);
    }
  }

  private clearBotTimer(): void {
    if (this.botTimer !== null) {
      this.deps.clock.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  private clearTurnTimer(): void {
    if (this.turnTimer !== null) {
      this.deps.clock.clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
  }

  private clearAllTimers(): void {
    this.clearBotTimer();
    this.clearTurnTimer();
    for (const playerId of [...this.disconnectTimers.keys()]) {
      this.clearDisconnectTimer(playerId);
    }
  }

  // ------------------------------------------------------------------ lifecycle

  /** Player leaves. In-game: the bot keeps the seat, no handback. */
  leave(playerId: string): void {
    const seat = this.seatOf(playerId);
    if (!seat) return;
    if (this.status === 'lobby') {
      const index = this.seats.indexOf(seat);
      this.seats.splice(index, 1);
      if (playerId === this.hostPlayerId) {
        this.close('The host left. Table closed.');
        return;
      }
      this.broadcastRoomState();
      if (this.seats.length === 0) this.close('The table is empty.');
      return;
    }
    // Mid-game: forfeits the seat to a bot (XP forfeited server-side).
    seat.left = true;
    seat.connected = false;
    this.clearDisconnectTimer(playerId);
    this.takeOver(seat);
  }

  /** Closes the room for good (host left / empty / expired). */
  close(reason: string): void {
    if (this.closed) return;
    this.closed = true;
    this.status = 'finished';
    this.clearAllTimers();
    this.catchWindows.clear();
    this.broadcast({ t: 'error', code: 'ROOM_CLOSED', message: reason });
    this.sink.onRoomClosed(this.code);
  }

  private finishGame(): void {
    if (this.status !== 'playing') return;
    this.status = 'finished';
    this.endedAt = this.deps.clock.now();
    this.clearAllTimers();
    this.catchWindows.clear();
    for (const seat of this.seats) seat.ready = seat.isBot;
    this.broadcastRoomState();
    this.sink.onGameFinished?.(this.summary());
  }

  summary(): GameSummary {
    const state = this.state;
    return {
      code: this.code,
      variant: this.variant,
      rulesPresetId: this.rules.presetId,
      startedAt: this.startedAt,
      endedAt: this.endedAt,
      actionsApplied: this.actionsApplied,
      winners: state ? [...state.winners] : [],
      players: this.seats.map((s) => ({
        playerId: s.playerId,
        isBot: s.isBot,
        connected: s.connected,
        left: s.left,
        won: state ? state.winners.includes(s.playerId) : false,
        finalHandCount: state?.players.find((p) => p.id === s.playerId)?.hand.length ?? 0,
      })),
    };
  }

  /**
   * Room expiry (spec §6): 10 minutes idle in the lobby, 2 hours after the
   * game ends. Playing rooms never expire.
   */
  isExpired(now: number, lobbyIdleMs = 600_000, finishedIdleMs = 7_200_000): boolean {
    if (this.closed) return true;
    if (this.status === 'lobby') return now - this.lastActivity > lobbyIdleMs;
    if (this.status === 'finished') return now - this.endedAt > finishedIdleMs;
    return false;
  }

  /** Recomputes bot/timer scheduling from the current state (after restore or a test rig). */
  reschedule(): void {
    this.scheduleNext();
  }

  private handleEmote(playerId: string, emoteId: string): void {
    const seat = this.seatOf(playerId);
    if (!seat) return;
    const now = this.deps.clock.now();
    const last = this.lastEmoteAt.get(playerId) ?? 0;
    if (now - last < this.emoteIntervalMs) return this.reject(playerId, -1, 'RATE_LIMITED');
    this.lastEmoteAt.set(playerId, now);
    this.broadcast({ t: 'emote', from: playerId, emoteId });
  }

  private touch(): void {
    this.lastActivity = this.deps.clock.now();
  }
}





