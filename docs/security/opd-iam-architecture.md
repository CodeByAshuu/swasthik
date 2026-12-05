# Swasthik OPD Portal — Identity Verification, Provisioning & RBAC Architecture

## 1. Core Security Principle

**Verified Hospital -> Authorized Hospital Admin -> Verified Doctor -> Unique System-Generated Identity -> Secure Login -> Database-Controlled RBAC -> Hospital-Scoped Access**

- Patients may self-register via public OTP-verified registration (`PAT-XXXXXXXX`).
- **Super Admin** (`SUP-XXXXXX`) is bootstrapped solely via CLI (`python manage.py bootstrap_superadmin`).
- **Hospital Admin** (`ADM-XXXXXX-XX`) is provisioned exclusively upon Super Admin approval of a verified `HospitalApplication` (`HSP-XXXXXX`).
- **Doctor** (`DOC-XXXXXX-XXXX`) is provisioned exclusively upon Hospital Admin verification of a `DoctorApplication` under a `VERIFIED` hospital.
- Roles and hospital bindings are **always** resolved from the database—never inferred from ID prefixes or frontend claims.

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    User ||--o| HospitalAdmin : "is"
    User ||--o| Doctor : "is"
    User ||--o| Patient : "is"
    User ||--o{ OAuthAccount : "links"
    User ||--o{ InvitationToken : "receives"
    User ||--o{ AuditLog : "performs"

    HospitalApplication ||--o| Hospital : "provisions"
    Hospital ||--o{ Department : "owns"
    Hospital ||--o{ HospitalAdmin : "managed_by"
    Hospital ||--o{ DoctorApplication : "receives"
    Hospital ||--o{ Doctor : "employs"
    Hospital ||--o{ Appointment : "hosts"

    Doctor ||--o{ DoctorSchedule : "has"
    Doctor ||--o{ Appointment : "assigned"
    Patient ||--o{ Appointment : "books"
    Appointment ||--|| Encounter : "creates"
    Encounter ||--|| Consent : "gated_by"
    Encounter ||--o| ConsultationRecord : "produces"
    ConsultationRecord ||--o{ Prescription : "contains"
```

## 3. Authentication & Verification Flows

1. **Single Login Portal (`/login`):**
   - **Phone & OTP:** `POST /api/auth/otp/request/` -> `POST /api/auth/otp/verify/` (restricted to `PATIENT` role; HMAC-SHA256 OTP hashes with 5-minute expiry, 5-attempt cap, Redis/cache rate limiting).
   - **User ID & Password:** `POST /api/auth/login/` using Argon2id password verification + brute-force lockout (5 attempts -> 15-minute lock). `SUPER_ADMIN` and `HOSPITAL_ADMIN` accounts require an additional MFA check (`POST /api/auth/mfa/verify/`) via TOTP authenticator or 6-digit MFA challenge OTP.
   - **Google OAuth:** `POST /api/auth/google/` verifies Google OIDC ID tokens (`google-auth`). Unlinked Google emails matching privileged roles (`SUPER_ADMIN`, `HOSPITAL_ADMIN`, `DOCTOR`) are **denied** (`403`). Linking requires authenticated password re-verification (`POST /api/auth/google/link/`).
2. **Account Activation:** Provisioned Hospital Admins and Doctors receive a single-use SHA-256 `InvitationToken` (`/activate?token=...`) requiring phone OTP verification and password setup before activation.
3. **Private Encrypted Documents:** Uploaded PDF/JPEG/PNG files undergo magic-byte and 5 MB validation, are encrypted at rest with Fernet (`cryptography`), and are streamed only via `GET /api/documents/<id>/download/` after RBAC + hospital/consent verification.
4. **Tamper-Evident Audit Chain:** Every sensitive auth, provisioning, denial, and consultation event appends an entry linked by `h_i = SHA-256(h_{i-1} || canonical_payload)` verifiable via `GET /api/audit/verify-chain/`.

## 4. Setup, Migration & Bootstrap Guide

### Backend Setup (`server/`)
```bash
cd server
python -m pip install -r requirements.txt
copy .env.example .env   # Configure SECRET_KEY, DATABASE_URL (PostgreSQL), GOOGLE_OAUTH_CLIENT_ID
python manage.py migrate
python manage.py bootstrap_superadmin --password "ChooseStrongPassword123!"
python manage.py runserver 8000
```

### Frontend Setup (`client/`)
```bash
cd client
npm install
copy .env.example .env   # Set VITE_API_BASE_URL=http://127.0.0.1:8000/api
npm run dev              # Opens at http://localhost:5173
```

### Production Checklist
- Set `DJANGO_DEBUG=False`, `SWASTHIK_EXPOSE_DEV_SECRETS=False`, strong `DJANGO_SECRET_KEY`, `SWASTHIK_FIELD_ENCRYPTION_KEY` (Fernet key), and `SWASTHIK_OTP_HMAC_SECRET`.
- Configure PostgreSQL (`DATABASE_URL=postgres://...`), HTTPS/TLS termination (NGINX), and `CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS` to your production domain.
- Replace console `EMAIL_BACKEND` and dev OTP delivery with an approved SMS/OTP gateway and SMTP service.
