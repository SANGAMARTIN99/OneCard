/** Color tokens (spec 9.2). All text/background pairs must meet WCAG AA. */
import type { TableThemeId } from '../services/storage';

export const colors = {
  // Backgrounds
  bgDeep: '#0A1020', // app background (ink navy)
  bgSurface: '#111B30', // cards/panels
  bgRaised: '#18253F', // elevated panels, modals
  bgOverlay: 'rgba(5, 9, 18, 0.72)',

  // Table felt (gradient, see 9.7)
  feltCenter: '#14574F',
  feltMid: '#0E3F3A',
  feltEdge: '#082623',

  // Brand / accents
  gold: '#E8B84A',
  goldSoft: '#F6DC95',
  goldDeep: '#B98A2B',
  emerald: '#2FD39A', // success, "your turn" glow
  ruby: '#FF5C70', // danger, penalties
  amber: '#FFB43A', // warnings, timers low
  sky: '#5AA9FF', // info, links

  // Text
  textPrimary: '#F5F1E6',
  textSecondary: '#A9B4CA',
  textMuted: '#6D7893',
  textOnGold: '#1A1405',

  // Card faces
  cardFace: '#FBF8F0', // warm ivory
  cardEdge: '#E4DCCB',
  cardShadow: 'rgba(0,0,0,0.45)',

  // Suits: classic (2-color) default
  suitBlack: '#1B2030',
  suitRed: '#D8404E',
  // Suits: four-color mode (accessibility toggle, colorblind-friendly)
  suit4: { S: '#1B2030', H: '#D8404E', D: '#2F6FDE', C: '#1E9E62' } as Record<'S' | 'H' | 'D' | 'C', string>,

  // Gradients (use via expo-linear-gradient / Skia)
  goldGradient: ['#F6DC95', '#E8B84A', '#B98A2B'] as const,
  panelGradient: ['#1B2A47', '#111B30'] as const,
} as const;

export type AppColors = typeof colors;

export type CosmeticRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface TableThemeDef {
  id: TableThemeId;
  name: string;
  gradient: [string, string, string];
  edge: string;
  swatch: string;
  unlockLevel: number;
  rarity: CosmeticRarity;
}

export const TABLE_THEMES: Record<TableThemeId, TableThemeDef> = {
  emerald: {
    id: 'emerald',
    name: 'Emerald Lounge',
    gradient: [colors.feltMid, colors.feltCenter, colors.feltEdge],
    edge: colors.feltEdge,
    swatch: colors.feltCenter,
    unlockLevel: 1,
    rarity: 'common',
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight Navy',
    gradient: ['#14213D', '#1B2D52', '#091022'],
    edge: '#091022',
    swatch: '#1B2D52',
    unlockLevel: 3,
    rarity: 'rare',
  },
  crimson: {
    id: 'crimson',
    name: 'Crimson Velvet',
    gradient: ['#4A1522', '#681D2E', '#240910'],
    edge: '#240910',
    swatch: '#681D2E',
    unlockLevel: 7,
    rarity: 'epic',
  },
  sahara: {
    id: 'sahara',
    name: 'Sahara Sand',
    gradient: ['#5C4727', '#7A5E32', '#2E2312'],
    edge: '#2E2312',
    swatch: '#7A5E32',
    unlockLevel: 11,
    rarity: 'legendary',
  },
};
