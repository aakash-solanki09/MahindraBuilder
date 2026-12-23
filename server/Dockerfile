# ---- Stage 1: Build ----
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --ignore-scripts

COPY tsconfig.json ./
COPY index.ts ./
COPY controllers ./controllers
COPY middleware ./middleware
COPY models ./models
COPY routes ./routes
COPY scripts ./scripts
COPY utils ./utils

RUN npm run build

# ---- Stage 2: Production (non-root node user) ----
FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5011

COPY --from=builder /app/package.json /app/package-lock.json* ./
COPY --from=builder /app/dist ./dist

# Install only production deps, create uploads dir, grant ownership to non-root node user
RUN npm ci --omit=dev --ignore-scripts \
  && npm cache clean --force \
  && mkdir -p /app/public/uploads \
  && chown -R node:node /app

USER node

EXPOSE 5011

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5011/ >/dev/null || exit 1

CMD ["sh", "-c", "node dist/scripts/seed.js && node dist/index.js"]
