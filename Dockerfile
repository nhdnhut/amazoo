FROM node:20-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:20-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# NoosGuard browser SDK origin + publishable key are inlined at build time.
ARG NEXT_PUBLIC_NOOSGUARD_URL=""
ARG NEXT_PUBLIC_NOOSGUARD_PK=""
ENV NEXT_PUBLIC_NOOSGUARD_URL=$NEXT_PUBLIC_NOOSGUARD_URL
ENV NEXT_PUBLIC_NOOSGUARD_PK=$NEXT_PUBLIC_NOOSGUARD_PK
RUN npm run build

FROM node:20-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/drizzle ./drizzle
COPY --from=builder /app/src ./src
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/next.config.ts ./next.config.ts

EXPOSE 3000
CMD ["sh", "-c", "npx tsx src/db/migrate.ts && npx tsx src/db/judges.ts && npm run start -- -p 3000"]
