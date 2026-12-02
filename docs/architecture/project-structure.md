# Swasthik — Detailed Project Folder Structure

**Project:** Swasthik: AI-Powered Patient Case-Taking and Secure History Sharing System for Government Hospital OPDs in India  
**Architecture:** React + Vite + TypeScript frontend, Django REST Framework backend, PostgreSQL database, separate AI/ML processing module, and DevOps-managed deployment.

> **Status:** Proposed implementation structure. It does not imply that every component is already implemented. The research work is currently at TRL 2: deterministic control logic has a reference implementation, while the full frontend, database deployment, AI integrations and production infrastructure remain planned.

## 1. Top-level structure

```text
swasthik/
│
├── frontend/
│   └── web/                         # React + Vite + TypeScript
│
├── backend/
│   └── swasthik/                    # Django + Django REST Framework
│
├── services/
│   ├── ai-processing/               # Speech, OCR, NLP and LLM pipeline
│   └── data-processing/             # Cleaning, normalisation and timeline logic
│
├── shared/
│   ├── api-contracts/               # API request/response examples and schemas
│   └── clinical-schema/             # Shared medical-history definitions
│
├── infrastructure/
│   ├── docker/                      # Dockerfiles and Compose configuration
│   ├── jenkins/                     # Jenkins pipeline
│   ├── terraform/                   # Cloud infrastructure as code
│   ├── ansible/                     # Server configuration and deployment
│   ├── nginx/                       # Reverse proxy and TLS configuration
│   ├── nagios/                      # Host/service monitoring configuration
│   ├── database/                    # Database initialisation and backup scripts
│   └── storage/                     # Object-storage configuration
│
├── docs/
│   ├── architecture/
│   ├── api/
│   ├── research/
│   ├── security/
│   ├── devops/
│   └── user-guides/
│
├── tests/
│   ├── integration/
│   ├── end-to-end/
│   ├── security/
│   └── test-data/                   # Synthetic data only
│
├── scripts/                         # Development and maintenance scripts
│
├── .env.example
├── .gitignore
├── .dockerignore
├── docker-compose.yml
├── Jenkinsfile                      # Root pipeline entry point (if preferred)
├── Makefile
├── README.md
└── LICENSE
```

## 2. Frontend — `frontend/web/`

**Stack:** React, Vite, TypeScript, Tailwind CSS, React Router, Axios and TanStack Query.

