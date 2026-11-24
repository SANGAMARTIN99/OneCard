/**
 * Secrecy (spec §7): no message sent to a player may ever contain another
 * player's hand cards or the draw pile order.
 */

import { C, makeRoom, rig } from './helpers.js';

describe('hidden information', () => {
  it('never sends other players hand cards or draw pile cards to a viewer', () => {
    const { room, sink, humans } = makeRoom({ humans: 3, ready: true, start: true });
    const me = humans[0]!.playerId;
    sink.sent.clear(); // focus on messages from here on

    const secretIds = {
      othersHands: [
        C('S', 'K').id, C('S', 'Q').id, C('S', '4').id,
        C('D', '4').id, C('D', '5').id, C('D', '7').id,
      ],
      drawPile: [C('S', '2').id, C('S', '3').id, C('S', '5').id, C('D', '2').id],
    };
    const visible = new Set([C('H', '2').id, C('H', '9').id, C('H', '7').id]);

    rig(room, {
      hands: [[C('H', '2'), C('H', '9')], [C('S', 'K'), C('S', 'Q'), C('S', '4')], [C('D', '4'), C('D', '5'), C('D', '7')]],
      drawPile: [C('S', '2'), C('S', '3'), C('S', '5'), C('D', '2')],
      topCard: C('H', '7'),
      currentSeat: 0,
    });
    room.handleMessage(me, {
      t: 'intent',
      clientSeq: 1,
      action: { type: 'play', cardId: C('H', '2').id },
    });
    room.handleMessage(me, { t: 'requestSnapshot' });

    const cardIdPattern = /(?:test|d[01])-([SHDC])-([A2-9JQK]|10)/g;
    for (const msg of sink.messagesTo(me)) {
      const json = JSON.stringify(msg);
      const found = [...json.matchAll(cardIdPattern)].map((m) => m[0]);
      for (const id of found) {
        expect(visible.has(id)).toBe(true); // only own cards + public discards
      }
      for (const secret of [...secretIds.othersHands, ...secretIds.drawPile]) {
        expect(json).not.toContain(secret);
      }
    }
    // And structurally: every view's player list is hand counts only.
    for (const msg of sink.messagesTo(me)) {
      if (msg.t === 'events' || msg.t === 'snapshot') {
        expect(msg.view.players.every((p) => !('hand' in p))).toBe(true);
        expect(msg.view.drawPileCount).toBe(4);
      }
    }
  });
});
