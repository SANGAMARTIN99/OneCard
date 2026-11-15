# ONECARD — Multiplayer Card Games App
### Full Build Specification for the Coding Agent (v1.0)

> **App name:** *OneCard*. Keep it in one constant (`APP_NAME`) so it can be changed in one place. The name echoes the "last card" moment that every game of Switch and Crazy Eights builds toward, so use it in the brand voice (see 9.16).
> **Version 1 games:** Crazy Eights and Switch.
> **Version 2 games (not now):** Rummy, Go Fish, and others. Architecture must make adding them easy.
> **Platforms:** Android first. iOS builds and runs, but Bluetooth/Nearby is Android-only in v1.

---

## 0. HOW YOU (THE AGENT) MUST WORK

Read this section first. It overrides your defaults.

1. **Follow the phases in Section 14, in order.** Do not start a phase until the previous one's acceptance criteria pass.
2. **The game engine comes first and is pure TypeScript.** It has zero imports from React Native, Node networking, or any UI library. Every rule is covered by unit tests before any UI is built on it.
3. **UI quality is a first-class requirement, not polish at the end.** Build the design system (Section 9) before building screens. No default React Native look anywhere: no stock buttons, no system fonts, no unstyled lists.
4. **Never hardcode rules.** Switch varies by region and group. Every special-card behavior is controlled by the `RuleConfig` object (Section 5).
5. **The host is authoritative.** Clients send *intents*; the host validates and broadcasts results. A client must never be trusted, and must never receive another player's hand.
6. **60 fps is a requirement.** All card animation runs on the UI thread with Reanimated worklets. No animation driven by React state updates.
7. **When a rule or design detail is ambiguous, pick the option marked "default", note it in `DECISIONS.md`, and continue.** Do not stall. Items in Section 15 are known open questions.
8. **Keep a `DECISIONS.md` and a `CHANGELOG.md`.** Commit small and often, using conventional commits (`feat:`, `fix:`, `test:`).
9. **Definition of done for any task:** code compiles with `strict` TypeScript, lint passes, tests pass, and you have actually run it and looked at it (for UI, on a real device or emulator).

---

## 1. PRODUCT VISION

A beautiful, fast, social card-game app where friends can play **in the same room over Bluetooth/Nearby with no internet**, or **anywhere in the world online using a room code**.

**The feeling we are building:** a late-night game with friends at a polished private lounge. It should feel rich, calm, and confident, with satisfying card snaps, soft glows, warm gold accents, and tactile feedback. It should never feel like a cheap template.

**Why players come back:**
- Every interaction feels good (sound, haptics, motion).
- Fast loop: open app, tap Play, in a game within 10 seconds.
- Social: room codes, rematch with one tap, emotes, friend invites.
- Progress: XP, levels, streaks, collectible card backs and table themes.
- Fairness and trust: server-authoritative, no cheating, clean reconnects.

**Primary users:** casual players in East Africa and beyond, on mid-range Android phones, often with weak or expensive data. **Performance, small app size, and low data use matter.**

---

## 2. SCOPE

### In scope for v1
- Games: **Crazy Eights**, **Switch**
- 2–6 players (Switch and Crazy Eights both support up to 6 with a 2-deck option)
- Modes:
  - **Play vs Bots** (offline, single device)
  - **Nearby** (Android↔Android, no internet, host-based)
  - **Online** (room codes; matchmaking is v1.5)
- Configurable rules with presets
- Full design system, animations, sound, haptics
- Anonymous accounts (device-based), profile, stats, XP, levels, daily reward, streaks
- Reconnect handling, turn timers, bot takeover when a player drops
- English and Swahili (i18n scaffolding from day one)

### Out of scope for v1 (do not build, but do not block)
- Rummy, Go Fish, other games (the architecture must allow them)
- Android↔iPhone Bluetooth (users are told to use Online)
- Local Wi-Fi/hotspot mode (planned v1.5, see transport layer)
- Real-money anything. No gambling, no betting, no cash prizes.
- In-app purchases (design cosmetics to be purchasable later, but unlock via XP in v1)
- Public matchmaking and ranked ladders

---

## 3. TECH STACK

### Mobile app (`apps/mobile`)
| Concern | Choice |
|---|---|
| Framework | React Native with **Expo (development build / custom dev client)**. Not Expo Go, because native modules are required. |
| Language | TypeScript, `strict: true` |
| Navigation | `expo-router` |
| Animation | `react-native-reanimated` v3+ (worklets, shared values), `react-native-gesture-handler` |
| Graphics | `@shopify/react-native-skia` for card glow, felt texture, confetti, particles. Plain SVG (`react-native-svg`) for suit icons and static card art. |
| State | `zustand` (UI/session state). Game state comes from the engine/host, not hand-rolled in components. |
| Haptics | `expo-haptics` |
| Audio | `expo-audio` (or `expo-av` if unavailable). Preload all sounds at startup. |
| Fonts | `expo-font` with `@expo-google-fonts/*` |
| Storage | `react-native-mmkv` (fast, synchronous) for settings and profile cache |
| i18n | `i18next` + `react-i18next` (en, sw) |
| Nearby play | Android native module wrapping **Google Nearby Connections API** (`P2P_STAR` strategy). Evaluate current maintained RN wrappers first. If none are maintained, write a small local Expo module in Kotlin. Document the choice in `DECISIONS.md`. |
| Testing | Jest + React Native Testing Library; Maestro for a few end-to-end flows |

### Backend (`apps/server`)
| Concern | Choice |
|---|---|
| Runtime | Node.js 20+ with TypeScript |
| HTTP | **Fastify** |
| Realtime | **Socket.IO** (reconnection, rooms, fallbacks) with binary-safe JSON messages |
| Validation | **zod** for every inbound message, shared with the client via `packages/protocol` |
| Database | **PostgreSQL** via **Prisma** (users, stats, progression). Room state stays in memory behind a `RoomStore` interface (Redis implementation later, for horizontal scaling). |
| Auth | Anonymous device accounts. The client generates a `deviceId` (UUID) stored in secure storage; the server issues a signed **JWT** (access) + refresh token. Upgradeable to phone/Google login later. |
| Randomness | Node `crypto.randomInt` / `crypto.randomBytes` for shuffling (Fisher–Yates). Never `Math.random` on the server. |
| Rate limiting | `@fastify/rate-limit` for HTTP; per-socket token bucket for game intents |
| Logging | `pino` structured logs |
| Deployment | Dockerfile + `docker-compose.yml` (app + Postgres). Target: Fly.io, Railway, or Render. Provide a `DEPLOY.md`. |
| Testing | Vitest for unit tests, plus an integration test that connects 4 real socket clients and plays a full game |

### Monorepo
Use **pnpm workspaces** (Turborepo optional).

```
onecard/
├─ apps/
│  ├─ mobile/                 # Expo app
│  └─ server/                 # Fastify + Socket.IO
├─ packages/
│  ├─ engine/                 # PURE TS: cards, rules, state machine, bots
│  ├─ protocol/               # zod schemas + TS types for all messages
│  └─ host/                   # Room/session controller (shared by server AND phone-host)
├─ docs/
├─ DECISIONS.md
├─ CHANGELOG.md
└─ pnpm-workspace.yaml
```

