export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
export type SuitMode = 'classic' | 'fourColor';

export const SUITS: Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const CARD_PALETTE = {
  paperLight: '#FFFDF8',
  paperShade: '#F3ECDC',
  edge: '#E4DCCB',
  gold: '#E8B84A',
  goldSoft: '#F6DC95',
  goldDeep: '#B98A2B',
  ink: '#1B2030',
  ruby: '#D8404E',
  sapphire: '#2F6FDE',
  emerald: '#1E9E62',
  ember: '#D9622B',
  navy: '#0A1020',
  navy2: '#111B30',
  navy3: '#18253F',
  crimson: '#7E1628',
  crimsonDeep: '#4B0C18',
} as const;

const CLASSIC: Record<Suit, string> = {
  S: CARD_PALETTE.ink,
  C: CARD_PALETTE.ink,
  H: CARD_PALETTE.ruby,
  D: CARD_PALETTE.ruby,
};
const FOUR: Record<Suit, string> = {
  S: CARD_PALETTE.ink,
  H: CARD_PALETTE.ruby,
  D: CARD_PALETTE.sapphire,
  C: CARD_PALETTE.emerald,
};

export function suitColor(suit: Suit, mode: SuitMode = 'classic'): string {
  return (mode === 'fourColor' ? FOUR : CLASSIC)[suit];
}

export const SUIT_NAMES: Record<Suit, string> = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
export const RANK_NAMES: Record<Rank, string> = {
  A: 'ace',
  '2': 'two',
  '3': 'three',
  '4': 'four',
  '5': 'five',
  '6': 'six',
  '7': 'seven',
  '8': 'eight',
  '9': 'nine',
  '10': 'ten',
  J: 'jack',
  Q: 'queen',
  K: 'king',
};
