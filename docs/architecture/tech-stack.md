# Swasthik — Detailed Technology Stack

**Project:** AI-Powered Patient Case-Taking and Secure History Sharing System for Government Hospital OPDs  
**Status:** Proposed stack — confirm versions and external providers during implementation.

> Swasthik is a pre-consultation history collection and sharing system. It does not diagnose patients. AI-generated information remains a draft until reviewed and confirmed by a doctor.

## 1. Stack at a glance

| Layer | Selected technology | Use |
|---|---|---|
| Frontend | React + Vite + TypeScript | Patient, doctor and admin web interfaces |
| UI styling | Tailwind CSS | Responsive UI and design system |
| Routing | React Router | Client-side page and role-based route handling |
| API communication | Axios | HTTP requests from frontend to backend |
| Server-state management | TanStack Query | API fetching, caching, retries and loading/error states |
| Backend | Python + Django | Core application, business logic and server |
| REST API | Django REST Framework (DRF) | API endpoints, serializers and permissions |
| Database | PostgreSQL | Patients, appointments, encounters, consent, records and audit events |
| ORM / migrations | Django ORM + Django migrations | Database access and schema changes |
| Authentication | OTP verification + JWT access/refresh tokens | Sign-in and API authentication |
| Password hashing | Argon2id (Django password hasher) | Securely hash passwords if password login is enabled |
| Cache / temporary data | Redis | OTP throttling, short-lived tokens, caching and background-job support where needed |
| Background jobs | Celery + Redis (only if asynchronous jobs are needed) | Long-running OCR, document processing and notifications |
| Document storage | S3-compatible object storage (MinIO locally; cloud object storage in deployment) | Uploaded prescriptions and reports |
| AI/ML | Python services and selected model APIs/libraries | Speech, OCR, extraction and summarisation |
| OCR | PaddleOCR or Tesseract (evaluate on sample documents first) | Text extraction from scanned documents |
| Speech | BHASHINI / AI4Bharat (verify language and API support before selection) | Hindi/English speech-to-text and, if needed, text-to-speech |
| Testing | Pytest, Django tests, Vitest, React Testing Library, Playwright | Unit, API, component and end-to-end tests |
| Containers | Docker + Docker Compose | Consistent local development and deployment |
| Container networking | Docker Compose service network | Backend-to-database/cache/storage communication by service name |
| CI/CD | GitHub Actions | Automated checks, tests and image build/deployment |
| Reverse proxy / HTTPS | NGINX + TLS | Route external traffic to frontend/backend securely |
| Monitoring | Application logs + health checks; Nagios | Operational visibility |

## 2. Frontend

- **React + Vite:** Build the patient intake flow, doctor dashboard and admin interface as a single-page application.
- **TypeScript:** Define types for API responses and core objects such as `Patient`, `Appointment`, `Encounter`, `Consent` and `MedicalHistoryEntry`. Team members should learn interfaces, types, props, state and API typing before relying on generated code.
- **Tailwind CSS:** Responsive styling and reusable UI patterns.
- **React Router:** Routes such as `/patient`, `/doctor/encounters/:id` and `/admin`.
- **Axios:** Central API client with a configured base URL, request/response handling and token refresh logic. Do not store sensitive medical data in browser storage.
- **TanStack Query:** Manage server data, loading/error states, refetching and cache invalidation. It does not replace the backend or database.

## 3. Backend and API

- **Django:** Core backend framework for models, business rules, authentication integration, admin utilities and database migrations.
- **Django REST Framework:** REST endpoints, serializers, request validation, permissions and API responses.
- **Django ORM:** Query and update PostgreSQL through Django models.
- **Django migrations:** Version and apply database schema changes; Alembic is not required.
- **API format:** JSON over HTTPS. Publish and maintain an API contract for each module so frontend, AI/ML and data-processing work can integrate independently.
- **API documentation:** DRF schema generation with `drf-spectacular` (OpenAPI/Swagger UI).

Suggested API areas:
- `/api/auth/` — OTP request, OTP verification, token refresh and logout
- `/api/patients/` — patient profile
- `/api/appointments/` — appointment and doctor assignment
- `/api/encounters/` — encounter lifecycle
- `/api/consents/` — grant, view and revoke encounter consent
- `/api/history/` — interview answers and structured history
- `/api/documents/` — upload metadata and secure document access
- `/api/doctor/` — assigned encounters, review and confirmation
- `/api/audit/` — authorised audit-log access

## 4. Authentication, authorisation and security

### Authentication
- **OTP:** Verify the user's phone number through an OTP provider or a development-only mock OTP service. Apply expiry, attempt limits and resend throttling.
- **JWT:** After successful verification, issue a short-lived access token and a longer-lived refresh token. JWT is a token format, not an OAuth provider or a password-hashing algorithm.
- **OAuth 2.0:** Do not describe the basic OTP + JWT flow as OAuth unless an actual OAuth 2.0 authorisation server or identity provider is used. OAuth can be added if external identity federation is required.
- **Passwords:** If password login is provided for staff, use Django's password-hashing framework with **Argon2id** configured as the preferred hasher. Never store plaintext passwords or use reversible encryption for passwords.

### Authorisation
- Use server-side role-based access control (RBAC): `PATIENT`, `DOCTOR`, `ADMIN`.
- For every medical-record read, enforce all required checks on the server:
  1. Authenticated user
  2. Correct role and permissions
  3. Doctor is assigned to the encounter (for doctor access)
  4. Valid, active consent for that encounter
