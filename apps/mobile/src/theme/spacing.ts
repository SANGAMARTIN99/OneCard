/** Spacing scale (spec 9.4): use only these. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export type SpacingKey = keyof typeof spacing;

/** Radii (spec 9.4). `card` scales with card width at use sites. */
export const radii = {
  sm: 10,
  md: 16,
  lg: 24,
  xl: 32,
  card: 12,
  pill: 999,
} as const;

/**
 * Glass panels: bgSurface at 85% opacity with a 1px light hairline border.
 * Blur is optional and must be disabled on low-end devices (spec 9.14).
 */
export const glass = {
  background: 'rgba(17, 27, 48, 0.85)',
  borderColor: 'rgba(255, 255, 255, 0.06)',
  borderWidth: 1,
  /** Subtle top inner highlight for the "glass edge". */
  highlight: 'rgba(255, 255, 255, 0.06)',
} as const;
