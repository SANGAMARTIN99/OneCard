/**
 * Bot identity (spec §5.6): friendly names, avatars, and a personality line
 * shown in the lobby. Names are host-side; the mobile app localizes the
 * personality lines via i18n keys `bot.line.<name>`.
 */

export const BOT_NAMES: readonly string[] = [
  'Zawadi', 'Juma', 'Neema', 'Baraka', 'Rehema', 'Tumaini', 'Asha', 'Simba',
  'Kilio', 'Furaha', 'Daudi', 'Malaika',
];

/** Bot avatar ids (index-based, mapped to original art in the mobile app). */
export function botAvatarId(index: number): string {
  return `bot-${(index % 8) + 1}`;
}

export const BOT_PERSONALITIES: Readonly<Record<string, string>> = {
  Zawadi: 'Plays for the story, not the win.',
  Juma: 'Hmm, tough one…',
  Neema: 'Quiet hands, loud wins.',
  Baraka: 'Lucky? Maybe. Good? Definitely.',
  Rehema: 'Patient like a Sunday afternoon.',
  Tumaini: 'One card away from greatness.',
  Asha: 'Fast fingers, faster comebacks.',
  Simba: 'Roars only when stacking.',
  Kilio: 'Never lets a "One Card!" slip.',
  Furaha: 'Here for the fun of it.',
  Daudi: 'Counts cards, counts on you not to.',
  Malaika: 'Plays like a blessing.',
};