**Key architectural idea:** `packages/host` contains the room logic (seating, ready-up, turn timers, intent validation, bot takeover, per-player state projection). The **online server** runs it in Node. In **Nearby mode, the host player's phone runs the exact same code** locally, and other phones connect to it over Nearby Connections. This guarantees online and offline behave identically and halves the bug surface.

---

## 4. ARCHITECTURE

```
 ┌──────────────────────────── Mobile App ────────────────────────────┐
 │  UI (screens, table, cards)                                        │
 │      ▲ renders PlayerView            │ sends Intents               │
 │      │                               ▼                             │
 │  GameClient (zustand store) ◄──► Transport interface               │
 │                                   ├─ OnlineTransport (Socket.IO)   │
 │                                   ├─ NearbyTransport (Android)     │
 │                                   ├─ LocalTransport  (vs bots)     │
 │                                   └─ (future) WifiTransport        │
 └────────────────────────────────────────────────────────────────────┘
                          │ same protocol everywhere
 ┌────────────────────────▼──────────────────────────┐
 │  packages/host  (Room controller, authoritative)  │
 │      uses packages/engine (pure rules)            │
 └───────────────────────────────────────────────────┘
   runs on: Node server (online)  OR  host phone (nearby)  OR  in-app (vs bots)
```

### 4.1 Transport interface (mobile)

```ts
export type TransportKind = 'online' | 'nearby' | 'local';

export interface Transport {
  readonly kind: TransportKind;
  connect(opts: ConnectOptions): Promise<void>;
  disconnect(): Promise<void>;
  send(msg: ClientMessage): void;
  onMessage(handler: (msg: ServerMessage) => void): () => void; // returns unsubscribe
  onStatus(handler: (s: 'connecting' | 'connected' | 'reconnecting' | 'closed') => void): () => void;
}
```

The UI and game store only ever talk to `Transport`. Adding Wi-Fi/hotspot play later means adding one class.

### 4.2 Authority and hidden information
- The host holds the full state: draw pile, all hands, discard pile.
- Each client receives a **`PlayerView`** projection: *own hand in full*, *other players' hand sizes only*, discard pile top (plus recent history for animation), draw pile count.
- Clients **never** receive the draw pile order or other hands.
- Every state change is broadcast as a **sequenced event** (`seq` increments by 1). A client that detects a gap requests a full `snapshot`.

### 4.3 Reconnection
- Each seat has a `seatToken` issued on join. Reconnecting with it restores the seat and sends a fresh snapshot.
- If a player is disconnected for more than **20 seconds** (configurable) on their turn, or misses **2 turn timers**, a **bot takes over** their seat. If they return, the seat is handed back at the start of their next turn, with a clear UI banner.

---

## 5. GAME ENGINE SPECIFICATION (`packages/engine`)

### 5.1 Core types

```ts
export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 'A'|'2'|'3'|'4'|'5'|'6'|'7'|'8'|'9'|'10'|'J'|'Q'|'K';

export interface Card {
  id: string;          // unique across the deck(s), e.g. "d0-H-7"
  suit: Suit;
  rank: Rank;
}

export type Direction = 1 | -1;

export interface PlayerState {
  id: string;
  hand: Card[];
  calledLast: boolean; // last-card call declared ("One Card!" / "Niko Kadi!")
}

export interface GameState {
  variant: 'crazy8' | 'switch';
  rules: RuleConfig;
  players: PlayerState[];     // seat order
  drawPile: Card[];
  discardPile: Card[];        // top = last element
  currentSeat: number;
  direction: Direction;
  activeSuit: Suit;           // the suit that must be matched (differs from top card after wild)
  pendingPenalty: { count: number; kind: 'two' | 'three' | 'ace' | 'mixed' } | null;
  pendingQuestion: { suit: Suit } | null; // Switch: Q/8 "question" must be answered
  phase: 'playing' | 'finished';
  winners: string[];          // in finishing order
  seq: number;
  rngSeed?: string;           // test-only deterministic shuffles
}
```

### 5.2 Engine API (pure functions, no side effects, no I/O)

```ts
createGame(config: NewGameConfig, rng: Rng): GameState
getLegalActions(state: GameState, playerId: string): Action[]
applyAction(state: GameState, playerId: string, action: Action): Result<{ state: GameState; events: GameEvent[] }>
toPlayerView(state: GameState, playerId: string): PlayerView
botChooseAction(state: GameState, playerId: string, level: 'easy'|'normal'|'hard'): Action

type Action =
  | { type: 'play'; cardId: string; chosenSuit?: Suit; callLast?: boolean }
  | { type: 'draw' }               // draw per rules (penalty draw or normal draw)
  | { type: 'pass' }               // only when rules allow after drawing
  | { type: 'callLast' }           // declare "last card" out of turn window if allowed
  | { type: 'catchLast'; targetId: string }; // call out a player who forgot
```

`applyAction` must **never mutate** its input. It returns a new state plus a list of `GameEvent`s the UI uses to animate (`dealt`, `played`, `drawn`, `penaltyApplied`, `suitChanged`, `directionReversed`, `skipped`, `reshuffled`, `lastCalled`, `caught`, `finished`).

### 5.3 `RuleConfig`

```ts
export interface RuleConfig {
  presetId: string;                 // e.g. "switch.classic", "crazy8.classic", "custom"
  handSize: number;                 // C8: 5 (3+ players) or 7 (2 players). Switch: 4. Range 3–10.
  decks: 1 | 2;                     // auto 2 if players > 5, unless overridden
  drawMode: 'drawUntilPlayable' | 'drawOneThenPlayOrPass' | 'drawOneThenPass';
  maxDrawsPerTurn?: number;         // safety cap for drawUntilPlayable, default 5
  startCardMustBePlain: boolean;    // re-flip if start card is a power card. default true
  reshuffleDiscardWhenEmpty: boolean; // default true (keep top card)

  // Crazy Eights
  wildRank: Rank | null;            // C8 default '8'

  // Switch power cards (each can be turned on/off or remapped)
  switch: {
    two:   { enabled: boolean; draw: number };           // default draw 2
    three: { enabled: boolean; draw: number };           // default draw 3
    stackPenalties: 'off' | 'sameRank' | 'twoAndThree';  // default 'twoAndThree'
    ace:   { enabled: boolean; effect: 'wildSuit'; aceOfSpadesDraws: number | 0 }; // default wildSuit, spades 0
    jack:  { enabled: boolean; effect: 'skip' };         // default skip
    king:  { enabled: boolean; effect: 'reverse' | 'skip' }; // default reverse
    questionCards: { enabled: boolean; ranks: Rank[] };  // default ['Q','8']
    questionAnswerRule: 'sameSuitOrQuestion';            // answer must be same suit, or another question card
    questionFailPenalty: number;                         // default 1 (draw 1 if cannot answer)
    reverseIsSkipInTwoPlayer: boolean;                   // default true
  };

  // Finishing
  callLastRequired: boolean;        // must declare "One Card!" at 1 card. default true
  callLastPenalty: number;          // draw if caught not calling. default 2
  cannotFinishOnPowerCard: boolean; // default true (must finish on a plain card)
  winCondition: 'firstOut' | 'playUntilOneLeft'; // default 'firstOut'

  turnTimerSeconds: number | null;  // default 30 online, null offline/nearby
}
```

