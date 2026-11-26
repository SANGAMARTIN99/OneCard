/** Lightweight Prometheus-format metrics (spec §7 observability). */

export class Metrics {
  private intentsTotal = 0;
  private socketsActive = 0;
  private gamesFinishedTotal = 0;
  private gameLengthMsTotal = 0;
  private messagesTotal = 0;
  private rejectionsTotal = 0;

  intent(): void {
    this.intentsTotal += 1;
  }
  message(): void {
    this.messagesTotal += 1;
  }
  rejection(): void {
    this.rejectionsTotal += 1;
  }
  socketConnected(): void {
    this.socketsActive += 1;
  }
  socketDisconnected(): void {
    this.socketsActive = Math.max(0, this.socketsActive - 1);
  }
  gameFinished(lengthMs: number): void {
    this.gamesFinishedTotal += 1;
    this.gameLengthMsTotal += lengthMs;
  }

  render(activeRooms: number): string {
    const lines = [
      '# TYPE onecard_active_rooms gauge',
      `onecard_active_rooms ${activeRooms}`,
      '# TYPE onecard_active_sockets gauge',
      `onecard_active_sockets ${this.socketsActive}`,
      '# TYPE onecard_intents_total counter',
      `onecard_intents_total ${this.intentsTotal}`,
      '# TYPE onecard_messages_total counter',
      `onecard_messages_total ${this.messagesTotal}`,
      '# TYPE onecard_rejections_total counter',
      `onecard_rejections_total ${this.rejectionsTotal}`,
      '# TYPE onecard_games_finished_total counter',
      `onecard_games_finished_total ${this.gamesFinishedTotal}`,
      '# TYPE onecard_avg_game_length_ms gauge',
      `onecard_avg_game_length_ms ${
        this.gamesFinishedTotal === 0
          ? 0
          : Math.round(this.gameLengthMsTotal / this.gamesFinishedTotal)
      }`,
    ];
    return `${lines.join('\n')}\n`;
  }
}
