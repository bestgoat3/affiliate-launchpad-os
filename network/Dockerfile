# Production image for the Noblevant network app. Build context: the repo root (see /railway.json).
FROM node:22-alpine AS deps
WORKDIR /srv/noblevant
COPY network/package.json network/package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-alpine AS build
WORKDIR /srv/noblevant
ENV NEXT_TELEMETRY_DISABLED=1
# Railway passes the commit SHA as a build arg; it becomes Next's deploymentId (version-skew protection).
ARG RAILWAY_GIT_COMMIT_SHA
ENV NEXT_DEPLOYMENT_ID=${RAILWAY_GIT_COMMIT_SHA}
COPY --from=deps /srv/noblevant/node_modules ./node_modules
COPY network/ ./
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine AS run
WORKDIR /srv/noblevant
ARG RAILWAY_GIT_COMMIT_SHA
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 NEXT_DEPLOYMENT_ID=${RAILWAY_GIT_COMMIT_SHA}
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /srv/noblevant/node_modules ./node_modules
COPY --from=build --chown=app:app /srv/noblevant/.next ./.next
COPY --from=build --chown=app:app /srv/noblevant/public ./public
COPY --from=build --chown=app:app /srv/noblevant/db ./db
COPY --from=build --chown=app:app /srv/noblevant/config/catalog.json ./config/catalog.json
COPY --from=build --chown=app:app /srv/noblevant/package.json /srv/noblevant/next.config.mjs ./
USER app
EXPOSE 3000
CMD ["sh", "-c", "node_modules/.bin/next start -H 0.0.0.0 -p ${PORT:-3000}"]