```text
frontend/web/
│
├── public/
│   ├── images/
│   ├── icons/
│   └── locales/
│       ├── en/
│       └── hi/
│
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── routes/
│   │   ├── public-routes.tsx
│   │   ├── patient-routes.tsx
│   │   ├── doctor-routes.tsx
│   │   └── admin-routes.tsx
│   │
│   ├── layouts/
│   │   ├── PublicLayout.tsx
│   │   ├── PatientLayout.tsx
│   │   ├── DoctorLayout.tsx
│   │   └── AdminLayout.tsx
│   │
│   ├── pages/
│   │   ├── public/
│   │   │   └── LoginPage.tsx
│   │   ├── patient/
│   │   │   ├── DashboardPage.tsx
│   │   │   ├── AppointmentPage.tsx
│   │   │   ├── ConsentPage.tsx
│   │   │   ├── InterviewPage.tsx
│   │   │   ├── DocumentsPage.tsx
│   │   │   └── HistoryPage.tsx
│   │   ├── doctor/
│   │   │   ├── DashboardPage.tsx
│   │   │   ├── EncounterPage.tsx
│   │   │   └── ReviewPage.tsx
│   │   └── admin/
│   │       ├── DashboardPage.tsx
│   │       ├── PatientsPage.tsx
│   │       ├── DoctorsPage.tsx
│   │       └── EncountersPage.tsx
│   │
│   ├── components/
│   │   ├── common/
│   │   │   ├── Header.tsx
│   │   │   ├── LanguageSelector.tsx
│   │   │   ├── LoadingState.tsx
│   │   │   └── ErrorMessage.tsx
│   │   ├── forms/
│   │   │   ├── PhoneNumberForm.tsx
│   │   │   ├── OtpForm.tsx
│   │   │   └── ConsentForm.tsx
│   │   ├── patient/
│   │   │   ├── PatientProfile.tsx
│   │   │   ├── InterviewQuestion.tsx
│   │   │   ├── VoiceRecorder.tsx
│   │   │   ├── TouchInput.tsx
│   │   │   └── DocumentUploader.tsx
│   │   └── doctor/
│   │       ├── EncounterList.tsx
│   │       ├── PatientSummary.tsx
│   │       ├── MedicalTimeline.tsx
│   │       ├── ConfidenceIndicator.tsx
│   │       ├── RedFlagList.tsx
│   │       ├── FactEditor.tsx
│   │       └── ConfirmationPanel.tsx
│   │
│   ├── features/
│   │   ├── authentication/
│   │   ├── patient-registration/
│   │   ├── appointments/
│   │   ├── consent/
│   │   ├── case-taking/
│   │   ├── document-upload/
│   │   ├── medical-history/
│   │   ├── doctor-review/
│   │   ├── secure-sharing/
│   │   └── offline-sync/
│   │
│   ├── services/
│   │   ├── api-client.ts             # Axios instance and interceptors
│   │   ├── auth-service.ts
│   │   ├── patient-service.ts
│   │   ├── encounter-service.ts
│   │   ├── consent-service.ts
│   │   ├── interview-service.ts
│   │   ├── document-service.ts
│   │   └── doctor-service.ts
│   │
│   ├── hooks/
│   │   ├── useAuth.ts
│   │   ├── useLanguage.ts
│   │   ├── useEncounter.ts
│   │   └── useOnlineStatus.ts
│   │
│   ├── types/                        # TypeScript interfaces and types
│   ├── utils/
│   ├── constants/
│   └── styles/
│
├── tests/
│   ├── components/
│   └── features/
│
├── Dockerfile
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

**Frontend responsibilities**
- Patient registration, OTP screens and profile.
- Appointment/encounter display and consent capture.
- Hindi/English interview UI with text, touch and voice-capture controls.
- Secure document upload and upload status.
- Doctor dashboard, timeline, source references and review controls.
- Admin screens for managing users, doctors and encounters.
- API calls through Axios; server-state fetching/caching through TanStack Query.
- Client-side route guards improve navigation but do not enforce security. All permissions must be checked by Django on the server.

Initial UI language scope: **Hindi and English only**.

## 3. Backend — `backend/swasthik/`

**Stack:** Python, Django, Django REST Framework, PostgreSQL and Django ORM.

Django provides the ORM, authentication foundation, admin utilities and built-in database migrations. DRF provides API views, serializers, permissions and REST responses. **SQLAlchemy, Alembic and FastAPI are not part of this selected stack.**

```text
backend/swasthik/
│
├── manage.py
├── config/
│   ├── __init__.py
│   ├── settings/
│   │   ├── base.py
│   │   ├── development.py
│   │   └── production.py
│   ├── urls.py
│   ├── asgi.py
│   └── wsgi.py
│
├── apps/
│   ├── accounts/
│   │   ├── models.py
│   │   ├── serializers.py
│   │   ├── views.py
│   │   ├── urls.py
│   │   ├── permissions.py
│   │   ├── services.py
│   │   └── tests/
│   ├── patients/
│   ├── doctors/
│   ├── appointments/
│   ├── encounters/
│   ├── consent/
│   ├── interviews/
│   ├── documents/
│   ├── medical_history/
│   ├── doctor_review/
│   ├── secure_sharing/
│   ├── audit/
│   ├── offline_sync/
│   └── interoperability/
│
├── common/
│   ├── permissions.py
│   ├── authentication.py
│   ├── exceptions.py
│   ├── logging.py
│   ├── validators.py
│   └── utils.py
│
├── integrations/
│   ├── otp_provider/
│   ├── object_storage/
│   ├── ai_processing/
│   └── fhir/
│       ├── mapper.py
│       ├── resources.py
│       └── mock_abdm_adapter.py
│
├── requirements/
│   ├── base.txt
│   ├── development.txt
│   └── production.txt
│
├── Dockerfile
└── README.md
```

Each Django app should contain only the files it actually needs. For example, a simple app need not have a separate repository, service and selector layer unless its complexity justifies them. Django's ORM and migrations are used directly.

### Backend responsibilities
1. OTP verification and token issuance.
2. Patient, doctor, appointment and encounter management.
3. Consent grant, expiry and revocation.
4. Server-side access checks on every protected medical-record request.
5. Document metadata and private object-storage integration.
6. Store patient answers and AI-extracted facts with source and review status.
7. Doctor editing, rejection and confirmation.
8. Audit access and important changes.
9. Validate and process offline sync events.
10. Map confirmed data to FHIR resources; ABDM/HIS connection remains mock/proposed until actually integrated.

### API route groups

| Route | Purpose |
|---|---|
| `POST /api/auth/otp/request/` | Request OTP |
| `POST /api/auth/otp/verify/` | Verify OTP and issue tokens |
| `POST /api/token/refresh/` | Refresh access token |
| `GET/POST /api/patients/` | Patient profile |
| `GET/POST /api/appointments/` | Appointment management |
| `GET/POST /api/encounters/` | Encounter management |
| `POST /api/encounters/{id}/consent/` | Grant consent |
| `DELETE /api/encounters/{id}/consent/` | Revoke consent |
| `POST /api/encounters/{id}/answers/` | Submit interview answer |
| `POST /api/encounters/{id}/documents/` | Upload document |
| `GET /api/encounters/{id}/summary/` | Retrieve draft summary after access checks |
| `PATCH /api/encounters/{id}/facts/{fact_id}/` | Edit a fact |
| `POST /api/encounters/{id}/confirm/` | Confirm/reject reviewed facts |
| `POST /api/handoff/tokens/` | Create pointer-only handoff token |
| `POST /api/handoff/redeem/` | Redeem token after full authorisation |
| `POST /api/sync/events/` | Synchronise offline events |

These are proposed endpoints, not claims of completed implementation.

## 4. Authentication and security

- **OTP:** Phone verification through a selected SMS provider. Enforce expiry, attempt limits, resend throttling and rate limits.
- **JWT:** Use short-lived access tokens and refresh tokens through a maintained Django-compatible JWT library such as Simple JWT. JWT is an authentication token format; it is not OAuth by itself.
- **OAuth 2.0:** Add only if an external identity provider or delegated authorisation flow is required. Do not label basic OTP + JWT as OAuth.
- **Password hashing:** If staff password login is enabled, use Django's password-hashing framework with **Argon2id** as the preferred password hasher. Never store plaintext passwords.
- **RBAC:** Roles such as `PATIENT`, `DOCTOR` and `ADMIN`, enforced through Django/DRF permissions and object-level checks.
- **Encounter access gate:** A doctor can access a record only if authenticated, authorised, assigned to that encounter and covered by active consent. Check this on every protected read/write.
- **QR/BLE handoff:** If implemented, token is short-lived, single-use and pointer-only. Store a hash of the token where practical; never put patient data in the QR payload. Re-check assignment and consent when redeemed.
- **Other controls:** HTTPS/TLS, secure secret management, audit logging, private file storage, upload validation, least privilege, encrypted backups and tested restoration.

## 5. Database and storage

### PostgreSQL

Use Django ORM models and Django migrations. Core entities:

- `User` / role profile
- `Patient`, `Doctor`
- `Appointment`, `Encounter`, doctor assignment
- `Consent`
- `InterviewSession`, `InterviewAnswer`
- `Document`, `DocumentPage`
- `MedicalFact`, `Summary`, review/confirmation records
- `HandoffToken`
- `AuditLog`, `SyncEvent`

Use foreign keys, unique constraints, indexes and database transactions for critical operations such as assignment, consent changes and confirmation.

### Document storage

- **MinIO** for local S3-compatible object storage; cloud S3-compatible storage in deployment.
- Store document metadata and object keys in PostgreSQL, not the file bytes.
- Keep buckets private. Serve files only after backend authorisation, using short-lived signed URLs or a controlled download endpoint.
- Never commit real patient documents or credentials.

### Redis and background processing (optional)

- **Redis:** Short-lived OTP state, rate limiting, caching and task broker if required.
- **Celery:** Background OCR/document processing and notifications if jobs are too slow for normal API requests.
- Start without these if the first working version does not need them. PostgreSQL remains the source of truth.

## 6. AI/ML service — `services/ai-processing/`

**Owner:** Jashanpreet (AI/ML).  
**Purpose:** speech recognition, OCR, information extraction and draft summary generation. It does not own clinical-record authorisation or final persistence.

```text
services/ai-processing/
│
├── app/
│   ├── config.py
│   ├── interview/
│   │   ├── question_controller.py
│   │   ├── state_machine.py
│   │   ├── question_generator.py
│   │   └── domain_coverage.py
│   ├── speech/
│   │   ├── speech_to_text.py
│   │   ├── text_to_speech.py
│   │   └── providers/
│   │       ├── bhashini_provider.py
│   │       └── ai4bharat_provider.py
│   ├── document_ai/
│   │   ├── image_preprocessing.py
│   │   ├── ocr_engine.py
│   │   ├── text_extraction.py
│   │   ├── field_extraction.py
│   │   └── source_linking.py
│   ├── extraction/
│   │   ├── medical_entity_extraction.py
│   │   ├── fact_normalizer.py
│   │   └── structured_output.py
│   ├── summary/
│   │   ├── summary_generator.py
│   │   └── timeline_builder.py
│   ├── verification/
│   │   ├── uncertainty_flags.py
│   │   ├── missing_information.py
│   │   ├── contradiction_checks.py
│   │   └── red_flag_rules.py
│   └── schemas/
│       ├── extracted_fact.py
│       ├── document_result.py
│       └── summary_result.py
│
├── tests/
│   ├── interview/
│   ├── speech/
│   ├── document_ai/
│   └── extraction/
├── requirements.txt
└── README.md
```

**Candidate tools:** BHASHINI/AI4Bharat for Hindi/English speech (verify current API support); PaddleOCR or Tesseract for OCR (benchmark on representative de-identified samples); a selected LLM API or evaluated self-hosted model for structured extraction and follow-up question suggestions.

AI outputs must preserve source references and uncertainty. They remain drafts until doctor review. The interview state machine should control required question coverage; the LLM may assist with phrasing, not make clinical decisions.

## 7. Data Science module — `services/data-processing/`

**Owner:** Harshita (Data Science).  
**Purpose:** clean, normalise, organise and evaluate data produced by patient inputs and AI extraction.

```text
services/data-processing/
│
├── preprocessing/
│   ├── clean_text.py
│   ├── normalize_values.py
│   └── deduplicate_facts.py
├── medical_history/
│   ├── fact_standardization.py
│   ├── timeline_generation.py
│   └── missing_data_checks.py
├── quality/
│   ├── consistency_checks.py
│   └── data_quality_metrics.py
├── evaluation/
│   ├── extraction_metrics.py
│   └── evaluation_reports.py
├── datasets/
│   └── synthetic/                  # No real patient data in Git
├── notebooks/                      # Exploratory analysis only
├── tests/
└── README.md
```

The data-processing module should consume documented structured inputs and return documented outputs. It must not silently change clinical meaning or turn missing information into assumed facts.

## 8. Shared contracts — `shared/`

```text
shared/
├── api-contracts/
│   ├── auth/
│   ├── patient/
│   ├── encounter/
│   ├── consent/
│   ├── interview/
│   ├── document/
│   ├── medical-fact/
│   ├── summary/
│   └── handoff/
└── clinical-schema/
    ├── demographics/
    ├── chief-complaint/
    ├── present-illness/
    ├── medical-history/
    ├── medication-history/
    ├── allergy-history/
    ├── family-history/
    └── fhir-mappings/
