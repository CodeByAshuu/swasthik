# syntax=docker/dockerfile:1
#
# Swasthik backend - Django 6 + Django REST Framework, served by gunicorn.
#
# Build (from repository root):
#   docker build -f infrastructure/docker/backend.Dockerfile -t swasthik-backend .
#
# Runtime configuration comes only from environment variables (see server/.env.example).
# DATABASE_URL (PostgreSQL / Amazon RDS) is REQUIRED in containers: the SQLite fallback
# writes to /app, which is read-only for the non-root runtime user, and fails with
# "unable to open database file".
# Database migrations are a separate deploy step, not run at container start:
#   docker run --rm --env-file server/.env swasthik-backend python manage.py migrate --noinput

ARG PYTHON_VERSION=3.12

# ---------------------------------------------------------------- builder
FROM python:${PYTHON_VERSION}-slim AS builder

ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

# Install dependencies first so this layer is cached until requirements.txt changes.
COPY server/requirements.txt /tmp/requirements.txt
# gunicorn is the production WSGI server; it is not yet listed in server/requirements.txt.
ARG GUNICORN_VERSION=23.0.0
RUN pip install -r /tmp/requirements.txt "gunicorn==${GUNICORN_VERSION}"

# ---------------------------------------------------------------- runtime
FROM python:${PYTHON_VERSION}-slim AS runtime

LABEL org.opencontainers.image.title="swasthik-backend" \
      org.opencontainers.image.description="Swasthik OPD portal REST API (Django + DRF)" \
      org.opencontainers.image.source="https://github.com/CodeByAshuu/swasthik"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH" \
    DJANGO_SETTINGS_MODULE=config.settings \
    # Defaults only; override at runtime (e.g. GUNICORN_CMD_ARGS="--workers=4").
    GUNICORN_CMD_ARGS="--bind=0.0.0.0:8000 --workers=3 --timeout=60 --access-logfile=- --error-logfile=- --forwarded-allow-ips=*"

# apt-get upgrade: apply Debian security fixes released after the base image was built.
# libpq5: runtime library for psycopg 3 (PostgreSQL / Amazon RDS).
RUN apt-get update \
    && apt-get upgrade -y \
    && apt-get install -y --no-install-recommends libpq5 \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 10001 swasthik \
    && useradd --system --uid 10001 --gid swasthik --no-create-home --shell /usr/sbin/nologin swasthik

COPY --from=builder /opt/venv /opt/venv

WORKDIR /app
# Source stays root-owned and read-only for the runtime user.
COPY server/ /app/

USER 10001:10001

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["python", "-c", "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health/', timeout=4).status == 200 else 1)"]

CMD ["gunicorn", "config.wsgi:application"]
