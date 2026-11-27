# syntax=docker/dockerfile:1
FROM oven/bun:1 AS bun

FROM node:24-bookworm-slim AS frontend-build
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /build/frontend
COPY frontend/package.json frontend/bun.lock frontend/bunfig.toml ./
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile
COPY frontend/ ./
RUN npm run build

FROM node:24-bookworm-slim AS backend-build
WORKDIR /build/backend
COPY backend/package.json backend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY backend/ ./
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim AS runtime
RUN apt-get update \
    && apt-get install -y --no-install-recommends nginx-light curl ca-certificates tini \
    && rm -rf /var/lib/apt/lists/* /etc/nginx/sites-enabled/default
WORKDIR /app
ENV NODE_ENV=production
COPY --from=frontend-build /build/frontend/.output ./frontend/.output
COPY --from=backend-build /build/backend/dist ./backend/dist
COPY --from=backend-build /build/backend/node_modules ./backend/node_modules
COPY backend/package.json backend/.env ./backend/
COPY backend/database ./backend/database
COPY backend/scripts ./backend/scripts
COPY docker/nginx.conf /etc/nginx/conf.d/sasco.conf
COPY docker/start.sh /usr/local/bin/start-sasco
RUN sed -i 's/\r$//' /usr/local/bin/start-sasco && chmod +x /usr/local/bin/start-sasco
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
    CMD curl -fsS http://127.0.0.1/api/health >/dev/null && curl -fsS http://127.0.0.1/ >/dev/null || exit 1
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/start-sasco"]