```

Keep API contracts and field definitions consistent across frontend, Django backend, AI/ML and data-processing modules. Agree on JSON request/response examples before parallel implementation. Clinical fields should be reviewed by qualified clinicians.

## 9. DevOps and cloud infrastructure — `infrastructure/`

**Owner:** Ansh (Cloud Computing). The team already knows Git/GitHub, Docker, Jenkins, Terraform, Ansible and Nagios, so these are the primary DevOps tools.

```text
infrastructure/
│
├── docker/
│   ├── frontend.Dockerfile
│   ├── backend.Dockerfile
│   ├── ai-processing.Dockerfile
│   └── data-processing.Dockerfile
│
├── jenkins/
│   ├── Jenkinsfile
│   └── scripts/
│       ├── build-images.sh
│       ├── run-tests.sh
│       └── deploy.sh
│
├── terraform/
│   ├── environments/
│   │   ├── dev/
│   │   ├── staging/
│   │   └── production/
│   ├── modules/
│   │   ├── networking/
│   │   ├── compute/
│   │   ├── database/
│   │   └── storage/
│   └── README.md
│
├── ansible/
│   ├── inventory/
│   │   ├── development.ini
│   │   └── production.ini
│   ├── playbooks/
│   │   ├── site.yml
│   │   ├── configure-server.yml
│   │   └── deploy-swasthik.yml
│   └── roles/
│       ├── common/
│       ├── docker/
│       ├── nginx/
│       ├── application/
│       └── nagios-client/
│
├── nginx/
│   ├── nginx.conf
│   └── conf.d/
│       └── swasthik.conf
│
├── nagios/
│   ├── nagios.cfg
│   ├── hosts/
│   ├── services/
│   └── commands/
│
├── database/
│   ├── backup/
│   └── restore/
│
└── storage/
    └── minio/
