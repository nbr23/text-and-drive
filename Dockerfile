FROM --platform=$BUILDPLATFORM node:24-bookworm-slim AS test
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY src/ ./src/
RUN npm test

FROM test AS build
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
COPY build.mjs ./
COPY assets/ ./assets/
RUN npm run build:web

FROM nginx:stable-alpine
COPY --from=build /app/dist/ /usr/share/nginx/html/
