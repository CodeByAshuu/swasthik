# syntax=docker/dockerfile:1
#
# Swasthik frontend - React 19 + Vite build, served by unprivileged NGINX.
#
# Build (from repository root):
#   docker build -f infrastructure/docker/frontend.Dockerfile \
#     --build-arg VITE_API_BASE_URL=https://api.example.in/api \
#     -t swasthik-frontend .
#
# VITE_* values are compiled into the public JavaScript bundle at build time:
# they are NOT secrets and cannot be changed at container runtime.
#
# Production on AWS can skip the runtime stage and upload the build output to S3:
#   docker build -f infrastructure/docker/frontend.Dockerfile --target build -t swasthik-frontend-build .
#   docker create --name fe swasthik-frontend-build && docker cp fe:/app/dist ./dist && docker rm fe

ARG NODE_VERSION=22

# ---------------------------------------------------------------- build
FROM node:${NODE_VERSION}-slim AS build

WORKDIR /app

# Install exact dependency tree from the lockfile (cached until package files change).
COPY client/package.json client/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY client/ ./

ARG VITE_API_BASE_URL=http://localhost:8000/api
ARG VITE_GOOGLE_CLIENT_ID=
ARG VITE_OCR_API_URL=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID} \
    VITE_OCR_API_URL=${VITE_OCR_API_URL}

RUN npm run build

# ---------------------------------------------------------------- runtime
FROM nginxinc/nginx-unprivileged:1.28-alpine AS runtime

LABEL org.opencontainers.image.title="swasthik-frontend" \
      org.opencontainers.image.description="Swasthik OPD portal single-page app (static)" \
      org.opencontainers.image.source="https://github.com/CodeByAshuu/swasthik"

COPY infrastructure/docker/frontend.nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

# Runs as the non-root "nginx" user (uid 101) and listens on 8080.
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]
