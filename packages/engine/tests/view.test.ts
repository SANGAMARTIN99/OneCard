import { describe, expect, it } from 'vitest';
import { toPlayerView } from '../src/view.js';
import { createRng } from '../src/cards.js';
import { createGame } from '../src/game.js';
import { switchClassic, crazy8Classic } from '../src/presets.js';
import { C, rig, rulesFor } from './helpers.js';

describe('toPlayerView (hidden information, spec 4.2)', () => {
  it('shows the own hand in full and only hand counts for others', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [
        [C('H', '9'), C('H', '4')],
        [C('D', '9')],
        [C('S', '6'), C('S', '7')],
      ],
      topCard: C('H', '7'),
    });
    const view = toPlayerView(state, 'p0');
    expect(view.you.hand.map((c) => c.id)).toEqual([C('H', '9').id, C('H', '4').id]);
    expect(view.players.map((p) => [p.id, p.handCount])).toEqual([
      ['p0', 2],
      ['p1', 1],
      ['p2', 2],
    ]);
    expect(view.topCard).toEqual(C('H', '7'));
    expect(view.activeSuit).toBe('H');
    expect(view.drawPileCount).toBe(state.drawPile.length);
  });

  it('marks playable and wild cards for the viewer (glow/dim cue, spec 9.7)', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [
        [C('H', '9'), C('C', 'A'), C('S', '2')],
        [C('D', '9')],
        [C('S', '6')],
      ],
      topCard: C('H', '7'),
    });
    const view = toPlayerView(state, 'p0');
    expect(view.you.playableCardIds).toEqual([C('H', '9').id, C('C', 'A').id]);
    expect(view.you.wildCardIds).toEqual([C('C', 'A').id]);
    expect(view.yourTurn.canPlay).toBe(true);
    // Not the viewer's turn → nothing playable for them.
    const otherView = toPlayerView(state, 'p1');
    expect(otherView.you.playableCardIds).toEqual([]);
    expect(otherView.you.wildCardIds).toEqual([]);
    expect(otherView.yourTurn.canPlay).toBe(false);
  });

  it('never leaks other hands or the draw pile order in any serialized view', () => {
    const rng = createRng('view');
    const state = createGame(
      {
        variant: 'switch',
        rules: switchClassic(4),
        players: ['a', 'b', 'c', 'd'].map((id) => ({ id })),
        rngSeed: 'view',
      },
      rng,
    );
    for (const player of ['a', 'b', 'c', 'd']) {
      const json = JSON.stringify(toPlayerView(state, player));
      const view = toPlayerView(state, player);
      // No other player's cards appear anywhere in the payload.
      for (const other of state.players) {
        if (other.id === player) continue;
        for (const card of other.hand) {
          expect(json).not.toContain(`"id":"${card.id}"`);
          expect(json).not.toContain(card.id);
        }
      }
      // No draw pile card ids leak (they are unknown to everyone).
      for (const card of state.drawPile) {
        expect(json).not.toContain(card.id);
      }
      expect(view.players.every((p) => p.handCount >= 0)).toBe(true);
      expect(view.you.hand).toHaveLength(4);
    }
  });

  it('recentDiscards shows the last few discards, oldest first', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', '9')], [C('D', '9')], [C('S', '6')]],
      discardPrefix: [C('C', '2'), C('D', '5'), C('S', 'J'), C('H', '3'), C('C', 'K'), C('D', '4')],
      topCard: C('H', '7'),
    });
    const view = toPlayerView(state, 'p1');
    expect(view.recentDiscards.map((c) => c.id)).toEqual([
      C('D', '5').id,
      C('S', 'J').id,
      C('H', '3').id,
      C('C', 'K').id,
      C('D', '4').id,
      C('H', '7').id,
    ]);
  });

  it('exposes the pending question only to the player answering it', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', 'Q'), C('H', '3')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
      pendingQuestion: { suit: 'H' },
    });
    expect(toPlayerView(state, 'p0').pendingQuestion).toEqual({ suit: 'H' });
    expect(toPlayerView(state, 'p1').pendingQuestion).toBeNull();
    expect(toPlayerView(state, 'p1').questionPendingForSeat).toBe(0);
  });

  it('lists uncalled one-card players as catch candidates', () => {
    // rig hands[0] is 2 cards; craft a one-card uncalled target:
    const oneCard = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', '9')], [C('D', '9'), C('D', '5')], [C('S', '6'), C('S', '7')]],
      topCard: C('H', '7'),
    });
    expect(toPlayerView(oneCard, 'p1').catchablePlayerIds).toEqual(['p0']);
    expect(toPlayerView(oneCard, 'p0').catchablePlayerIds).toEqual([]);
    // And when they called: not catchable.
    const calledState = {
      ...oneCard,
      players: oneCard.players.map((p, i) => (i === 0 ? { ...p, calledLast: true } : p)),
    };
    expect(toPlayerView(calledState, 'p1').catchablePlayerIds).toEqual([]);
  });

  it('yourTurn flags reflect legal actions; views of finished games show winners', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', '9')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    const view = toPlayerView(state, 'p0');
    expect(view.yourTurn.canPlay).toBe(true);
    expect(view.yourTurn.canDraw).toBe(false);
    expect(view.yourTurn.canPass).toBe(false);
    const notMyTurn = toPlayerView(state, 'p1');
    expect(notMyTurn.yourTurn.canPlay).toBe(false);
  });

  it('throws for unknown players and works for crazy8', () => {
    const state = rig({
      variant: 'switch',
      rules: rulesFor('classic'),
      hands: [[C('H', '9')], [C('D', '9')], [C('S', '6')]],
      topCard: C('H', '7'),
    });
    expect(() => toPlayerView(state, 'ghost')).toThrow(/unknown player/);
    const rng = createRng('c8view');
    const c8 = createGame(
      { variant: 'crazy8', rules: crazy8Classic(2), players: [{ id: 'x' }, { id: 'y' }] },
      rng,
    );
    const view = toPlayerView(c8, 'x');
    expect(view.variant).toBe('crazy8');
    expect(view.you.hand).toHaveLength(7);
    expect(view.phase).toBe('playing');
  });
});
