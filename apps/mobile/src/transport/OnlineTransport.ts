/**
 * OnlineTransport (spec §4): Socket.IO client speaking the shared protocol.
 * Validates every inbound message with zod; emits raw client messages.
 */

import { safeParseServerMessage, type ClientMessage, type ServerMessage } from '@onecard/protocol';
import { io, type Socket } from 'socket.io-client';
import type { ConnectOptions, Transport, TransportStatus } from './Transport';

export interface OnlineTransportOptions {
  /** Reconnect with backoff 1s → 10s (spec §11). */
  reconnection?: boolean;
}

export class OnlineTransport implements Transport {
  readonly kind = 'online' as const;
  private socket: Socket | null = null;
  private readonly messageHandlers = new Set<(msg: ServerMessage) => void>();
  private readonly statusHandlers = new Set<(status: TransportStatus) => void>();

  constructor(private readonly options: OnlineTransportOptions = {}) {}

  connect(opts: ConnectOptions): Promise<void> {
    const url = opts.url ?? '';
    this.setStatus('connecting');
    this.socket = io(url, {
      path: '/play/socket.io',
      transports: ['websocket'],
      auth: { token: opts.token ?? '' },
      reconnection: this.options.reconnection ?? true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10_000,
    });
    this.socket.on('connect', () => {
      this.setStatus('connected');
      this.socket?.emit('msg', {
        t: 'hello',
        v: 1,
        ...(opts.seatToken ? { seatToken: opts.seatToken } : {}),
        profile: opts.profile,
      });
    });
    this.socket.on('disconnect', () => {
      this.setStatus(this.options.reconnection === false ? 'closed' : 'reconnecting');
    });
    this.socket.io.on('reconnect', () => {
      this.setStatus('connected');
    });
    this.socket.on('msg', (raw: unknown) => {
      const msg = safeParseServerMessage(raw);
      if (!msg) return; // invalid messages are dropped client-side too
      for (const handler of this.messageHandlers) handler(msg);
    });
    // Resolve once connected (or reject after 15s).
    return new Promise<void>((resolve, reject) => {
      const socket = this.socket!;
      const timer = setTimeout(() => {
        reject(new Error('Could not reach the table. Check your connection.'));
        socket.removeAllListeners('connect_error');
      }, 15_000);
      socket.once('connect', () => {
        clearTimeout(timer);
        resolve();
      });
      socket.once('connect_error', (err: Error) => {
        clearTimeout(timer);
        reject(new Error(`Could not reach the table: ${err.message}`));
      });
    });
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.setStatus('closed');
  }

  send(msg: ClientMessage): void {
    this.socket?.emit('msg', msg);
  }

  onMessage(handler: (msg: ServerMessage) => void): () => void {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  onStatus(handler: (status: TransportStatus) => void): () => void {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  private setStatus(status: TransportStatus): void {
    for (const handler of this.statusHandlers) handler(status);
  }
}
