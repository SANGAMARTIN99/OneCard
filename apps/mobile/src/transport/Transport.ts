/**
 * Transport interface (spec §4.1): the UI and game store only ever talk to
 * a Transport. Adding Wi-Fi/hotspot play later means adding one class.
 */

import type { ClientMessage, ServerMessage } from '@onecard/protocol';

export type TransportKind = 'online' | 'nearby' | 'local';

export type TransportStatus = 'connecting' | 'connected' | 'reconnecting' | 'closed';

export interface ConnectOptions {
  /** REST base URL (online) or room host endpoint (nearby). */
  url?: string;
  /** JWT access token (online). */
  token?: string;
  /** Saved seat token for resuming a seat (§4.3). */
  seatToken?: string;
  /** Player profile (name + avatar). */
  profile: { name: string; avatarId: string };
}

export interface Transport {
  readonly kind: TransportKind;
  connect(opts: ConnectOptions): Promise<void>;
  disconnect(): void;
  send(msg: ClientMessage): void;
  /** Returns an unsubscribe function. */
  onMessage(handler: (msg: ServerMessage) => void): () => void;
  onStatus(handler: (status: TransportStatus) => void): () => void;
}
