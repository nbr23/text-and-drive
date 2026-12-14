FROM --platform=$BUILDPLATFORM node:24-bookworm-slim AS test
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY src/ ./src/
RUN npm test

FROM test AS build
COPY build.mjs ./
COPY assets/ ./assets/
RUN npm run build

FROM nginx:stable-alpine
COPY --from=build /app/index.html /usr/share/nginx/html/index.html
COPY assets/preview.jpg /usr/share/nginx/html/preview.jpg
