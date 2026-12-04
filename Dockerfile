# Production image, built by GitHub Actions and run on the server (see deploy/README.md).
FROM node:22-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY . .
# Lets the image also be built on the 1 GB server (with swap) when needed.
ENV NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=1536
RUN npm run build && npm prune --omit=dev && rm -rf .next/cache

FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production PORT=3000 NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/next.config.ts /app/tsconfig.json ./
# Sources are needed by the operator scripts (create-store, create-platform-admin) and the card listener.
COPY --from=build /app/src ./src
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/deploy/compose.yaml ./deploy/compose.yaml
EXPOSE 3000
# Applies pending migrations, then serves the app.
CMD ["npm", "start"]
