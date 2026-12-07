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
# Official NGINX image on the current *stable* line (1.30), slim variant (no extra modules).
# Chosen over nginxinc/nginx-unprivileged because it is rebuilt sooner after NGINX security
# releases; the non-root setup below gives the same result. (1.28 had 100+ fixable
# HIGH/CRITICAL CVEs when it was replaced.)
FROM nginx:1.30-alpine-slim AS runtime

LABEL org.opencontainers.image.title="swasthik-frontend" \
      org.opencontainers.image.description="Swasthik OPD portal single-page app (static)" \
      org.opencontainers.image.source="https://github.com/CodeByAshuu/swasthik"

# 1. apk upgrade: apply Alpine security fixes released after the base image was built.
# 2. Run as the built-in non-root "nginx" user (uid 101): drop the "user" directive,
#    move the pid file to /tmp and let uid 101 own the cache/temp directory.
RUN apk upgrade --no-cache \
    && sed -i '/^user /d' /etc/nginx/nginx.conf \
    && sed -i 's#^pid .*#pid /tmp/nginx.pid;#' /etc/nginx/nginx.conf \
    && chown -R 101:101 /var/cache/nginx

USER 101

COPY infrastructure/docker/frontend.nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

# Runs as the non-root "nginx" user (uid 101) and listens on 8080.
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]
