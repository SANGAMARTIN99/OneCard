# DECISIONS.md

Ambiguities resolved with the spec's "pick the default, note it, continue" rule (§0.7).
Each entry cites the spec section and can be revisited with the owner.

## Engine (Phase 1)

1. **`applyAction` optional `rng` parameter (§5.2).** The spec signature is
   `applyAction(state, playerId, action)`. Reshuffles need an RNG, so
   `applyAction(state, playerId, action, rng = Math.random)` accepts an optional
   fourth argument; hosts and tests inject deterministic/crypto RNGs.
2. **`botChooseAction` optional `rng` (§5.2).** Same reasoning: bots need
   randomness (forget/catch rates, tie-breaks). Default `Math.random`.
3. **GameState extensions.** `turn.draws` (draw/pass legality), `consecutivePasses`
   (all-pass deadlock, §5.4 r7), `reshuffles` (termination guard, below). All are
   engine-internal bookkeeping the spec's type list did not spell out.
4. **Event extensions.** Spec §5.2 lists `dealt, played, drawn, penaltyApplied,
   suitChanged, directionReversed, skipped, reshuffled, lastCalled, caught, finished`.
   Added `questionAsked`, `questionFailed`, `passed`, `turnPassed` — the UI needs
   them to animate questions and turn changes. `drawn` events carry only a count,
   never the drawn card, so events stay safe to broadcast (hidden information).
5. **Win = hand reaches zero; the catch is the enforcement of the last-card call.**
   Playing the final card while uncalled still wins if nobody catches within the
   host's 3-second window (§5.5). The engine validates catches structurally
   (target at one card, uncalled); the host applies the time window.
6. **Answering a question is mandatory when possible.** During a pending question
   the engine only offers answer plays; the fail-draw is offered only when no
   answer exists (§5.5 "If they cannot, they draw 1").
7. **Draw legality.** Outside a pending penalty, `draw` is legal only when the
   player has no finishable play (including the "last card is a power card" case,
   §5.5 "they must draw instead"). During a pending penalty the victim may always
   draw the full total voluntarily (§5.5 "cannot or chooses not to stack").
8. **`drawUntilPlayable` after drawing.** The player may play any finishable card
   (not just the drawn one) or pass. One `draw` action performs the whole
   draw-until-playable sequence and emits one `drawn` event with the total count.
9. **Pass legality.** After drawing this turn (except in `drawOneThenPass`, where
   drawing auto-passes), or when stuck with nothing left to draw.
10. **Start card never fires effects** when `startCardMustBePlain` is false (it
    only seeds the discard pile and active suit).
11. **Variant gating.** Crazy Eights ignores all Switch power cards (only
    `wildRank` matters); Switch ignores `wildRank` (its wild is the Ace). One
    `RuleConfig` shape serves both without hardcoding behavior.
12. **A card can't be both penalty and question.** If a rank is configured as
    both (non-default), the penalty effect wins and no question is asked.
13. **`sameRank` stacking** has no counter for `ace`/`mixed` pending kinds (only
    a matching 2 or 3 rank counters; the Ace of Spades penalty is uncounterable
    under `sameRank`).
14. **`playUntilOneLeft`:** finished players leave the turn rotation; a finishing
    player's last card still fires its effects (a "parting shot" 2 still stacks),
    but a question card as a finisher does not hold the turn (they are out).
15. **All-pass deadlock tiebreak (§5.4 r7):** fewest cards, then lowest total
    card points, then seat order. Point values (Crazy Eights scoring):
    8 = 50, A = 1, J/Q/K/10 = 10, others face value — used for tiebreaks and stats.
16. **Termination guard: `MAX_RESHUFFLES = 25`.** A pathological table can cycle
    wild cards through the discard pile forever (found by the 10k-game property
    run); beyond 25 reshuffles the draw pile simply stays empty and the all-pass
    rule ends the game. Legitimate games reshuffle a handful of times at most.
17. **First seat is random via the createGame RNG** (overridable with
    `firstSeat`) — fairer than always seat 0 and deterministic under a seed.
18. **`crazy8.classic` does not require the last-card call** (traditional Crazy
    Eights has none; the "One Card!" call is the Switch feature, §5.5).
    `callLastRequired: false` in that preset.
19. **`switch.classic` draw mode is `drawOneThenPlayOrPass`** (the spec does not
    pick one; this keeps games fast and friendly).
20. **Bot forget rates:** easy 0%, normal 4%, hard 8% (spec only pins easy = 0
    and hard ≈ 8%). Catch probabilities: easy 10%, normal 60%, hard 95%.
21. **`RuleConfig.switch.ace.aceOfSpadesDraws` is typed `number`** (spec wrote
    `number | 0`, redundant in TypeScript; 0 still means "off").
22. **`dealt` events** come from the exported `getDealEvents(state)` helper
    (createGame returns only the state, per the spec signature).

## Packages / tooling

23. **Engine ships as TypeScript source** (`main: ./src/index.ts`), the
    Expo-recommended monorepo approach: Metro, vitest, and tsc all consume it
    directly; the future server will run it via tsx. No build step needed.
24. **Vitest (not Jest) for engine + server tests** (spec §3 lists Vitest for the
    server; Jest remains for mobile UI tests later).
25. **Property runs default to 400 locally**; the spec-mandated 10,000 runs per
    variant run via `pnpm test:property` and in CI (~13s).

## Phase 0 (mobile scaffold)

26. **Device verification pending.** The Expo app (theme, fonts, blank themed
    screen) typechecks under strict TS, but the "renders on an Android
    emulator" acceptance step needs a dev build on a real machine — no
    emulator is available in this environment. `pnpm --filter @onecard/mobile
    start` will boot it once Android tooling is present.

