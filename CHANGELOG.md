# Changelog

All notable changes to this project will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Conventional Commits](https://www.conventionalcommits.org/).

## [Unreleased]

### Added (Phase 0 — Foundation)

- pnpm workspace monorepo: `packages/*`, `apps/*`; strict TypeScript base config;
  ESLint (flat, type-checked) + Prettier; GitHub Actions CI (typecheck, lint,
  tests, coverage, 10k-game property suite).
- `apps/mobile`: Expo (SDK 58) app shell with expo-router, the full design-system
  theme tokens (colors, typography, spacing/radii/glass, motion — spec §9.2–9.5),
  Fraunces + Plus Jakarta Sans font loading, and the blank themed home screen.
- `DECISIONS.md` documenting every default decision taken so far.

### Added (Phase 1 — Engine)

- `packages/engine` — pure TypeScript game engine (no I/O, no framework imports):
  - Cards & decks (1–2 decks, spec id format), Fisher–Yates shuffle, seeded
    mulberry32 RNG, Crazy Eights point values.
  - `RuleConfig` validation and variant-aware power resolution (Crazy Eights ↔
    Switch share one config shape).
  - All four presets: `crazy8.classic`, `switch.classic`, `switch.simple`,
    `switch.hardcore` (auto 2 decks for 6 players, 7-card hands for 2-player C8).
  - Full rules state machine: suit/rank/wild matching, penalty stacking
    (`off` / `sameRank` / `twoAndThree`), A♠ draws, skips, reverses (incl.
    2-player king-as-skip), question cards with same-suit/question answers and
    fail draws, draw modes (`drawUntilPlayable`, `drawOneThenPlayOrPass`,
    `drawOneThenPass`), reshuffles (keeping the top card), `cannotFinishOnPowerCard`,
    last-card call/catch, all-pass deadlock resolution, `firstOut` and
    `playUntilOneLeft` win conditions. Pure: `applyAction` never mutates its input.
  - `toPlayerView` hidden-information projection (own hand in full, others'
    hand counts, top card + recent history, draw pile count — nothing else).
  - Bots (easy/normal/hard) with suit-dumping, wild-saving, leader-targeting
    skips/penalties, call forget rates, and catch behavior; deterministic under
    a seeded RNG.
  - `simulateBotGame` bot-vs-bot runner with per-action card-conservation checks.
  - Termination guard (`MAX_RESHUFFLES`) found by and validated against the
    10,000-game property suite.

### Tests (Phase 1 acceptance)

- 107 unit/edge/golden/property tests; fast-check property suite at 10,000
  games per variant across 2–6 players and all presets (turn cap 2,000).
- Golden tests: two seeded games with fixed event logs committed as fixtures.
- Coverage (v8): **98.9% lines, 95.87% branches, 100% functions** — enforced at
  95% thresholds in `vitest.config.ts` and CI.

### Added (Phase 5 — protocol, host, server)

- `packages/protocol` — zod schemas for every §6 wire message (strict objects,
  unknown fields rejected), room-code utilities (unambiguous alphabet),
  engine-parity tests so schemas can never drift from the engine. Extended
  `PlayerView.you` with `playableCardIds` / `wildCardIds` for the client
  glow/dim cue.
- `packages/host` — the authoritative room controller: seating, ready-up,
  host-only controls, intent validation with idempotent retry drops,
  sequenced event broadcast with per-player hidden-information views (deal
  events projected), 3s "One Card!" catch windows, bot turns with
  human-like delays, 20s disconnect grace → bot takeover, turn-timer
  misses → auto-play then takeover, reconnect + handback at next turn,
  one-tap rematch, room expiry (10min lobby / 2h post-game).
- `apps/server` — Fastify REST (device auth with JWT access/refresh, profile
  with profanity filter, stats, UTC-day daily reward, health, Prometheus
  metrics) + Socket.IO `/play` namespace (zod-validated messages, per-socket
  10 intents/s token bucket, room create/join by code, reconnect by seat
  token, XP + GameResult recording). Prisma schema for Postgres, in-memory
  `UserStore` default, Dockerfile + docker-compose + DEPLOY.md +
  .env.example. Crypto-backed host RNG on the server; pino logs; rate-limited
  HTTP (100/min; 30/min auth).

### Tests (Phase 5 acceptance)

- Protocol: 21 tests (schema acceptance/rejection + engine round-trip).
- Host: 23 tests with fake timers (lobby, intents, catch windows, turn timers,
  2-miss takeover, disconnect → takeover → reconnect handback, full bot game
  + one-tap rematch, secrecy, RoomManager sweeps).
- Server: 13 tests including the spec §7 integration — four real socket
  clients play a full **seeded** game, one disconnects mid-game (bot
  takeover), reconnects with the seat token (handback), the game finishes,
  XP is granted (80 win / 15 loss), and the secrecy assertion proves no
  other player's cards ever left the server.

### Added (Phases 2–4 — mobile)

- Transport layer (§4.1): `OnlineTransport` (Socket.IO, zod-validated inbound,
  reconnect with backoff), `LocalTransport` (vs bots — runs the real `Room`
  in-process, identical rules to online), `NearbyTransport` shell (Phase 6
  scaffold; iOS shows the spec's disabled state).
- `gameStore` (zustand, RN-free) with pure message routing, clock-skew-safe
  timers, clientSeq continuity; `EventQueue` (§10.1) for sequential
  animation playback with fast-forward.
- Design system (§9.6): `PlayingCard` (corner indices, pip layouts, original
  J/Q/K crest art, power hints, playable glow/dim), `CardBack` (3
  Kente-inspired designs), `Button` (gold gradient/secondary/ghost/danger +
  loading), `Panel` (glass), `Avatar` (turn ring, status dot), `SuitIcon`
  (SVG, four-color mode), `SuitPicker` (§9.9 with "most cards" hint),
  `TurnTimerRing` (emerald→amber→ruby), `CodeInput`, Toggle/Stepper/
  SegmentedControl, `dev/gallery` showcase (52-card deck render).
- Game table (§9.7): felt gradient, opponent seats with mini fans + turn
  halos, draw/discard piles + active-suit chip, direction indicator,
  penalty/question chips, "One Card!"/Catch actions, arc-fan hand with
  tap-to-confirm, result overlay with one-tap rematch.
- Screens: splash, home (greeting, daily reward, play modes, XP bar, rejoin),
  quick-play vs bots, play online (create/join by code), create table
  (presets + custom rules + live summary), lobby (huge code, seats, ready,
  add-bot, host start), rules reference, collection, profile, settings.
- i18n (en + sw) with natural Swahili strings flagged for native review
  (docs/i18n-review.md); settings persisted via MMKV (in-memory fallback).

### Tests (Phases 2–4)

- Mobile: 5 logic tests — store routing, event queue ordering, and a full
  LocalTransport bot game through the real protocol (secrecy asserted).
- All packages: **typecheck (strict) + lint + 171 tests green.**

### Known pending (device verification — DECISIONS #26/#44/#46)

- On-device visual/60fps pass, Reanimated card flights, Skia confetti, native
  Nearby Connections module (Kotlin), licensed audio assets.

### Added (Spec audit & Artisan deck integration)

- **Artisan card deck (`files/onecard-cards` → `apps/mobile/src/ui/cards/`):**
  - Integrated all 52 bespoke vector card faces (Fraunces Bold vector glyph
    outlines, original gold line-art J/Q/K emblems, Ace sunbursts, Switch power
    badges, classic + four-color modes) and 3 new card backs (`kente`,
    `lattice`, `ruby`) as selectable options alongside the existing Lounge
    Classic faces and backs.
  - Added `cardStyle` (`artisan` / `lounge`) switcher in Settings and
    interactive preview/equip in Collection, plus `apps/mobile/assets/LICENSES.md`.
- **Interactive Collection & Table Cosmetics:**
  - Interactive equip for Card Deck Styles, 6 Card Backs, 4 Table Themes
    (`emerald`, `midnight`, `crimson`, `sahara`), and 4 Avatar Frames.
- **Onboarding & Retention:**
  - 3-step skippable Onboarding flow (`app/onboarding.tsx`) with name +
    12-avatar picker and direct launch into a first friendly game vs bot.
  - Working 7-day Daily Reward claim ladder (`claimDailyRewardLocal`), local XP
    & level progression (`recordLocalGameResult`), and 10 unlockable
    achievements (`src/services/achievements.ts`) rendered on Profile.
- **Table, SuitPicker, Create, Lobby, Rules & Settings polish:**
  - `TableScreen`: equipped felt gradient theme, quick-rules `?` modal & sound
    mute toggle in top bar, reconnection banner, 2–6 player opponent seat
    rendering, 8-emote tray + floating opponent emote bubbles (with mute
    setting), unplayable card tap toast, and post-game XP/achievement summary.
  - `SuitPicker`: 8-second auto-select countdown so games never stall.
  - `CreateTableScreen`: added `crazy8.classic` preset, `drawMode` control,
    and `turnTimerSeconds` stepper.
  - `LobbyScreen`: native Share button with `onecard://join/<code>` deep link
    and automatic transition to table on game start; `play/table` renders Lobby
    until the game begins.
  - `RulesScreen`: fixed Q/8 rule key mapping, added live search filter and
    Crazy Eights rules section.
  - `SettingsScreen` & `HomeScreen`: linked Settings via header gear icon and
    hidden tab route; added deck style, mute emotes, and replay onboarding.
- **Tests:** added `apps/mobile/tests/cards.test.ts` (all 52 faces × 2 color
  modes + power badges + 3 Artisan backs) and `apps/mobile/tests/progression.test.ts`
  (daily reward ladder, XP/achievements, cosmetic settings persistence).

### Added (UI & 60fps Reanimated Motion Polish)

- **Design system & motion primitives (`src/ui/motion/`, `src/ui/components/`):**
  - `useMotionConfig`: honors both OS Reduce Motion and in-app `reduceMotion` /
    `dataSaver` Lite-visuals toggles.
  - `LoungeBackdrop`: atmospheric radial lounge gradient with subtle gold &
    emerald ambient glow orbs (skipped in Lite mode).
  - `ConfettiBurst`, `Banner`, `Skeleton`, and `EmptyState` components (§9.6).
  - Upgraded `Button` (Reanimated press spring + custom inline rotating SVG
    gold spinner), `Panel` (gradient & gold/emerald accent glow), `Avatar`
    (pulsing gold turn halo), and `CodeInput` (shake on invalid code).
- **Root gesture handler & bottom tabs:** wrapped root layout in
  `GestureHandlerRootView` and polished the 4-tab bar with gold active pill
  highlights.
- **Game Table & Hand animations (§9.7, §9.9, §9.10.9):**
  - `Hand`: Reanimated spring arc fan, playable card lift, invalid-tap card
    shake, and `Gesture.Pan` upward drag-to-play with velocity tilt.
  - `TableScreen`: animated your-turn emerald bottom glow + throttled "Your
    move." banner, rotating direction ring, 3-layer stacked draw pile with
    pulse when forced to draw, fanned discard history + top-card pop + active
    suit chip bounce, penalty bounce, and themed `Banner` alerts.
  - `SuitPicker`, `OpponentSeat`, and `ResultOverlay`: staggered suit tile
    entrances, animated emote bubbles, rotating winner halo, and confetti.
- **Screen polish:** fanned card deal animation on `Splash`, Switch/Crazy Eights
  selector tiles + daily-reward confetti on `Home`, 3-ring radar pulse on
  `Play Nearby`, animated seat joins on `Lobby`, and `LoungeBackdrop` across all
  screens.


