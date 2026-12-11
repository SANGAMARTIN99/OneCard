# i18n Review (spec §9.16)

## Status: needs native Kiswahili review

The `sw.json` strings were written to sound natural rather than literal
(the spec's explicit requirement). A native speaker should review tone and
idiom before release. Key strings to prioritize:

| Key | Current (sw) | Notes |
|---|---|---|
| `table.oneCard` | "Niko Kadi!" | Spec-mandated brand line; confirm it reads naturally |
| `table.yourMove` | "Zamu yako." | Tone: warm, short |
| `table.botTookOver` | "{{name}} ameondoka. Bot anacheza kwa niaba yake." | Long sentence; check flow |
| `result.lose` | "Mchezo mzuri, {{name}}. Tuje tena?" | Encouraging tone is a spec requirement (§9.10.9) |
| `rules.stacking` | "Kujipanga: cheza 2 au 3 kwenye adhabu ili kuipitisha" | Technical term; may need a gloss |
| `nearby.permissionBody` | Bluetooth explanation | Plain-language check |
| `onboarding.step1Body` | "...katika ukumbi tulivu." | Check if "ukumbi tulivu" fits casual lounge tone |
| `collection.styleArtisanDesc` | "Michoro ya dhahabu na namba za Fraunces" | Check phrasing for card-face artwork |
| `achievements.*` | "Tuzo", "Macho Makali", etc. | Confirm achievement titles sound natural & fun |

## Conventions

- Interpolation uses `{{name}}`-style placeholders (i18next).
- English is the fallback (`fallbackLng: 'en'`).
- Language selection persists in settings (`language: 'en' | 'sw' | null`);
  `null` follows the device locale.
- Bot names (Zawadi, Juma…) and lobby personality lines come from
  `@onecard/host` (English default); localized lines use the
  `bot.line.<name>` key convention when the lobby screen renders them.
