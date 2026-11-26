/** A connected socket client implementing the real client-side play policy. */

import type { ClientMessage, PlayerView, ServerMessage } from '@onecard/protocol';
import { io as ioClient, type Socket } from 'socket.io-client';
import { MessageLog, type AuthTokens } from './helpers.js';

export interface TestPlayerOptions {
  name: string;
  autoPlay?: boolean;
}

export class TestPlayer {
  readonly socket: Socket;
  readonly log = new MessageLog();
  readonly name: string;
  playerId: string | null = null;
  seatToken: string | null = null;
  view: PlayerView | null = null;
  clientSeq = 0;
  autoPlay: boolean;
  finished = false;
  private pendingIntent = false;
  private consecutiveRejects = 0;
  private readonly uncatchable = new Set<string>();

  constructor(baseUrl: string, tokens: AuthTokens, opts: TestPlayerOptions) {
    this.name = opts.name;
    this.autoPlay = opts.autoPlay ?? true;
    this.socket = ioClient(`${baseUrl}/play`, {
      auth: { token: tokens.accessToken },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    this.log.attach(this.socket);
    this.socket.on('msg', (msg: ServerMessage) => {
      if (msg.t === 'welcome') {
        this.playerId = msg.playerId;
        this.seatToken = msg.seatToken;
      }
      if (msg.t === 'events' || msg.t === 'snapshot') {
        this.pendingIntent = false;
        this.consecutiveRejects = 0;
        this.view = msg.view;
        if (msg.view.phase === 'finished') this.finished = true;
        if (this.autoPlay) this.maybeAct();
      }
      if (msg.t === 'rejected') {
        this.pendingIntent = false;
        this.consecutiveRejects += 1;
        // A rejected intent produces no new view: retry shortly (the choice
        // is recomputed from the latest view).
        setTimeout(() => this.maybeAct(), 30);
      }
      if (msg.t === 'error') {
        // E.g. RATE_LIMITED: the intent was not processed — retry with backoff.
        if (this.pendingIntent) {
          this.pendingIntent = false;
          setTimeout(() => this.maybeAct(), 150);
        }
      }
    });
  }

  send(msg: ClientMessage): void {
    this.socket.emit('msg', msg);
  }

  async hello(seatToken?: string): Promise<void> {
    this.send({
      t: 'hello',
      v: 1,
      profile: { name: this.name, avatarId: 'av1' },
      ...(seatToken ? { seatToken } : {}),
    });
    if (!seatToken) {
      // A fresh hello sets the profile only; welcome arrives with the room.
      await new Promise((resolve) => setTimeout(resolve, 50));
      return;
    }
    const welcome = await this.log.waitFor((m) => m.t === 'welcome');
    if (welcome.t === 'welcome') {
      this.playerId = welcome.playerId;
      this.seatToken = welcome.seatToken;
    }
  }

  /** Client policy: play the first plain playable card; wild only if forced. */
  private chooseAction(): ClientMessage | null {
    const view = this.view;
    if (!view || view.phase !== 'playing' || view.currentSeat !== view.you.seat) return null;
    // A pending question must be answered (same suit or another question).
    if (view.pendingQuestion) {
      const wilds = new Set(view.you.wildCardIds);
      const chosen = view.you.hand.find(
        (c) => view.you.playableCardIds.includes(c.id),
      );
      if (chosen) {
        const action: { type: 'play'; cardId: string; chosenSuit?: 'S'; callLast?: boolean } = {
          type: 'play',
          cardId: chosen.id,
        };
        if (wilds.has(chosen.id)) action.chosenSuit = 'S';
        if (view.you.hand.length === 2) action.callLast = true;
        return { t: 'intent', clientSeq: ++this.clientSeq, action };
      }
      return { t: 'intent', clientSeq: ++this.clientSeq, action: { type: 'draw' } };
    }
    // After repeated rejections, fall back to the always-safe options.
    if (this.consecutiveRejects < 3) {
      const wilds = new Set(view.you.wildCardIds);
      const plainPlayable = view.you.playableCardIds.filter((id) => !wilds.has(id));
      const cardId = plainPlayable[0] ?? view.you.playableCardIds[0];
      if (cardId !== undefined) {
        const action: { type: 'play'; cardId: string; chosenSuit?: 'S'; callLast?: boolean } = {
          type: 'play',
          cardId,
        };
        if (wilds.has(cardId)) action.chosenSuit = 'S';
        if (view.you.hand.length === 2) action.callLast = true;
        return { t: 'intent', clientSeq: ++this.clientSeq, action };
      }
      // Catch a forgotten call when possible (deterministic: always).
      const target = view.catchablePlayerIds.find((id) => !this.uncatchable.has(id));
      if (target) {
        this.uncatchable.add(target);
        return { t: 'intent', clientSeq: ++this.clientSeq, action: { type: 'catchLast', targetId: target } };
      }
    }
    if (view.yourTurn.canDraw) return { t: 'intent', clientSeq: ++this.clientSeq, action: { type: 'draw' } };
    if (view.yourTurn.canPass) return { t: 'intent', clientSeq: ++this.clientSeq, action: { type: 'pass' } };
    return null;
  }

  maybeAct(): void {
    if (this.pendingIntent || this.finished || !this.autoPlay) return;
    const msg = this.chooseAction();
    if (!msg) return;
    this.pendingIntent = true;
    this.send(msg);
  }

  /** Safety pump: re-evaluates the turn even without a fresh view. */
  startPump(intervalMs = 400): () => void {
    const pump = setInterval(() => this.maybeAct(), intervalMs);
    return () => clearInterval(pump);
  }

  close(): void {
    this.socket.disconnect();
  }
}
