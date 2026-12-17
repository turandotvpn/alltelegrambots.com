# ── builder ──────────────────────────────────────────────
FROM node:22-alpine AS builder
WORKDIR /app

# Сначала манифесты → слой зависимостей кэшируется (docker-optimize.md, правило 2)
COPY package.json package-lock.json* ./
RUN npm ci

COPY . .

# Astro build для продакшена
RUN npm run build

# ── runner ───────────────────────────────────────────────
FROM node:22-alpine
WORKDIR /app

# non-root (docker-optimize.md)
RUN addgroup -S app && adduser -S app -G app
USER app

# Только prod-зависимости + собранный dist
COPY --from=builder --chown=app:app /app/node_modules ./node_modules
COPY --from=builder --chown=app:app /app/dist ./dist
COPY --from=builder --chown=app:app /app/drizzle ./drizzle
COPY --from=builder --chown=app:app /app/src ./src
COPY --from=builder --chown=app:app /app/package.json ./package.json

ENV NODE_ENV=production
EXPOSE 4321

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:4321/api/stats').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/server/entry.mjs"]