```

### DevOps responsibilities and flow

| Tool | Swasthik use |
|---|---|
| Git + GitHub | Branching, pull requests, code review and version control |
| Docker | Package frontend, Django backend and processing services |
| Docker Compose | Local multi-container environment |
| Jenkins | Main CI/CD pipeline: test, build, publish and deploy |
| Terraform | Provision cloud networking, compute, database and storage resources |
| Ansible | Configure provisioned servers and deploy application containers |
| NGINX | Reverse proxy and HTTPS termination |
| Nagios | Monitor server availability, CPU, memory, disk and service health |

**Pipeline:** GitHub push/merge → Jenkins tests and builds → publish container images → Terraform provisions/updates infrastructure when required → Ansible configures hosts and deploys images → Nagios monitors deployed hosts/services.

Terraform and Ansible have different jobs: Terraform provisions infrastructure; Ansible configures operating systems and application deployment. Jenkins is the primary CI/CD system; avoid duplicating the same deployment pipeline in GitHub Actions.

### Docker Compose networking

Compose creates an application network. Containers connect using service names, not `localhost`:
- Django backend → `db:5432`
- Django/backend worker → `redis:6379` (if enabled)
- Backend → `minio:9000` (if enabled)

Only required ports should be published to the host. PostgreSQL, Redis and object storage should not be exposed publicly.

## 10. Documentation — `docs/`

```text
docs/
├── architecture/
│   ├── system-architecture.md
│   ├── project-structure.md
│   ├── tech-stack.md
│   ├── component-diagram.md
│   ├── data-flow.md
│   ├── patient-workflow.md
│   └── deployment-architecture.md
├── api/
│   ├── endpoint-reference.md
│   └── sample-requests.md
├── research/
│   ├── research-paper/
│   ├── dissertation/
│   ├── literature-review.md
│   └── evaluation-plan.md
├── security/
│   ├── threat-model.md
│   ├── access-control.md
│   ├── consent-lifecycle.md
│   └── data-protection.md
├── devops/
│   ├── ci-cd-pipeline.md
│   ├── terraform-setup.md
│   ├── ansible-deployment.md
│   ├── docker-setup.md
│   └── nagios-monitoring.md
└── user-guides/
    ├── patient-guide.md
    ├── doctor-guide.md
    └── admin-guide.md
