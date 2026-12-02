/**
 * EventQueue (spec §10.1): incoming GameEvents are NOT applied to the UI
 * instantly. They are played one at a time, each animation awaitable, and
 * only then is the next PlayerView committed. Backgrounded apps with many
 * queued events fast-forward (skip animations).
 */

import type { GameEvent } from '@onecard/engine';

export interface EventQueueCallbacks {
  /** Plays one event's animation; resolve when it completes (or instantly when skipping). */
  onEvent(event: GameEvent): Promise<void>;
  /** Called when the queue empties (the UI may now commit the final view). */
  onIdle?(): void;
}

/** Per-event base durations (ms) — the animations layer on top of these. */
export const EVENT_DURATIONS: Record<GameEvent['type'], number> = {
  dealt: 60,
  played: 240,
  drawn: 160,
  penaltyApplied: 320,
  suitChanged: 240,
  directionReversed: 400,
  skipped: 240,
  reshuffled: 500,
  questionAsked: 240,
  questionFailed: 320,
  lastCalled: 300,
  caught: 420,
  passed: 120,
  turnPassed: 160,
  finished: 700,
};

export class EventQueue {
  private queue: GameEvent[] = [];
  private draining = false;
  private skipping = false;

  constructor(private readonly callbacks: EventQueueCallbacks) {}

  get length(): number {
    return this.queue.length;
  }

  /** Queues events; starts draining if idle. */
  enqueue(events: readonly GameEvent[]): void {
    if (events.length === 0) return;
    this.queue.push(...events);
    void this.drain();
  }

  /** Skip all pending animations (app returned from background, §10.1). */
  fastForward(): void {
    this.skipping = true;
  }

  resumeNormalSpeed(): void {
    this.skipping = false;
  }

  clear(): void {
    this.queue = [];
    this.skipping = false;
  }

  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      while (this.queue.length > 0) {
        const event = this.queue.shift()!;
        if (this.skipping) {
          await this.callbacks.onEvent(event); // implementations no-op when skipping
        } else {
          await this.callbacks.onEvent(event);
        }
      }
      this.callbacks.onIdle?.();
    } finally {
      this.draining = false;
    }
  }
}
