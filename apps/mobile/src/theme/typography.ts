/**
 * Type scale (spec 9.3): sp values, line height ~1.3x body.
 * Fonts are loaded in `app/_layout.tsx` (Fraunces + Plus Jakarta Sans).
 */
export const fontFamilies = {
  display: 'Fraunces_600SemiBold',
  displayBold: 'Fraunces_700Bold',
  body: 'PlusJakartaSans_400Regular',
  bodyMedium: 'PlusJakartaSans_500Medium',
  bodySemiBold: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
} as const;

export type TextRole = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';

export const typeScale: Record<
  TextRole,
  { fontSize: number; lineHeight: number; fontFamily: string }
> = {
  display: { fontSize: 40, lineHeight: 52, fontFamily: fontFamilies.displayBold },
  title: { fontSize: 28, lineHeight: 36, fontFamily: fontFamilies.display },
  heading: { fontSize: 20, lineHeight: 26, fontFamily: fontFamilies.bodySemiBold },
  body: { fontSize: 16, lineHeight: 21, fontFamily: fontFamilies.body },
  label: { fontSize: 14, lineHeight: 18, fontFamily: fontFamilies.bodyMedium },
  caption: { fontSize: 12, lineHeight: 16, fontFamily: fontFamilies.body },
};

/** Numeric/timer text: tabular figures prevent countdown jitter. */
export const tabularNums = {
  fontVariant: ['tabular-nums'],
} as const;