```

## 11. Testing — `tests/`

```text
tests/
├── integration/
│   ├── authentication-encounter-flow/
│   ├── consent-access-flow/
│   └── document-summary-flow/
├── end-to-end/
│   ├── patient-journey/
│   └── doctor-review-journey/
├── security/
│   ├── unassigned-doctor-denied/
│   ├── revoked-consent-denied/
│   ├── expired-token-denied/
│   ├── replayed-token-denied/
│   └── audit-access/
└── test-data/
    ├── synthetic-patients/
    ├── synthetic-encounters/
    └── sample-documents/
```

**Testing tools:** Django test framework / Pytest for backend and Python modules; Vitest + React Testing Library for frontend unit/component tests; Playwright for browser end-to-end tests. Add tests for both allowed and denied access.

Critical security tests:
- Encounter ID alone never grants access.
- Unassigned doctors are denied.
- Revoked/expired consent blocks subsequent access.
- Expired or replayed handoff tokens are rejected.
- Every protected access decision is audited.
- Offline sync is idempotent.
- Unverified AI facts cannot enter the confirmed record without doctor review.

Passing software tests does not prove AI accuracy, clinical safety or usability.

## 12. Suggested database entities

| Entity | Purpose |
|---|---|
| `users` | Login identity and role |
| `patients` / `doctors` | Role-specific profiles |
| `appointments` | Appointment details |
| `encounters` | Consultation instance and assigned doctor |
| `consents` | Consent state, notice version, grant/revoke timestamps |
| `interview_sessions` / `interview_answers` | Interview progress and patient answers |
| `documents` / `document_pages` | Uploaded file metadata and page processing state |
| `medical_facts` | Extracted or patient-reported facts, source and review status |
| `summaries` | Draft summary versions |
| `doctor_reviews` | Review and confirmation records |
| `handoff_tokens` | Hashed token metadata, expiry and redemption state |
| `audit_logs` | Access and modification events |
| `sync_events` | Offline event identifiers and processing status |

Preserve provenance for every medical fact: source type, source document/page or interview answer, extraction status and doctor-review status.

## 13. Workflow-to-module mapping

| Workflow | Frontend | Backend | Specialist module |
|---|---|---|---|
| OTP login | `features/authentication/` | `apps/accounts/` | — |
| Appointment and encounter | `features/appointments/` | `apps/appointments/`, `apps/encounters/` | — |
| Consent and access | `features/consent/` | `apps/consent/`, `common/permissions.py` | — |
| Interview | `features/case-taking/` | `apps/interviews/` | AI `interview/`, `speech/` |
| Document upload | `features/document-upload/` | `apps/documents/` | AI `document_ai/` |
| Data cleaning and timeline | `features/medical-history/` | `apps/medical_history/` | `data-processing/` |
| AI draft summary | `features/medical-history/` | `apps/medical_history/` | AI `summary/`, `extraction/` |
| Doctor review | `features/doctor-review/` | `apps/doctor_review/` | AI uncertainty flags |
| QR/BLE handoff | `features/secure-sharing/` | `apps/secure_sharing/` | — |
| Offline sync | `features/offline-sync/` | `apps/offline_sync/` | — |
| FHIR mapping | — | `apps/interoperability/` | — |
| Provision/deploy/monitor | — | — | `infrastructure/` |

## 14. Team ownership

| Member | Specialisation | Main ownership |
|---|---|---|
| Sagar | Full stack | Overall architecture, database/API design, core backend integration and technical coordination |
| Harshit | Full stack | Patient frontend, registration, OTP/consent screens and frontend-backend integration |
| Rudra | Full stack | Interview workflow UI, doctor dashboard and frontend integration |
| Harshita | Data Science | Data cleaning, normalisation, structured history, timeline, data-quality checks and evaluation |
| Ansh | Cloud Computing | Docker, Jenkins, Terraform, Ansible, cloud deployment, NGINX, Nagios, backups and monitoring |
| Jashanpreet | AI/ML | Speech/OCR/LLM experiments, extraction pipeline, uncertainty handling and model evaluation |

All modules should agree on API contracts and data formats before parallel implementation. The Django backend remains responsible for access control and persistence; specialist services return structured outputs through documented interfaces.

## 15. Recommended implementation order

1. **Foundation:** React/Vite app, Django/DRF backend, PostgreSQL, Git workflow and Docker Compose.
2. **Core patient flow:** OTP, patient profile, appointment, encounter and consent.
3. **Access control:** doctor assignment, consent-aware access gate and audit logging.
4. **Interview and doctor UI:** text/touch interview, draft history and doctor review.
5. **Document processing:** secure uploads, OCR, extraction and source references.
6. **AI and data processing:** speech, structured extraction, timeline, uncertainty and evaluation.
7. **DevOps deployment:** Jenkins pipeline, Terraform provisioning, Ansible configuration, NGINX and Nagios.
8. **Advanced features:** offline sync, QR/BLE handoff and FHIR/mock ABDM-HIS adapter.

## 16. Project boundaries

- Swasthik collects and organises pre-consultation history; it is not an autonomous diagnosis system.
- Initial interface scope is Hindi and English.
- AI-generated information remains unverified until reviewed by a doctor.
- Medical-record access requires authentication, appropriate role, doctor assignment and active encounter consent. Encounter IDs and QR codes alone are not credentials.
- FHIR and ABDM/HIS integrations are planned/mock until connected and tested.
- Offline capture does not imply that cloud speech/OCR/LLM processing works without connectivity; deferred processing may occur after reconnection.
- Use synthetic data for development and demos unless an approved clinical-data process exists.
- Do not claim production security, clinical benefit, AI accuracy or user-study results without appropriate evidence.

## 17. Root README checklist

The root `README.md` should contain:
1. Project overview, problem statement and scope.
2. Features and user roles.
3. Architecture and workflow diagrams.
4. Technology stack, marking proposed versus implemented components.
5. Prerequisites and local setup.
6. `.env.example` configuration.
7. Docker Compose startup and database migration commands.
8. How to run frontend, backend and specialist services.
9. Jenkins, Terraform and Ansible deployment overview.
10. Test commands and current test status.
11. API documentation.
12. Security and synthetic-data warning.
13. Team responsibilities, roadmap and known limitations.

---

**Final recommendation:** First deliver a working vertical slice: patient OTP → encounter → consent → text-based history → doctor assignment/authorisation check → doctor review. Then add OCR, speech, LLM processing, data-science enhancements, offline sync and FHIR incrementally. Keep the folder structure aligned with modules that are actually being developed; avoid creating empty layers just to make the repository look large.