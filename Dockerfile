FROM node:22-slim AS base
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.34.7 --activate
COPY . .
RUN pnpm install --frozen-lockfile
ARG API_URL=http://api:3471
RUN API_URL=$API_URL pnpm build
ENV NODE_ENV=production HOST=0.0.0.0
USER node
