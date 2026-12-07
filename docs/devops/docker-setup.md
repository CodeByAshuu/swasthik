# Docker setup - run the whole Swasthik stack locally

One command starts PostgreSQL, the Django API, the OCR worker and the React frontend,
using the same images that CI builds.

## Prerequisites

- Docker Desktop (Windows/macOS) or Docker Engine + Compose v2 (Linux)
- About 3 GB free disk space for images

## First run

```powershell
# 1. Create your local settings file from the template (never commit .env)
Copy-Item .env.example .env

# 2. Open .env and fill in the three required values:
#    POSTGRES_PASSWORD, OCR_INTERNAL_TOKEN, DJANGO_SECRET_KEY
#    Generate a random value in PowerShell with:
-join ((48..57)+(97..102) | Get-Random -Count 48 | ForEach-Object {[char]$_})

# 3. Build and start everything (first build takes a few minutes)
docker compose up -d --build --wait
```

| Service | URL | Published to your PC? |
|---|---|---|
| Frontend (React) | http://localhost:4173 | Yes (127.0.0.1 only) |
| API (Django) | http://localhost:8000/api/health/ | Yes (127.0.0.1 only) |
| OCR worker | `http://ocr:8001` inside the stack | No - internal only |
| PostgreSQL | `db:5432` inside the stack | No - internal only |

Database migrations run automatically (`migrate` service) before the API starts.

## Everyday commands

| Task | Command |
|---|---|
| Start (rebuild if code changed) | `docker compose up -d --build --wait` |
| Status | `docker compose ps -a` |
| Logs (follow one service) | `docker compose logs -f backend` |
| Django shell / management command | `docker compose exec backend python manage.py shell` |
| Create the first super admin | `docker compose exec backend python manage.py bootstrap_superadmin` |
| Stop (keep database data) | `docker compose down` |
| Stop and **delete** local database | `docker compose down -v` |

## Secrets and configuration

No secret is hardcoded in `docker-compose.yml`; everything comes from git-ignored files:

| File | Holds | Required |
|---|---|---|
| `./.env` (from `.env.example`) | Local database password, OCR token, Django secret key, ports | Yes |
| `server/.env` (from `server/.env.example`) | App integrations: SMS, Google OAuth, email, field-encryption key | No |

The stack **always uses its own local PostgreSQL**. A `DATABASE_URI` in `server/.env`
(for example the shared Neon database) is ignored by the containers, so local work can
never migrate or modify the shared database.

`VITE_*` values are compiled into the public JavaScript bundle - never put secrets there.

## Troubleshooting

| Problem | Fix |
|---|---|
| `required variable ... is missing a value` | `.env` is missing or a required value is empty - see "First run" |
| `ports are not available` / `bind: ... forbidden` | Another program uses the port (e.g. Jenkins/Tomcat on 8080, Vite on 5173). Change `FRONTEND_PORT` or `BACKEND_PORT` in `.env`; if you change `BACKEND_PORT`, also update `VITE_API_BASE_URL` and rebuild |
| Frontend loads but API calls fail | `VITE_API_BASE_URL` must be the URL your browser uses (default `http://localhost:8000/api`); rebuild with `docker compose up -d --build frontend` |
| `unable to open database file` | The backend container needs PostgreSQL - start it through compose, not with `docker run` alone |
| Start from a clean slate | `docker compose down -v` then `docker compose up -d --build --wait` |

## CI

The `Compose stack (smoke test)` job in `.github/workflows/ci.yml` starts this same stack
on every pull request with per-run random secrets, checks every service, and tears it down.