**Presets** to ship (shown as cards in the "Create Table" screen, with a "Custom" option exposing every switch):
- `crazy8.classic`
- `switch.classic` (the defaults above)
- `switch.simple` (only 2, A, J, K active; no stacking, no question cards; best for beginners)
- `switch.hardcore` (stacking on, Ace of spades draws 5, no finishing on power cards, call-last required)

### 5.4 Crazy Eights rules (`crazy8.classic`)
1. Standard 52-card deck. Deal 7 cards each for 2 players, 5 each for 3–6 players.
2. Flip one card to start the discard pile. If it is an 8 (wild) and `startCardMustBePlain` is true, reshuffle it into the pile and flip again.
3. Players take turns in order (clockwise). A card is playable if it matches the **active suit** or the **rank of the top card**, **or** it is an **8**.
4. An 8 may be played at any time and the player **chooses the new active suit**.
5. If a player has no playable card, they draw according to `drawMode` (default `drawUntilPlayable`, capped by `maxDrawsPerTurn`). If still unplayable after the cap or an empty pile, they pass.
6. The first player with no cards wins. (If `callLastRequired` is on, they must have called at one card.)
7. If the draw pile empties, shuffle the discard pile (except the top card) to form a new draw pile. If still no cards anywhere, the player passes. If all players pass consecutively, the game ends and the player with the fewest cards wins (tie: lowest card-point total).

### 5.5 Switch rules (`switch.classic`, a widely played East African variant)

**Deal:** 4 cards each (configurable). Flip a start card (must be a plain card by default).

**Basic play:** play a card matching the **active suit** or the **rank** of the top card.

| Card | Effect (defaults) |
|---|---|
| **2** | Next player must **draw 2**, unless they can stack a counter-penalty |
| **3** | Next player must **draw 3**, unless they can stack |
| **Ace** | **Wild:** may be played on anything; the player chooses the new active suit |
| **Jack** | **Skip** the next player |
| **King** | **Reverse** direction (in a 2-player game acts as Skip) |
| **Queen & 8** | **Question cards.** After playing one, the same player must immediately play an **answer**: a card of the **same suit**, or another question card. If they cannot, they **draw 1** and the turn passes. |
| Other cards | No effect |

**Penalty stacking (default `twoAndThree`):** if a player faces a pending penalty (e.g., "draw 2"), they may respond by playing a **2 or 3** instead of drawing; the penalty **adds up and passes on** (2 on 2 = 4 pending, then 3 on that = 7, and so on). A player who cannot or chooses not to stack must draw the **entire** pending total and loses their turn. While a penalty is pending, **no other card types are legal** (not even an Ace) unless the rule config allows it.

**Last card call (button label: "One Card!" in English, "Niko Kadi!" in Swahili):** when a player is about to be left with **one card**, they must tap the **"One Card!"** button (declared with the play or immediately after, within the **catch window** of 3 seconds). If another player taps **"Catch!"** during that window before the call, the player draws `callLastPenalty` cards. Bots also forget occasionally at "hard" level (never at "easy"), to make catching meaningful. The engine models this with `calledLast` and a `catchWindowEndsAt` timestamp supplied by the host.

