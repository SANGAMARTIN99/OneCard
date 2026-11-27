# OneCard server — Node 22 + tsx (TypeScript source, per DECISIONS.md #23)
FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
# The server depends on workspace packages; ship the whole monorepo source.
COPY packages/engine packages/engine
COPY packages/protocol packages/protocol
COPY packages/host packages/host
COPY apps/server apps/server
COPY pnpm-workspace.yaml package.json ./
RUN pnpm install --frozen-lockfile --filter @onecard/server --filter @onecard/engine --filter @onecard/protocol --filter @onecard/host

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=deps /app ./
WORKDIR /app/apps/server
EXPOSE 4000
CMD ["pnpm", "start"]
