/**
 * NearbyTransport (spec §8, Phase 6): Bluetooth/Nearby play is Android-only
 * in v1 and needs a native Google Nearby Connections module (P2P_STAR).
 *
 * Status: the shell behind the `Transport` interface is in place; the native
 * module (Expo local module in Kotlin, DECISIONS.md) is pending an Android
 * build environment. iOS shows the disabled state (see play/nearby screen).
 * The host side will run `Room` from @onecard/host exactly like the server
 * and LocalTransport do, so online/offline behavior stays identical.
 */

import type { ClientMessage, ServerMessage } from '@onecard/protocol';
import type { ConnectOptions, Transport, TransportStatus } from './Transport';

export class NearbyTransport implements Transport {
  readonly kind = 'nearby' as const;
  private readonly messageHandlers = new Set<(msg: ServerMessage) => void>();
  private readonly statusHandlers = new Set<(status: TransportStatus) => void>();

  connect(_opts: ConnectOptions): Promise<void> {
    return Promise.reject(
      new Error(
        'Nearby play currently works between Android phones. Playing with an iPhone? Use Online.',
      ),
    );
  }

  disconnect(): void {
    this.setStatus('closed');
  }

  send(_msg: ClientMessage): void {
    // Not reachable until the native module lands.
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
