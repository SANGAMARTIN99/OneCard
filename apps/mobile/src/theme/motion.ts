/** Motion tokens (spec 9.5). Respect Reduce Motion — replace flights and
 * bounces with short fades, disable confetti and parallax. */
export const motion = {
  duration: { instant: 90, fast: 160, base: 240, slow: 400, hero: 700 } as const,
  easing: {
    /** easeOutExpo-like, default. */
    standard: [0.22, 1, 0.36, 1] as const,
    emphasized: [0.16, 1, 0.3, 1] as const,
    exit: [0.4, 0, 1, 1] as const,
  },
  spring: {
    /** Snappy but soft — card flights. */
    card: { damping: 18, stiffness: 220, mass: 0.9 } as const,
    /** Playful pops. */
    bounce: { damping: 12, stiffness: 260, mass: 0.8 } as const,
    /** Panels, sheets. */
    gentle: { damping: 24, stiffness: 140, mass: 1.0 } as const,
  },
  stagger: { deal: 90, hand: 28, list: 40 } as const,
} as const;