**Winning:** first player to empty their hand **legally** wins. With `cannotFinishOnPowerCard` on, a player whose last remaining card is a power card (2, 3, A, J, K, Q, 8) **cannot play it to finish**; they must draw instead. (If the owner's group does not use this rule, it is one toggle.)

**Edge cases the tests must cover:**
- Start card is a power card (re-flip).
- Draw pile empties mid-penalty; discard is reshuffled; penalty draws continue.
- King in a 2-player game.
- Question card played as the last-but-one card.
- Stacked penalties across all players around the table.
- Ace played as an answer to a question card (only if rules allow; default **no**, only same suit or question card).
- Player is skipped while holding a pending penalty (penalty carries to the next non-skipped player, default **penalty is not skipped**: Jack cannot be played on a pending penalty).
- Disconnected player's seat taken over by a bot mid-penalty.

### 5.6 Bots (`packages/engine/bots`)
- **Easy:** plays a random legal card, rarely uses power cards strategically, never forgets the "One Card!" call.
- **Normal:** prefers to dump high-count suits, saves wild cards, uses skips against the player closest to winning.
- **Hard:** tracks seen cards, switches suit to one it holds most of and opponents have shown they lack, stacks penalties on leaders, sometimes forgets "One Card!" (about 8%).
- Bots **add a human-like thinking delay** of 700–1600 ms (host-side), with the delay applied in the host, not the engine.
- Bot names come from a localized list of friendly names, with an avatar and a small personality line shown in the lobby.

### 5.7 Engine tests (mandatory before moving on)
- **Card conservation invariant:** after every action in every test, `draw + discard + all hands == total cards in deck(s)`, with no duplicates.
- **Property-based test (`fast-check`):** simulate 10,000 full bot-vs-bot games per variant across 2–6 players and all presets. Assert: no thrown errors, every game terminates (turn cap 2,000), the invariant holds.
- **Golden tests:** deterministic seeded games with fixed expected event logs.
- Unit tests for each row of the rules tables above and each edge case.
- **Coverage target for `packages/engine`: ≥ 95% lines/branches.**

---

## 6. PROTOCOL (`packages/protocol`)

All messages are JSON, validated with zod on **both** ends. Every message has `v: 1` (protocol version).

### Client → Host
```ts
type ClientMessage =
  | { t: 'hello'; v: 1; seatToken?: string; profile: { name: string; avatarId: string } }
  | { t: 'createRoom'; rules: RuleConfig; maxPlayers: number; isPrivate: boolean }
  | { t: 'joinRoom'; code: string }
  | { t: 'ready'; ready: boolean }
  | { t: 'addBot'; level: 'easy'|'normal'|'hard' }       // host only
  | { t: 'removePlayer'; playerId: string }               // host only
  | { t: 'startGame' }                                    // host only
  | { t: 'intent'; clientSeq: number; action: Action }
  | { t: 'emote'; emoteId: string }
  | { t: 'requestSnapshot' }
  | { t: 'leave' }
  | { t: 'ping'; ts: number };
```

### Host → Client
```ts
type ServerMessage =
  | { t: 'welcome'; v: 1; playerId: string; seatToken: string }
  | { t: 'roomState'; room: RoomView }                    // lobby info
  | { t: 'snapshot'; seq: number; view: PlayerView }
  | { t: 'events'; seq: number; events: GameEvent[]; view: PlayerView }
  | { t: 'rejected'; clientSeq: number; reason: RejectReason }
  | { t: 'turnTimer'; seat: number; endsAt: number }      // server epoch ms + serverNow for skew
  | { t: 'emote'; from: string; emoteId: string }
  | { t: 'playerStatus'; playerId: string; status: 'connected'|'disconnected'|'bot' }
  | { t: 'error'; code: string; message: string }
  | { t: 'pong'; ts: number; serverNow: number };
```

**Rules:** one `intent` is processed at a time per room (queue). Reject stale/illegal intents with a reason code the UI can translate (e.g. `NOT_YOUR_TURN`, `ILLEGAL_CARD`, `MUST_ANSWER_QUESTION`, `PENALTY_PENDING`). The UI must **optimistically animate** a card play, then roll back smoothly (card returns to hand with a shake) if `rejected` arrives.

### Room codes
4-character codes from the alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (no `I`, `O`, `0`, `1`). Case-insensitive. Rooms expire after 10 minutes idle in lobby and 2 hours after the game ends.

---

## 7. BACKEND DETAILS (`apps/server`)

### REST (Fastify)
- `POST /auth/device`: `{ deviceId }` → `{ accessToken, refreshToken, profile }`
- `POST /auth/refresh`
- `GET /me` / `PATCH /me` (name, avatar, selected cosmetics)
- `GET /me/stats`
- `POST /me/daily-reward`: claims the daily reward (server decides eligibility by UTC date, as the client clock is untrusted)
- `GET /health`

### Realtime
- Socket.IO namespace `/play`, authenticated with the JWT in the handshake.
- Per-socket token bucket: 10 intents/second max; excess drops with an `error`.
- Max 5,000 concurrent rooms per instance (configurable). Reject `createRoom` with a friendly error beyond that.

### Persistence (Prisma / Postgres)
```
User(id, deviceId, name, avatarId, xp, level, coins, streak, lastDailyAt, createdAt)
Stats(userId, gamesPlayed, gamesWon, byVariant JSON, fastestWinTurns, cardsPlayed, ...)
Cosmetic(id, type: cardBack|tableTheme|avatarFrame, unlockLevel, rarity)
UserCosmetic(userId, cosmeticId, equipped)
GameResult(id, roomCode, variant, rulesPresetId, startedAt, endedAt, players JSON)  // for stats, anti-abuse, replays later
```
- XP and rewards are **granted server-side only**, after a finished online game. Games vs bots grant reduced XP (capped per day) to avoid farming.
- Leaving a game early forfeits XP. Repeated early leaves apply a small "leaver" cooldown (v1.5).

### Security checklist
- Validate everything with zod; reject unknown fields.
- Never trust client clocks; timers are server-side.
- Server RNG via `crypto`; shuffle is Fisher–Yates.
- Per-player view projection is covered by a test that asserts **no other player's cards or draw-pile order ever appear in any message sent to a client**.
- Basic abuse controls: name profanity filter, emote rate limit, room join rate limit by IP.
- CORS locked down; helmet headers; secrets only via env vars; `.env.example` provided.

### Observability
- `pino` logs with `roomCode`, `playerId`, `seq`.
- Metrics endpoint (Prometheus format): active rooms, active sockets, intents/sec, avg game length.

### Backend tests
- Unit: host controller (turn timers with fake timers, bot takeover, reconnect).
- Integration: spin up the server, connect 4 socket clients, play a full seeded game, disconnect one mid-game, confirm bot takeover and reconnection.

---

## 8. NEARBY (BLUETOOTH) MODE: Android only in v1

- Use **Google Nearby Connections** with `Strategy.P2P_STAR` (one host/advertiser, many clients/discoverers). It negotiates Bluetooth/BLE/Wi-Fi under the hood; present it to users as "Nearby" (not "Bluetooth").
- **Host phone** creates the table, advertises the room name, and runs `packages/host` locally. **Joiners** discover nearby tables, tap one, and the host approves automatically (or shows an approve prompt if the table is private).
- Message framing: send the same protocol messages as JSON bytes; messages > 32 KB should never occur, but chunk them anyway.
- **Permissions:** request them at the moment of need with a friendly explanation screen first (see the design for the "Permission Primer" component). Handle Android 12+ (`BLUETOOTH_SCAN/ADVERTISE/CONNECT`, `NEARBY_WIFI_DEVICES`) and pre-12 (location) correctly.
- **Host leaving ends the table** in Nearby mode (clearly warned). Optional later: host migration.
- **Device compatibility:** on iOS, the "Nearby" tile is shown **disabled** with the text *"Nearby play currently works between Android phones. Playing with an iPhone? Use Online."* Same message appears if a player tries to join a Nearby table from iOS.
- Keep the `NearbyTransport` behind the `Transport` interface so a `WifiTransport` (local hotspot, cross-platform) can be added in v1.5 without touching the UI or game logic.

---

## 9. UI / UX DESIGN SYSTEM (HIGHEST PRIORITY)

> **Design north star:** *"A premium private card lounge in your pocket."* Deep, rich, calm backgrounds. Warm gold accents. Soft glows instead of harsh borders. Cards that feel physical. Every tap answers back with motion, sound, or haptics. **No default React Native styling is acceptable anywhere.**

### 9.1 Visual identity

**Mood words:** rich, tactile, confident, warm, playful-premium.
**Avoid:** flat Material defaults, neon gamer aesthetics, cluttered HUDs, cartoonish clip-art, pure black/white.

### 9.2 Color tokens (`src/theme/colors.ts`)

```ts
export const colors = {
  // Backgrounds
  bgDeep:        '#0A1020',  // app background (ink navy)
  bgSurface:     '#111B30',  // cards/panels
  bgRaised:      '#18253F',  // elevated panels, modals
  bgOverlay:     'rgba(5, 9, 18, 0.72)',

  // Table felt (gradient, see 9.7)
  feltCenter:    '#14574F',
  feltMid:       '#0E3F3A',
  feltEdge:      '#082623',

  // Brand / accents
  gold:          '#E8B84A',
  goldSoft:      '#F6DC95',
  goldDeep:      '#B98A2B',
  emerald:       '#2FD39A',  // success, "your turn" glow
  ruby:          '#FF5C70',  // danger, penalties
  amber:         '#FFB43A',  // warnings, timers low
  sky:           '#5AA9FF',  // info, links

  // Text
  textPrimary:   '#F5F1E6',
  textSecondary: '#A9B4CA',
  textMuted:     '#6D7893',
  textOnGold:    '#1A1405',

  // Card faces
  cardFace:      '#FBF8F0',  // warm ivory
  cardEdge:      '#E4DCCB',
  cardShadow:    'rgba(0,0,0,0.45)',

  // Suits: classic (2-color) default
  suitBlack:     '#1B2030',
  suitRed:       '#D8404E',
  // Suits: four-color mode (accessibility toggle, great for colorblind users)
  suit4: { S: '#1B2030', H: '#D8404E', D: '#2F6FDE', C: '#1E9E62' },

  // Gradients (use via expo-linear-gradient / Skia)
  goldGradient:  ['#F6DC95', '#E8B84A', '#B98A2B'],
  panelGradient: ['#1B2A47', '#111B30'],
};
```

All text/background pairs must meet **WCAG AA contrast** (4.5:1 body, 3:1 large text). Verify with a script or checklist and note results in `docs/a11y.md`.

### 9.3 Typography (`src/theme/typography.ts`)

| Role | Font | Notes |
|---|---|---|
| Display / titles / big numbers | **Fraunces** (SemiBold/Bold) | Elegant serif that gives the premium feel. Used for the logo, screen titles, and card rank numerals. |
| UI / body / buttons | **Plus Jakarta Sans** (Regular/Medium/SemiBold/Bold) | Clean, friendly, highly legible on small screens. |
| Numeric / timers | Plus Jakarta Sans with `tabularNums` | Prevent jitter on countdowns. |

Type scale (sp): `display 40 / title 28 / heading 20 / body 16 / label 14 / caption 12`. Respect system font scaling up to 130%; layouts must not break. Line height ≈ 1.3× for body.

### 9.4 Spacing, radius, elevation

- **Spacing scale (dp):** 4, 8, 12, 16, 20, 24, 32, 48. Use only these.
- **Radius:** `sm 10`, `md 16`, `lg 24`, `xl 32`, `card 12 (scaled with card width)`, `pill 999`.
- **Elevation:** do not use Android `elevation` for the premium look (it renders inconsistently). Use layered shadows via Skia/`shadow*` props plus subtle 1px inner top highlights (`rgba(255,255,255,0.06)`) on panels for a "glass edge".
- **Glass panels:** `bgSurface` at 85% opacity with a 1px `rgba(255,255,255,0.06)` border. Blur is optional and must be disabled on low-end devices (see 9.14).

### 9.5 Motion tokens (`src/theme/motion.ts`)

```ts
export const motion = {
  duration: { instant: 90, fast: 160, base: 240, slow: 400, hero: 700 },
  easing: {
    standard:   [0.22, 1, 0.36, 1],   // easeOutExpo-like, default
    emphasized: [0.16, 1, 0.3, 1],
    exit:       [0.4, 0, 1, 1],
  },
  spring: {
    card:   { damping: 18, stiffness: 220, mass: 0.9 },  // snappy but soft
    bounce: { damping: 12, stiffness: 260, mass: 0.8 },  // playful pops
    gentle: { damping: 24, stiffness: 140, mass: 1.0 },  // panels, sheets
  },
  stagger: { deal: 90, hand: 28, list: 40 },
};
```

Respect **Reduce Motion** (system setting plus an in-app toggle): replace flights and bounces with short fades, disable confetti and parallax.

### 9.6 Core components (build once, reuse everywhere)

Each in `src/ui/components/`, each with Storybook-style showcase screen at `app/dev/gallery.tsx` (dev builds only) so visuals can be reviewed in isolation.

1. **`<PlayingCard />`**: the heart of the app. See 9.8.
2. **`<CardBack />`**: themeable by equipped card-back cosmetic.
3. **`<Button />`**: variants `primary` (gold gradient, dark text, soft gold glow), `secondary` (glass panel, gold hairline border), `ghost`, `danger`. Press animation: scale to 0.97 + brightness lift + light haptic + soft tap sound. Loading state with an inline animated spinner (no OS spinner). Min height 52dp, full-width option.
4. **`<Panel />`**: glass panel as defined in 9.4.
5. **`<Avatar />`**: circular, gold ring when it's that player's turn (animated pulse), status dot (connected/bot/offline), optional frame cosmetic.
6. **`<PlayerSeat />`**: avatar + name + card-count badge + mini fanned card backs + turn timer ring + speech bubble for emotes.
7. **`<TurnTimerRing />`**: Skia arc around the avatar; emerald → amber → ruby as time runs out; tick haptic in the last 5 seconds on the user's own turn.
8. **`<SuitPicker />`**: bottom sheet with four large suit tiles (see 9.9).
9. **`<Toast />`/`<Banner />`**: slide-down banners ("Mary drew 3 cards", "You're back in!"), auto-dismiss, themed icons.
10. **`<Modal />` / `<BottomSheet />`**: spring-in from bottom, dimmed overlay, drag handle, swipe to dismiss.
11. **`<CodeInput />`**: 4-box room code entry, auto-advance, paste support, shake on invalid.
12. **`<Stepper />`, `<Toggle />`, `<SegmentedControl />`**: custom, gold-accented, haptic on change (used in rules screen).
13. **`<EmptyState />`**, **`<Skeleton />`** (shimmer), **`<ErrorState />`** (friendly copy + retry).
14. **`<PermissionPrimer />`**: illustrated, friendly explanation screen shown *before* the Android permission prompt.
15. **`<ConfettiBurst />`** (Skia): gold and suit-colored particles for wins and level-ups.

### 9.7 The Game Table (the most important screen)

**Orientation:** portrait by default (one-handed play). Provide a Settings option "Landscape table" as a v1.5 stretch. Lock orientation during a game.

**Background:** a deep emerald felt rendered with a Skia radial gradient (`feltCenter` → `feltMid` → `feltEdge`) plus a very subtle noise texture (3–4% opacity) and a soft vignette. Slow, barely-visible light shimmer (optional, off on low-end devices). Selected table theme cosmetics swap these colors/textures (e.g., "Midnight Navy", "Crimson Velvet", "Sahara Sand").

**Layout (portrait, example 4 players):**

```
┌──────────────────────────────────────────┐
│ ‹ Leave   Switch · Room KD4X   ⚙  🔊     │  ← slim top bar (translucent)
│                                          │
│            [Opponent: top]               │  ← avatar, name, N cards (fanned backs)
│  [Opp left]                  [Opp right] │
│                                          │
│          ┌───────┐   ┌───────┐           │
│          │ DRAW  │   │ DISCARD│          │  ← center: draw pile (stack depth), discard (top card + suit chip)
│          │ PILE  │   │  PILE  │          │
│          └───────┘   └───────┘           │
│     (direction arrow ring, pending       │
│      penalty chip: "+4 DRAW")            │
│                                          │
│  [Emote]            [One Card!]         │  ← action row
│ ╭──────────── YOUR HAND (fan) ─────────╮ │
│ │  🂡  🂢  🂣  🂤  🂥  🂦  🂧           │ │  ← arc fan, scrolls horizontally if > 7
│ ╰──────────────────────────────────────╯ │
│  [You · avatar · timer ring]             │
└──────────────────────────────────────────┘
```

Seat positions adapt to player count: 2 (top), 3 (left, right), 4 (top, left, right), 5–6 (distribute around the arc). The local player is **always at the bottom**.

**Center area details**
- **Draw pile:** a visible stack (3–4 offset card backs) whose thickness shrinks as the pile depletes. Tap to draw (when it's your turn and drawing is legal). Pulses softly when drawing is your only option.
- **Discard pile:** the top card shown large, with the last 3 cards slightly fanned and randomly rotated (±6°) beneath. An **Active Suit chip** (a small suit icon in a gold-ringed circle) sits beside it, **always visible**, and animates (flip + glow) when the suit changes.
- **Direction indicator:** a thin gold circular arrow arc around the center that slowly rotates clockwise or counter-clockwise; flips with a smooth rotation when a King reverses play.
- **Pending penalty chip:** a ruby pill ("**+4**") that scales in with a bounce and shakes lightly when it stacks.
- **Question chip (Switch):** when a Q/8 is pending, show a sky-blue pill "Answer with ♠" and gently glow the playable answers.

**Your hand**
- Cards in a **gentle arc fan** (rotation up to ±3° per card spread, vertical arc offset), overlapping about 55%. Card width ≈ 26% of screen width, aspect 5:7.
- If more than 7 cards: the fan becomes **horizontally scrollable with snap-less inertia**; the center card stays most prominent. Never shrink cards below 20% of screen width.
- **Playable cards** rise 10dp and carry a faint gold underglow. **Unplayable cards** dim to 55% opacity and slightly desaturate. This single cue removes most beginner confusion.
- **Touch behavior:**
  - **Tap** a card → lifts (translateY −24dp, scale 1.06, shadow grows) and shows a **"Play" confirm affordance** *only if "Tap to confirm" is on* in settings. Default: **single tap plays** a playable card; tapping an unplayable card shakes it and shows a reason toast ("Match ♥ or 7").
  - **Drag** a card upward past the hand line → it follows the finger with slight tilt (based on velocity); releasing over the discard zone **magnet-snaps** into the pile; releasing elsewhere springs back. The discard zone glows when a legal card hovers over it.
  - Both gestures must work. The user chooses in Settings → "Play style" (Tap / Drag / Both; default **Both**).
- **Cards drawn** animate from the draw pile into the hand with a small arc, and the hand re-fans with a smooth spring.
- **Sorting:** auto-sort by suit then rank with a button to toggle "Sort / Keep order". The sort change animates cards sliding into place.

**Opponent seats**
- Show avatar, name, card count badge, and a **mini fan of card backs** (max 5 shown, with "+N" for the rest).
- On their turn: gold pulse ring + timer ring + name brightens.
- When they play: card flies from their seat to the discard pile (arc path, ~280ms), flipping face-up mid-flight.
- When they draw: card backs fly from the draw pile to them.
- On "One Card!": their seat flashes gold with a speech bubble, and a **Catch!** button appears for everyone else during the catch window (big ruby pill, thumb-reachable at the bottom center).

**Your turn indication (critical for "feel")**
- Soft **emerald glow** along the bottom edge and around your avatar.
- A short **"Your turn"** banner slides in and fades, plus a light haptic tap and a gentle chime. Don't be annoying: no banner if you have taken the previous turn within 2 seconds.

### 9.8 `<PlayingCard />` specification

- **Face:** warm ivory (`cardFace`), 1px `cardEdge` border, subtle top-left light gradient (white 10% → transparent) to feel like glossy stock, soft drop shadow.
- **Layout:** rank (Fraunces Bold) + suit icon in **top-left and bottom-right (rotated 180°)**; **large, easily readable**, because players must read cards at a glance on small phones. Corner index ≈ 22% of card width. Center area shows a pip layout for number cards (2–10), and a stylized, **original** illustrated emblem for J/Q/K (monogram-style crowned crest in gold line art; **do not copy copyrighted deck art**). Ace shows a single large, elegant suit symbol.
- **Power-card hint (Switch):** optional subtle corner glyph (a tiny gold icon: ⏭ skip, ⇄ reverse, +2/+3, ✦ wild, ? question) that helps new players learn the special cards. Toggle in settings ("Show power-card hints", on by default for the first 10 games).
- **Back:** deep navy with a gold geometric pattern (Kente-inspired woven diamond motif works nicely and gives the app a distinctive identity; keep it abstract and respectful). 3 unlockable card back designs to ship in v1.
- **Suit icons:** custom SVG, optically balanced, slightly rounded. Classic two-color or four-color mode.
- **States:** `faceDown`, `faceUp`, `playable`, `dimmed`, `selected`, `flying` (during animation).
- **Performance:** render with memoized SVG components; the card must be a leaf component that does not re-render when unrelated state changes. Animated transforms only through shared values.
- **Flip animation:** rotateY 0→180° in 240ms with the face swap at the midpoint, with perspective set properly.

### 9.9 Suit Picker (Ace / 8 wild)

A bottom sheet (spring-in) with **four large, circular suit tiles** (~72dp) in a row, each with the suit symbol in its color on a glass tile; the suit the player holds most of gets a small "★ most cards" hint. Tapping a tile: tile scales up with a bounce, a subtle glow ring, haptic, then the sheet dismisses and the card flies. 8-second timeout selects the most-held suit automatically (to avoid stalling).

### 9.10 Screens (build in this order)

For every screen: loading skeleton, empty state, error state, and offline state must be designed, not left blank.

1. **Splash:** logo (Fraunces wordmark, gold gradient) fades in over a subtle dealing animation (4 cards fan out and settle) in under 1.2 seconds while assets preload. Never block longer than needed.
2. **Onboarding (first launch only, 3 swipeable pages max, skippable):** (1) "Play with friends anywhere", (2) "No internet? Play Nearby", (3) pick **name + avatar** (grid of 12 original illustrated avatars). Ends by dropping the user straight into a **guided first game vs a friendly bot** with contextual hint bubbles (the best tutorial is playing).
3. **Home:** large greeting ("Habari, Brian 👋" in Swahili, "Hey, Brian" in English), **daily reward card** (if available, shimmering gold), a hero **Play** panel with game selector (Crazy Eights / Switch large tiles with art), three mode buttons (**Quick Play vs Bots**, **Play Nearby**, **Play Online**), a "Rejoin game" banner if a game is in progress, XP bar with level, streak flame. Bottom tab bar: Home, Rules, Collection (cosmetics), Profile. Custom tab bar with a gold indicator pill that morphs between tabs.
4. **Play Online:** two big options, **Create Table** and **Join with Code** (CodeInput). Recent players/tables list later.
5. **Play Nearby:** permission primer → animated radar while scanning → list of nearby tables (name, host avatar, players x/y, signal-ish indicator) → join. "Host a table" button. On iOS: the disabled state with the Online suggestion.
6. **Create Table (rules):** preset cards at top (horizontal scroller with art), then an expandable **Custom rules** panel with `Toggle`/`Stepper`/`SegmentedControl` for every `RuleConfig` option and **plain-language descriptions** under each ("Jack: skips the next player"). A live **"Rules summary"** line updates as you change settings. Max players stepper, bots toggle, Private/Public.
7. **Lobby:** the room code displayed **huge** (Fraunces, letter-spaced) with a "Copy" and "Share" button (share sheet with a deep link `onecard://join/KD4X` and a friendly message). Player seats as glass tiles with avatars filling in with a pop animation as people join, ready checks, "Add bot" slots, host-only **Start** button (disabled until ≥2 players; gold glow when ready). Emotes work here too.
8. **Game Table:** Section 9.7.
9. **Result:** dramatic but fast (≤ 4 seconds before actions appear). Winner's avatar zooms to center with gold rays and confetti; others slide in ranked. Show: XP gained (animated count-up and level-up bar fill), stats ("Fastest win!"), and big buttons: **Rematch** (primary, 1 tap, same table), **Back to Lobby**, **Home**. If the user lost: warm, encouraging copy ("So close. Rematch?"), never insulting.
10. **Rules / How to Play:** illustrated cards for each game and each special card, with a small looping animation sample (e.g., a King flipping the direction arrow). Searchable. Doubles as a reference during a game via a "?" icon in the table top bar (bottom sheet).
11. **Collection:** grid of unlockable **Card Backs**, **Table Themes**, **Avatar Frames** with locked/unlocked states, rarity glow (common gray, rare sky, epic violet, legendary gold), "Unlocks at Level 12" labels, live preview before equipping.
12. **Profile & Stats:** avatar, level ring, win rate donut (Skia), games played by variant, current streak, best streak, achievements grid.
13. **Settings:** sound, music, haptics (each with slider/toggle), play style, four-color suits, reduce motion, language (English / Kiswahili), power-card hints, "Tap to confirm", data saver (disables animations of non-essential effects), notifications, about, privacy policy.

### 9.11 Audio design

All sounds short, soft, warm. Provide a `SoundManager` that preloads and plays by key, with per-category volume (UI / cards / music) and respects the device silent mode.

| Key | Moment | Character |
|---|---|---|
| `card_deal` | each card dealt | quick soft "flick" |
| `card_pick` | card lifted | tiny paper slide |
| `card_play` | card lands on pile | satisfying low-mid "snap/thud" with slight slap |
| `card_draw` | drawing | gentle swish |
| `shuffle` | game start | riffle (≈1s) |
| `your_turn` | your turn | warm two-note chime (soft) |
| `penalty` | penalty applied | low muted "womp" with a short tension tick (not harsh) |
| `wild` | suit change | magical shimmer |
| `skip` / `reverse` | J / K | short whoosh variants |
| `last_card` | One Card! call | bright ding |
| `catch` | catch success | punchy "gotcha" |
| `win` | victory | rising gold arpeggio and sparkle |
| `lose` | defeat | soft descending note (gentle) |
| `ui_tap`, `ui_toggle`, `ui_back` | UI | tiny, consistent family |
| `music_lobby` | menu/lobby | optional lo-fi/afro-lounge loop, quiet, default OFF-able |

Use royalty-free or original assets with licenses recorded in `assets/LICENSES.md`. Keep each effect < 60 KB (use AAC/OGG). Music default volume low. **Never** auto-play loud audio.

### 9.12 Haptics map (`expo-haptics`)

- Card pick: `selection`
- Card play: `impact light` (own play), none for opponents
- Your turn starts: `impact medium` (soft)
- Penalty received: `notification warning`
- Invalid move: `notification error` (short)
- Win: `notification success` + a quick light/medium/heavy sequence
- Button taps: `impact light`
- All haptics are gated by the Settings toggle.

### 9.13 Retention, delight, and engagement features

Build these into v1: they are part of why users "crave" coming back.

1. **Daily Reward:** a chest card on Home with a 7-day streak ladder; day 7 gives a cosmetic. Claim animation: chest opens, coins burst, number counts up.
2. **XP & Levels:** every game grants XP (win > loss > quit). Level-up has a full celebration and often unlocks a cosmetic. Always show "x XP to next level" on the result screen.
3. **Win streak & play streak:** flame icon, gentle reminder notification at the user's usual play time ("Your 6-day streak is waiting 🔥"), with notification opt-in handled gracefully and opt-out in one tap.
4. **Achievements (v1 set of ~16):** "First Win", "Comeback Kid" (win after holding 10+ cards), "Switch Master" (win using only power cards last), "Eight Wonder" (win with an 8 as final play, in Crazy Eights), "Catch Me" (catch 5 players not calling), etc. Unlock toast + a gallery on Profile.
5. **One-tap Rematch** and **"Play again with the same players"**: the single biggest retention lever for social games; make it the biggest, most obvious button.
6. **Emotes:** 8 quick reactions (👏 🔥 😂 😭 😎 🤝 ⏳ "Haraka!" (hurry)) shown as floating bubbles by the seat; tap-to-send from a radial menu. Rate-limited. Muting an opponent's emotes is a setting.
7. **Cosmetics via progression:** card backs, table themes, avatar frames unlock with level/streak/achievements. Show locked items on Collection to create *anticipation*.
8. **Friendly bots with personality:** names and short lines ("Hmm, tough one…"). Bots provide value when nobody is online.
9. **Share moments:** result screen "Share" generates a styled image card ("I won 5 games in a row on OneCard!") for WhatsApp/Instagram status, important in this market.
10. **Fast loops:** from app open to the table in ≤ 3 taps for "Play vs Bots", ≤ 4 for online rejoin.
11. **Respectful tone:** celebratory, warm, never shaming. No dark patterns, no fake urgency, no gambling imagery.

### 9.14 Performance and device targets

- Target devices: Android 8+ with 3 GB RAM; test on a low-end device or emulator profile.
- **60 fps** during dealing, play, and fan re-layout; profile with the Reanimated/Perf Monitor. No dropped frames on a mid-range device.
- App size goal: **< 45 MB** installed AAB. Compress audio; subset fonts (only used weights); lazy-load Collection/Profile assets.
- Cold start to interactive Home: **< 2.5 s** on a mid-range device.
- **Graphics tiers:** detect low-end devices (RAM / `expo-device`) → "Lite visuals" automatically: no blur, no shimmer, fewer particles, simpler felt (flat gradient). User can override in Settings.
- **Data usage online:** only intents/events and small view snapshots; target < 1 MB per hour of play. Never send images over sockets.
- Memoize aggressively (`React.memo`, stable keys by `card.id`), avoid anonymous inline functions in hand rendering, use `FlashList` only where lists are long (Collection), not for the hand.

### 9.15 Accessibility

- Four-color suits and card-size options (Normal / Large).
- Never convey information by color alone (playable = lift **and** glow; penalties = icon **and** text).
- TalkBack labels on every control and card ("Seven of hearts, playable").
- Touch targets ≥ 48dp.
- Reduce Motion, haptics off, sound off all respected.

### 9.16 Copy and tone

Warm, short, confident, a little playful. Examples:
- Last card call: "One Card!" (the signature moment: bright ding, gold flash, big bold type)
- Turn: "Your move."
- Penalty: "Ouch, draw 3."
- Cannot play: "Match ♥ or play a 7."
- Win: "That's a win. Beautiful play."
- Lose: "Good game, {name}. Rematch?"
- Disconnect: "Mary dropped out. A bot is covering her seat."
All strings via i18n keys (`en`, `sw`). Swahili strings should be written naturally (not literal translation); flag them in `docs/i18n-review.md` for native review.

---

## 10. MOBILE APP STRUCTURE

```
apps/mobile/
├─ app/                          # expo-router routes
│  ├─ (onboarding)/
│  ├─ (tabs)/ home | rules | collection | profile
│  ├─ play/ online | nearby | create | lobby/[code] | table/[code] | result/[code]
│  └─ dev/gallery.tsx            # component showcase (dev only)
├─ src/
│  ├─ theme/        colors.ts typography.ts spacing.ts motion.ts index.ts
│  ├─ ui/           components/ (Button, Panel, PlayingCard, ... see 9.6)
│  ├─ features/
│  │   ├─ table/    TableScreen, Hand, DiscardPile, DrawPile, OpponentSeat, SuitPicker, hooks/
│  │   ├─ lobby/
│  │   ├─ rules/
│  │   └─ profile/
│  ├─ game/         gameStore.ts (zustand), selectors, eventQueue.ts (animation sequencing)
│  ├─ transport/    Transport.ts, OnlineTransport.ts, NearbyTransport.ts, LocalTransport.ts
│  ├─ audio/        SoundManager.ts
│  ├─ haptics/      haptics.ts
│  ├─ i18n/         en.json sw.json index.ts
│  ├─ services/     api.ts (REST), auth.ts, storage.ts (MMKV)
│  └─ utils/
└─ assets/ fonts/ sounds/ images/
```

### 10.1 Animation sequencing (important)
Incoming `GameEvent`s must **not** be applied to the UI instantly. Push them into an **`eventQueue`** that plays them **one at a time** (deal, played, penalty, suit change...) with each animation `await`-able, then commits the next `PlayerView`. This is what makes multiplayer feel smooth and readable instead of chaotic. A user's own optimistic play bypasses the queue head, then reconciles. If the app returns from background with many queued events, **fast-forward** them (skip animations) and show the final state.

---

## 11. ERROR HANDLING AND EDGE CASES (UI + HOST)

- Network drop online: show a non-blocking top banner "Reconnecting…" with a spinner; the table remains visible but dimmed; auto-retry with exponential backoff (1s, 2s, 4s, cap 10s).
- App backgrounded during a game: the host treats the player as disconnected after 20 seconds; on return, a snapshot resync with fast-forward.
- Host leaves a Nearby table: friendly modal ("The host left. Table closed.") and return to Home.
- Room full / not found / game already started: specific, kind messages with a clear next action.
- Server restart mid-game (v1): games are lost. Show "Table was closed unexpectedly" and offer a rematch lobby. Document as a known limitation; Redis persistence is a v1.5 item.
- Permission denied (Nearby): explain why it's needed and give a "Open Settings" button.
- Clock skew: always compute timers from `serverNow` offsets returned by `pong`.

---

## 12. TESTING STRATEGY

| Layer | Tooling | Must cover |
|---|---|---|
| Engine | Vitest, fast-check | All rules, edge cases, invariants, 10k simulated games per variant |
| Protocol | Vitest | Every message schema accepts valid and rejects invalid payloads |
| Host | Vitest + fake timers | Turn timers, bot takeover, reconnect, intent queue, view projection secrecy |
| Server | Vitest + socket.io-client | Full 4-player game integration; rate limiting; auth |
| Mobile UI | Jest + RNTL | Card playability states, SuitPicker, CodeInput, rule summary |
| E2E | Maestro | Onboarding → first bot game → finish; create room → join with code (two emulators if possible) |
| Visual QA | Manual checklist `docs/visual-qa.md` | Every screen on small (360×640), normal (390×844), large (430×932) devices; light check of low-end mode |

---

## 13. CODE QUALITY RULES

- TypeScript `strict`, no `any` without a comment justifying it.
- ESLint + Prettier, enforced in CI (GitHub Actions: install, lint, typecheck, test).
- No business logic inside components; components render state and dispatch intents.
- No magic numbers in UI: use theme tokens.
- Each package has a README explaining its purpose and public API.
- Secrets never committed. `.env.example` files in each app.

---

## 14. BUILD PHASES AND ACCEPTANCE CRITERIA

### Phase 0: Foundation
- Monorepo, tooling, CI, Expo dev build running on an Android device/emulator.
- Theme package (colors, type, spacing, motion) and fonts loaded.
- **Accept:** blank themed screen with Fraunces + Jakarta Sans renders; CI green.

### Phase 1: Engine
- Implement Section 5 fully with tests; `crazy8.classic` and all Switch presets; bots (easy/normal/hard).
- **Accept:** all tests pass; property test of 10,000 games per variant passes; coverage ≥ 95%.

### Phase 2: Design system and component gallery
- Build every component in 9.6 (cards, buttons, panels, avatar, timer ring, sheets, etc.) and `dev/gallery`.
- **Accept:** gallery looks premium on device; `PlayingCard` shows all 52 faces plus backs correctly in classic and four-color modes; screenshots saved to `docs/screens/`. **Owner reviews visuals before Phase 3.**

### Phase 3: Table + single-device vs Bots (LocalTransport)
- Game table (9.7), hand fan, tap and drag-to-play, event queue, suit picker, penalty/question UI, "One Card!"/Catch, results screen, audio and haptics.
- **Accept:** a full game vs 1–5 bots plays flawlessly at 60 fps on a mid-range Android; all Switch power cards show correct animations; no raw/unstyled UI anywhere.

### Phase 4: Screens and flows
- Splash, onboarding (with guided first game), Home, Create Table (rules/presets), Lobby, Rules, Settings, Profile, Collection (with local-only unlocks first).
- **Accept:** user can go from install to finished game vs bots in the guided flow; all strings in i18n (en + sw).

### Phase 5: Backend + Online play
- `packages/host`, server, auth, rooms with codes, reconnect, bot takeover, REST endpoints, Prisma schema, deploy config.
- Mobile `OnlineTransport`; profile/XP sync; daily reward.
- **Accept:** 4 real devices (or emulators) play a full online game; kill-and-rejoin works; server integration test passes; secrecy test passes.

### Phase 6: Nearby (Android)
- Nearby module, permission primer, discovery UI, host-on-phone using `packages/host`.
- **Accept:** 3 physical Android phones play a full game over Nearby in airplane mode (Bluetooth/Wi-Fi on, no internet); iOS shows the correct disabled state and Online suggestion.

### Phase 7: Retention, polish, and release
- Achievements, streaks, emotes, share cards, notifications, Lite-graphics mode, accessibility pass, performance pass, app size pass, crash reporting (Sentry), analytics (privacy-respecting, opt-out: PostHog or similar).
- Play Store assets: icon (adaptive), feature graphic, screenshots, store listing text (en + sw), privacy policy.
- **Accept:** meets all targets in 9.14 and 9.15; internal test track build uploaded.

---

## 15. OPEN QUESTIONS (OWNER TO CONFIRM; USE DEFAULTS UNTIL ANSWERED)

1. **Switch house rules:** the defaults in 5.5 are a common variant but differ between groups. Which specific rules does the owner's group use? (Does Ace of spades draw 5? Do Q and 8 both act as questions? Can you finish on a power card? Is King reverse or skip?) → *Default: as in the `switch.classic` table. All are toggles.*
2. **Logo.** The name is final (OneCard); the logo is not. *Default: Fraunces wordmark with a gold gradient and a single fanned card replacing the "O".* Check name availability on the Play Store and app stores and for trademarks before launch.
3. **Monetization later:** ads, cosmetics, or premium? *Default: none in v1; architecture ready for cosmetics.*
4. **Analytics provider.** *Default: PostHog (opt-out) + Sentry for crashes.*
5. **Hosting provider.** *Default: Fly.io or Railway with managed Postgres.*
6. **Languages beyond English and Swahili.** *Default: none in v1.*
7. **Landscape table layout.** *Default: portrait only in v1.*

---

## 16. FUTURE-PROOFING (DESIGN FOR IT, DON'T BUILD IT)

- **Game plug-in contract:** each game implements `GameModule { id, createGame, getLegalActions, applyAction, toPlayerView, botChooseAction, defaultRules, rulesSchema }`. The host, protocol, lobby, and table shell consume `GameModule` generically, so Rummy and Go Fish become new folders in `packages/engine/games/`, plus their rule-specific UI in `features/table/games/`. Build Crazy Eights and Switch **through this same contract** now. Never import a specific game from the host or the transport.
- **WifiTransport** (hotspot/LAN) for cross-platform offline play.
- **Host migration** for Nearby.
- **Matchmaking, ranked ladder, friends list, private clubs, tournaments.**
- **Spectator mode** (view projection that shows no hands).
- **Replays** from stored `GameResult` event logs.

---

## 17. FINAL QUALITY BAR (CHECK BEFORE ANY RELEASE)

- [ ] A stranger can open the app and be in a game within 10 seconds.
- [ ] Cards feel physical: snappy, weighty, never janky.
- [ ] Every screen looks designed, with zero default RN components visible.
- [ ] A new player understands what's playable without reading rules (glow + dim cue).
- [ ] Nobody can see or infer another player's hand from network traffic.
- [ ] A dropped player can return and continue.
- [ ] Works fully offline vs bots and over Nearby on Android.
- [ ] Rematch is one tap.
- [ ] The app is lovely to look at, and players say "one more game."
