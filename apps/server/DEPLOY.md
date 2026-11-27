# Deploying the OneCard server

Target platforms: Fly.io, Railway, or Render (spec §3). The app is a single
Node 22 container; Postgres is optional in dev and recommended in production.

## Local development

```bash
cd apps/server
cp .env.example .env             # set JWT_SECRET (openssl rand -hex 32)
pnpm dev                         # tsx watch, http://localhost:4000
curl localhost:4000/health       # {"ok":true}
```

Without `DATABASE_URL`, the server uses the in-memory user store — perfect
for local play and tests, but progression resets on restart.

## Docker Compose (server + Postgres)

```bash
cd apps/server
JWT_SECRET=$(openssl rand -hex 32) docker compose up --build
```

## Production (Fly.io example)

```bash
fly launch --no-deploy                    # pick a name, region close to players
fly secrets set JWT_SECRET=$(openssl rand -hex 32)
fly deploy                                # Dockerfile is auto-detected
```

Attach a managed Postgres (`fly postgres create`) and set
`DATABASE_URL=postgresql://…` — then run migrations:

```bash
DATABASE_URL=… pnpm --filter @onecard/server db:deploy   # prisma migrate deploy
```

## Prisma / Postgres

- `prisma/schema.prisma` holds the durable models: `User`, `Stats`,
  `Cosmetic`, `UserCosmetic`, `GameResult` (spec §7).
- Room state intentionally stays in memory behind `RoomManager`
  (Redis-backed store is a v1.5 item for horizontal scaling).
- `recordGameResult` is the single integration point for stats + XP: the
  Prisma-backed `UserStore` implements the same `UserStore` interface the
  in-memory store implements (`src/users.ts`).
- Known v1 limitation (spec §11): a server restart loses in-flight games.
  Clients show "Table was closed unexpectedly" and can rematch.

## Observability

- `pino` structured logs (`roomCode`, `playerId`, `seq` on room events).
- `GET /metrics` — Prometheus text: `onecard_active_rooms`,
  `onecard_active_sockets`, `onecard_intents_total`,
  `onecard_games_finished_total`, `onecard_avg_game_length_ms`.
- `GET /health` for liveness probes.

## Security checklist (spec §7)

- Every inbound message is zod-validated; unknown fields rejected.
- Turn timers and daily rewards use the server clock only.
- Fisher–Yates shuffles with `node:crypto` randomness (`cryptoHostDeps`).
- Per-player view projection is covered by `tests/integration.test.ts`
  (secrecy section): no other player's cards ever leave the server.
- Rate limits: 100 req/min HTTP (30/min on auth), 10 intents/s per socket.
- Secrets only via env; `.env.example` documents every variable.
