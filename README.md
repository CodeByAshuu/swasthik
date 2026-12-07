# Swasthik — Government Hospital OPD Portal

Role-based OPD clinical & consent portal built with Django REST Framework (`server/`) and React + Vite (`client/`).

---

## First-Time Local Setup (After Pulling the Repo)

> **Important:** `server/db.sqlite3`, `server/.env`, and `client/.env` are excluded from Git (`.gitignore`).  
> Every teammate must run migrations and create their local Super Admin account once before logging in as Admin.

### 1. Backend Setup (`server/`)
```powershell
cd server
pip install -r requirements.txt
copy .env.example .env
python manage.py migrate
python manage.py bootstrap_superadmin
python manage.py runserver
```

- `bootstrap_superadmin` creates `SUP-000001` (`SUPER_ADMIN`) and prints:
  - Your **Login ID** (`SUP-000001`)
  - Your **MFA TOTP Secret** (optional: add to Google Authenticator / Authy)
- When logging in locally with `SMS_PROVIDER=console` (default in `.env.example`), the **6-digit SMS MFA / OTP code** is printed in the **Django backend terminal** (`[SWASTHIK SMS GATEWAY - DEV] ... OTP: 123456`).
- To change an existing Super Admin phone/email/password later:
  ```powershell
  python manage.py bootstrap_superadmin --phone +91XXXXXXXXXX --password "NewPassword123" --update
  ```
- To create an **additional Super Admin** (`SUP-000002`, etc.) on the same database for another teammate:
  ```powershell
  python manage.py bootstrap_superadmin --create-new --name "Teammate Admin" --email "teammate@example.com" --phone "+91XXXXXXXXXX" --password "StrongPassword123"
  ```
- **If multiple systems share one PostgreSQL / Neon `DATABASE_URL`:** make sure all `.env` files use the **same** `DJANGO_SECRET_KEY`, `SWASTHIK_OTP_HMAC_SECRET`, and `SWASTHIK_FIELD_ENCRYPTION_KEY`, otherwise phone lookup hashes and encrypted MFA secrets will not match across machines.

### 2. Frontend Setup (`client/`)
```powershell
cd client
npm install
copy .env.example .env
npm run dev
```

Open `http://localhost:5173`.

---

## Optional Integrations (`server/.env` & `client/.env`)
- **Twilio SMS:** Set `SMS_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` in `server/.env` *(note: Twilio Trial only sends SMS to numbers added under Twilio Verified Caller IDs)*.
- **SMTP Email (Approval Credentials & Rejection Notices):** Set `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` (16-char Gmail App Password), `EMAIL_USE_TLS=True`, `DEFAULT_FROM_EMAIL` in `server/.env`.
- **Google Sign-In:** Set `GOOGLE_OAUTH_CLIENT_ID` in `server/.env` and `VITE_GOOGLE_CLIENT_ID` in `client/.env`.

---

## Running Tests
```powershell
cd server
python -m pytest -v
```
