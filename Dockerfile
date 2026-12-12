# IntHub — single runtime image for the modular monolith (api + worker roles).
# The API process also serves the built web app (see apps/api/src/server.ts).
#   ROLE=api     (default CMD)  validates env -> runs migrations -> serves HTTP
#   ROLE=worker  (compose cmd)  validates env -> runs the background worker
# Build:  docker build -t inthub:latest .
# Run:    see docker-compose.yml (preferred) — ports/data via env + volumes.

FROM node:22-alpine AS build
RUN corepack enable && corepack prepare pnpm@10.20.0 --activate
WORKDIR /repo
# Manifests first for layer caching.
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared-types/package.json packages/shared-types/package.json
COPY packages/matching-engine/package.json packages/matching-engine/package.json
COPY packages/job-normalization/package.json packages/job-normalization/package.json
COPY packages/validation/package.json packages/validation/package.json
RUN pnpm install --frozen-lockfile
# Source (node_modules/.git/dist/data excluded via .dockerignore).
COPY . .
RUN pnpm --filter @inthub/web build

FROM postgres:16-alpine AS pgtools

FROM node:22-alpine AS runtime
# PostgreSQL 16 client tools (pg_dump/pg_restore/psql/createdb/dropdb) copied
# from the server image so dump format always matches the server major
# version — newer/older pg_restore clients reject mismatched archives.
# (Verified in P3: a PG17-client dump was unreadable by PG15 pg_restore.)
COPY --from=pgtools /usr/local/bin/pg_dump /usr/local/bin/pg_restore \
     /usr/local/bin/psql /usr/local/bin/createdb /usr/local/bin/dropdb \
     /usr/local/bin/pg_isready /usr/local/bin/
COPY --from=pgtools /usr/local/lib/libpq.so.5 /usr/local/lib/libpq.so.5.16 /usr/local/lib/
RUN apk add --no-cache zstd-libs lz4-libs krb5-libs libldap libedit \
  && addgroup -S inthub && adduser -S inthub -G inthub
WORKDIR /app
COPY --from=build /repo/ ./
RUN mkdir -p /data/uploads /backups && chown -R inthub:inthub /app /data /backups
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    STORAGE_DIR=/data/uploads \
    BACKUP_DIR=/backups
# NOTE: no INTHUB_PORT here — Render injects PORT and env.ts falls back to it
# in production. Compose sets INTHUB_PORT explicitly for local deploys.
USER inthub
WORKDIR /app/apps/api
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=10s --start-period=40s --retries=5 \
  CMD node scripts/healthcheck.mjs
ENTRYPOINT ["sh", "/app/docker/entrypoint.sh"]
CMD ["node", "--import", "tsx", "src/server.ts"]