## Protocol (Phase 5)

27. **Custom preset ids must start with the variant name.** The spec's
    `createRoom` message carries only `rules` (no variant field), so the
    server derives the variant from `presetId` (`crazy8*` → crazy8, else
    switch).
28. **`welcome` is room-scoped.** A tokenless `hello` (fresh connection)
    sets the profile only; the `welcome` with `playerId`/`seatToken` arrives
    with `createRoom`/`joinRoom`/resume. A playerId without a room has no
    meaning.
29. **`STALE_SEQ` silently drops duplicate intents** (idempotent retries);
    the client must persist `clientSeq` per seat across reconnects — a
    reconnecting client that resets its counter stalls its own turns (found
    by the integration test and fixed there).
30. **`RoomView` is broadcast-safe** (no private fields); personalization
    uses each client's own `playerId` from its `welcome`.
31. **Deal events are projected per player**: the host strips other
    players' `cardIds` (empty array); the count comes from the accompanying
    view. Keeps §5.2 events broadcast-safe.

## Host (Phase 5)

32. **Disconnect takeover is time-based regardless of turn** (20s default,
    configurable). "On their turn" (§4.3) treated as the worst case, not a
    precondition.
33. **Turn-timer miss #1 auto-plays via bot logic** (game keeps flowing);
    miss #2 takes the seat over. Bots catching humans reuses the engine's
    `botChooseAction` catch behavior after every action.
34. **One-tap rematch (§9.13.5): `startGame` from `finished` ignores the
    ready gate**; the initial lobby start still requires all humans ready.
35. **`Room.reschedule()` is public** — recomputes timers/bot scheduling
    from the current state (test rigs, future crash-restore).

## Server (Phase 5)

36. **In-memory `UserStore` by default**; Prisma schema shipped
    (`prisma/schema.prisma`) with the same interface for production
    (DEPLOY.md). Room state stays in memory per spec §3.
37. **`/metrics` is unauthenticated** (counters only, no user data) and
    guarded by `/^\/me(\/|$)/` regex so it is NOT caught by the `/me` auth
    guard.
38. **XP**: win = 50 + 10×(players−1), loss = 15, bot games halved and
    capped at 200/day; leavers (seat.left) forfeit (0 XP).

## Mobile (Phases 2–4)

39. **The view carries legality.** `PlayerView.you.playableCardIds` +
    `wildCardIds` were added to the engine/protocol: the authoritative host
    computes playability (glow/dim cue §9.7, optimistic play) instead of
    clients reconstructing engine state.
40. **`LocalTransport` runs the real `Room` in-process** (vs bots), exactly
    like the server and a Nearby host phone — one code path, zero rule
    drift. Bots use the human-like 700–1600ms delay; tests inject 5ms.
41. **Vitest (not Jest) for mobile logic tests** — the store, event queue,
    and transports are RN-free by design. RNTL component tests remain a
    device-verification-phase item.
42. **react-native-mmkv v4 (Nitro) is imported via `require` with an
    in-memory fallback** — its types resolve type-only under
    `verbatimModuleSyntax`, but Metro links it at runtime; the fallback also
    covers tests and web.
43. **expo-audio (not expo-av)** — expo-av is retired in SDK 58. The
    SoundManager ships with graceful no-asset behavior: licensed audio
    files (< 60 KB each) are pending, recorded in assets/LICENSES.md when
    added.
44. **Reanimated card flights are deferred** to the device-verification
    pass (§0.9: UI must be *seen*). The table uses styled transforms;
    the `EventQueue` (§10.1) provides the sequencing those animations will
    plug into. 60fps worklet work happens with a device present.
45. **Swahili strings (sw.json) are natural, not literal** (§9.16) and
    flagged in docs/i18n-review.md for native review.
46. **Nearby (Phase 6) is scaffolded, not native**: the `NearbyTransport`
    shell + permission primer + iOS disabled state are in; the Kotlin
    Nearby Connections module (P2P_STAR) needs an Android build
    environment (DECISIONS #26 applies).
47. **Phase 7 retention features are data-layer ready** (XP/levels/streaks
    on the server, daily-reward ladder, cosmetics catalog shapes) but the
    celebration animations/notifications await device verification.
48. **Artisan card deck integrated via pure-TS SVG generators (`src/ui/cards/`).**
    Copied the SVG builders from `files/onecard-cards/src/cards/` instead of
    bundling 2.2 MB of WebP bitmaps to preserve the < 45 MB app-size target
    (§9.14) while rendering sharp vector artwork at any DPI via `SvgXml` with a
    per-card memoized XML cache. Both `'artisan'` (default) and `'lounge'`
    deck styles remain selectable in Collection and Settings.
49. **Settings screen routed as a hidden tab (`href: null`)** in `(tabs)/_layout.tsx`
    so the bottom tab bar keeps the spec's 4 tabs (Home, Rules, Collection,
    Profile) while Home and Profile link directly to Settings via a header gear
    button.
50. **UI-thread animations built with Reanimated v4 + RNGH v3 (`useMotionConfig`).**
    Card hand springs, drag-up-to-play (`Gesture.Pan().runOnJS(true)`), draw
    pile pulses, direction ring rotation, button spinners, avatar turn halos,
    confetti bursts, and radar rings all run on UI-thread shared values and
    automatically degrade to static/short fades when OS Reduce Motion, in-app
    `reduceMotion`, or `dataSaver` is enabled (§9.5, §9.14).