- An Encounter ID or QR code alone must never grant access.
- QR/BLE handoff, if implemented, should carry only a short-lived, single-use reference token—not medical data. Validate it server-side and support expiry and revocation.
- Record access, changes, consent events and doctor confirmation in an audit trail.
- Use HTTPS/TLS, encryption at rest for storage/database backups, secrets in environment/secret management, file type/size validation and least-privilege service credentials.

## 5. Database and data storage

### PostgreSQL
Use relational tables for entities and relationships such as:
- Users and role/profile records
- Patients and doctors
- Appointments and doctor assignments
- Encounters
- Consent records and consent revocations
- Interview responses and medical-history entries
- Uploaded document metadata and extracted-text references
- Doctor reviews and confirmed clinical records
- Audit events

Use database constraints and transactions for important state changes, especially encounter assignment, consent changes and record confirmation.

### Medical documents
- Store file bytes in **MinIO** during local development and an S3-compatible cloud object store in deployment.
- Store only metadata and object keys in PostgreSQL.
- Keep buckets private; use backend-authorised, short-lived signed URLs where appropriate.
- Do not expose public URLs for prescriptions or reports.

### Redis (optional initially)
Use Redis for short-lived OTP state, rate limiting, caching and Celery broker/result storage if background processing is introduced. PostgreSQL remains the source of truth for patient and clinical records.

## 6. AI, ML and data-processing components

Keep AI processing modular and separate from the core clinical-record workflow.

| Component | Candidate | Responsibility |
|---|---|---|
| Speech-to-text | BHASHINI / AI4Bharat | Transcribe Hindi/English patient responses |
| Text-to-speech | BHASHINI / AI4Bharat | Optional spoken prompts and accessibility |
| OCR | PaddleOCR or Tesseract | Extract text from uploaded prescriptions/reports |
| LLM | Approved hosted model API or evaluated self-hosted model | Convert text into structured draft history and suggest follow-up questions |
| Data processing | Python, pandas where appropriate | Clean, normalise, deduplicate and analyse extracted data |
| Validation | Django serializers / explicit domain validation | Check required fields, formats and allowed values |

**Important safeguards**
- Keep original source documents and source references linked to extracted facts.
- Mark AI-extracted information as unverified.
- Preserve uncertainty; do not invent missing values.
- The doctor reviews, edits and confirms the draft before it enters the confirmed clinical record.
- Do not claim diagnostic capability, clinical accuracy or language coverage until measured and validated.
- Use synthetic or properly authorised/de-identified data for development and testing.

## 7. Cloud, DevOps and deployment

- **Docker:** Containerise frontend, Django backend and supporting services.
- **Docker Compose:** Run the local development environment.
- **Docker network:** Compose creates a project network. Containers communicate using service names, for example Django connects to PostgreSQL at `db:5432` and Redis at `redis:6379`; do not use `localhost` from one container to reach another.
- **GitHub Actions:** Run linting, tests and build checks on pull requests; build and publish images after approved merges.
- **NGINX:** Reverse proxy external HTTPS traffic to the appropriate application service.
- **Secrets:** Keep API keys, database passwords, JWT signing keys and storage credentials out of Git. Use environment variables locally and a secret manager in deployment.
- **Backups:** Automate PostgreSQL backups and object-storage backup/retention; periodically test restoration.
- **Monitoring:** Start with structured application logs, health endpoints and resource monitoring. Add Prometheus/Grafana when the deployment needs metrics dashboards.

## 8. Team ownership and integration

| Member | Background | Ownership |
|---|---|---|
| Sagar | Full stack | Overall architecture, database/API design, core backend integration and technical coordination |
| Harshit | Full stack | Patient-facing frontend, registration, OTP/consent screens and frontend-backend integration |
| Rudra | Full stack | Doctor dashboard, interview workflow UI and frontend integration |
| Harshita | Data Science | Data cleaning/normalisation, structured history, timeline generation, data-quality checks and evaluation |
| Ansh | Cloud Computing | Docker, cloud deployment, networking, CI/CD, storage, backups and monitoring |
| Jashanpreet | AI/ML | Speech/OCR/LLM experiments, extraction pipeline, uncertainty handling and model evaluation |

**Shared integration rule:** Agree on API contracts and JSON schemas before parallel development. AI/ML and data-processing modules should return documented structured outputs; the Django backend remains responsible for authorisation, persistence and clinical-record state.

## 9. Initial development setup

Recommended local services:
- `frontend` — React/Vite development server
- `backend` — Django + DRF
- `db` — PostgreSQL
- `redis` — optional, when required
- `minio` — local object storage
- `ai-worker` — add when asynchronous AI/document processing is implemented

Start with the frontend, Django backend and PostgreSQL. Add Redis, MinIO, Celery and model services only when the corresponding feature is ready. Avoid introducing infrastructure that the current implementation does not use.

## 10. Decisions to verify before implementation

1. Choose the OTP/SMS provider and confirm its India delivery, pricing and compliance requirements.
2. Benchmark OCR on representative, de-identified Hindi/English prescriptions before selecting PaddleOCR or Tesseract.
3. Verify current BHASHINI/AI4Bharat API availability, supported languages, licensing and deployment constraints.
4. Choose the deployment provider and S3-compatible storage based on budget, data residency and security requirements.
5. Decide whether Redis/Celery are necessary after defining document-processing workload and response-time needs.

**Baseline recommendation:** React + Vite + TypeScript, Django + DRF, PostgreSQL, Django ORM/migrations, Axios, Docker Compose and GitHub Actions. Add the optional services and AI providers incrementally after testing them. This keeps the core stack aligned with the team's existing skills while leaving room for the specialist modules.
