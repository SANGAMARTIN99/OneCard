# OneCard

Multiplayer card games app (Crazy Eights + Switch). See `docs/ONECARD_PROJECT_SPEC.md`.

Monorepo layout:

- `packages/engine` — pure TypeScript game engine (cards, rules, state machine, bots)
- `packages/protocol` — zod schemas + types for all messages (Phase 5)
- `packages/host` — room/session controller (Phase 5)
- `apps/mobile` — Expo React Native app
- `apps/server` — Fastify + Socket.IO backend

## Commands

```bash
pnpm install          # install all workspace deps
pnpm typecheck        # strict TS, all packages
pnpm lint             # ESLint, all packages
pnpm test             # run all tests
pnpm test:property    # full 10k-games-per-variant property suite
pnpm coverage         # engine coverage (>= 95% lines/branches enforced)
```
