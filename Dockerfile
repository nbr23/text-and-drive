FROM node:24-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY build.mjs ./
COPY src/ ./src/
COPY assets/ ./assets/
RUN npm run build

FROM nginx:stable-alpine
COPY --from=build /app/index.html /usr/share/nginx/html/index.html
