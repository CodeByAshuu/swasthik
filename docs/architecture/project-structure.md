# Swasthik --- Detailed Project Folder Structure

**Project title:** Swasthik: AI-Assisted Patient Case-Taking and Secure
Medical History Management System for Government Hospital OPDs in India

> **Status note:** This is a proposed, implementation-ready monorepo
> structure based on the Swasthik research paper and its planned
> technology stack. It is not a claim that every folder or module
> already exists or has been implemented. The paper places the project
> at TRL 2: the deterministic control logic has a reference
> implementation, while the frontend, database deployment, AI services,
> speech integration, OCR integration, and production infrastructure
> remain proposed.

## 1. Recommended top-level structure

``` text
swasthik/
│
├── apps/
│   └── web/                         # React/Next.js + TypeScript frontend
│
├── backend/
│   └── api/                         # Python + FastAPI backend
│
├── services/
│   └── ai-processing/               # Proposed AI, speech and document pipeline
│
├── shared/
│   ├── contracts/                   # Shared API schemas and data contracts
│   └── clinical-schema/             # Common medical-history domain definitions
│
├── infrastructure/
│   ├── docker/                      # Container configuration
│   ├── database/                    # Database setup and migrations support
│   ├── monitoring/                  # Proposed health checks and monitoring
│   └── deployment/                  # Deployment configuration
│
├── docs/
│   ├── architecture/                # Architecture diagrams and design notes
│   ├── api/                         # API documentation and examples
│   ├── research/                    # Research paper and dissertation material
│   ├── security/                    # Threat model and security design
│   └── user-guides/                 # Patient, doctor and admin guides
│
├── tests/
│   ├── integration/                 # Cross-module tests
│   ├── end-to-end/                  # Complete user-flow tests
│   ├── security/                    # Access-control and security tests
│   └── test-data/                   # Synthetic test data only
│
├── scripts/                         # Development and maintenance scripts
│
├── .github/
│   └── workflows/                   # CI workflows
│
├── .env.example                     # Names of required environment variables
├── .gitignore
├── .dockerignore
├── docker-compose.yml               # Local development orchestration
├── Makefile                         # Common development commands
├── README.md
└── LICENSE
```

## 2. Frontend --- `apps/web/`

The frontend provides the patient-facing experience and the doctor/admin
interfaces. A single React or Next.js application can use role-based
routing and layouts, avoiding unnecessary duplication.

``` text
apps/web/
│
├── public/
│   ├── images/
│   ├── icons/
│   └── locales/
│       ├── en/
│       │   └── common.json           # English UI strings
│       └── hi/
│           └── common.json           # Hindi UI strings
│
├── src/
│   │
│   ├── app/                          # Next.js routes (if Next.js is selected)
│   │   ├── (public)/
│   │   │   ├── login/
│   │   │   └── page.tsx
│   │   │
│   │   ├── patient/
│   │   │   ├── dashboard/
│   │   │   ├── appointment/
│   │   │   ├── consent/
│   │   │   ├── interview/
│   │   │   ├── documents/
│   │   │   ├── history/
│   │   │   └── handoff/
│   │   │
│   │   ├── doctor/
│   │   │   ├── dashboard/
│   │   │   ├── encounters/
│   │   │   ├── encounters/[encounterId]/
│   │   │   └── review/
│   │   │
│   │   ├── admin/
│   │   │   ├── dashboard/
│   │   │   ├── patients/
│   │   │   ├── doctors/
│   │   │   └── encounters/
│   │   │
│   │   ├── layout.tsx
│   │   └── globals.css
│   │
│   ├── components/
│   │   ├── common/
│   │   │   ├── Header.tsx
│   │   │   ├── Footer.tsx
│   │   │   ├── LanguageSelector.tsx
│   │   │   ├── LoadingSpinner.tsx
│   │   │   └── ErrorMessage.tsx
│   │   │
│   │   ├── forms/
│   │   │   ├── PhoneNumberForm.tsx
│   │   │   ├── OtpForm.tsx
│   │   │   └── ConsentForm.tsx
│   │   │
│   │   ├── patient/
│   │   │   ├── PatientProfile.tsx
│   │   │   ├── AppointmentCard.tsx
│   │   │   ├── InterviewQuestion.tsx
│   │   │   ├── VoiceRecorder.tsx
│   │   │   ├── TouchInput.tsx
│   │   │   ├── DocumentUploader.tsx
│   │   │   └── InterviewProgress.tsx
│   │   │
│   │   ├── doctor/
│   │   │   ├── EncounterList.tsx
│   │   │   ├── PatientSummary.tsx
│   │   │   ├── MedicalTimeline.tsx
│   │   │   ├── ConfidenceIndicator.tsx
│   │   │   ├── RedFlagList.tsx
│   │   │   ├── FactEditor.tsx
│   │   │   └── ConfirmationPanel.tsx
│   │   │
│   │   └── admin/
│   │       ├── DoctorManagement.tsx
│   │       └── EncounterManagement.tsx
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
│   │   ├── api-client.ts             # Common HTTP client
│   │   ├── auth-service.ts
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
│   ├── lib/
│   │   ├── validators/
│   │   ├── constants/
│   │   └── formatters/
│   │
│   ├── store/                        # Shared client state, if needed
│   ├── types/
│   └── middleware.ts                 # Route-level session checks only
│
├── tests/
│   ├── components/
│   └── features/
│
├── package.json
├── tsconfig.json
└── README.md
```

### Frontend module responsibilities

-   **Authentication:** patient/doctor/admin sign-in screens and OTP
    flow.
-   **Patient registration:** basic profile and appointment/encounter
    details.
-   **Consent:** clear Hindi/English notice, grant consent and request
    revocation.
-   **Case-taking:** interview questions, text/touch input, and
    voice-capture interface.
-   **Document upload:** capture or upload prescription/report pages.
-   **Medical history:** display the patient's collected history and
    timeline.
-   **Doctor review:** display extracted facts, uncertainty indicators
    and red flags; allow edit, reject and confirm actions.
-   **Secure sharing:** QR/BLE handoff user interface. The token is only
    a pointer; it must never bypass backend authorisation.
-   **Offline sync:** queue supported patient-side inputs for later
    synchronisation.

The initial user interface scope is **Hindi and English**. Do not add
claims of support for all Indian languages unless the scope is formally
expanded and evaluated.

## 3. Backend --- `backend/api/`

The FastAPI backend is responsible for authentication, encounters,
consent, authorisation, record management, audit logging and API
coordination. The backend must enforce access rules; hiding a page or
button in the frontend is not security.

``` text
backend/api/
│
├── app/
│   ├── main.py                       # FastAPI application entry point
│   ├── config.py                     # Environment-based configuration
│   ├── dependencies.py               # Shared FastAPI dependencies
│   │
│   ├── api/
│   │   ├── router.py                 # Registers all route groups
│   │   └── v1/
│   │       ├── auth.py
│   │       ├── patients.py
│   │       ├── doctors.py
│   │       ├── encounters.py
│   │       ├── consent.py
│   │       ├── interview.py
│   │       ├── documents.py
│   │       ├── summaries.py
│   │       ├── facts.py
│   │       ├── handoff.py
│   │       ├── sync.py
│   │       ├── audit.py
│   │       └── health.py
│   │
│   ├── core/
│   │   ├── security.py               # JWT/password/token helpers
│   │   ├── permissions.py            # Role and permission definitions
│   │   ├── access_gate.py            # Assignment + active-consent check
│   │   ├── exceptions.py
│   │   └── logging.py
│   │
│   ├── models/
│   │   ├── user.py
│   │   ├── patient.py
│   │   ├── doctor.py
│   │   ├── encounter.py
│   │   ├── consent.py
│   │   ├── interview.py
│   │   ├── document.py
│   │   ├── medical_fact.py
│   │   ├── summary.py
│   │   ├── handoff_token.py
│   │   └── audit_entry.py
│   │
│   ├── schemas/
│   │   ├── auth.py
│   │   ├── patient.py
│   │   ├── encounter.py
│   │   ├── consent.py
│   │   ├── interview.py
│   │   ├── document.py
│   │   ├── medical_fact.py
│   │   ├── summary.py
│   │   ├── handoff.py
│   │   └── audit.py
│   │
│   ├── services/
│   │   ├── auth_service.py
│   │   ├── patient_service.py
│   │   ├── encounter_service.py
│   │   ├── consent_service.py
│   │   ├── access_service.py
│   │   ├── interview_service.py
│   │   ├── document_service.py
│   │   ├── history_service.py
│   │   ├── summary_service.py
│   │   ├── handoff_service.py
│   │   ├── audit_service.py
│   │   └── sync_service.py
│   │
│   ├── repositories/
│   │   ├── user_repository.py
│   │   ├── encounter_repository.py
│   │   ├── consent_repository.py
│   │   ├── document_repository.py
│   │   ├── fact_repository.py
│   │   └── audit_repository.py
│   │
│   ├── integrations/
│   │   ├── otp_provider/
│   │   ├── object_storage/
│   │   ├── ai_processing/
│   │   └── fhir/
│   │       ├── mapper.py
│   │       ├── resources.py
│   │       └── mock_abdm_adapter.py
│   │
│   ├── workflows/
│   │   ├── encounter_workflow.py
│   │   ├── consent_workflow.py
│   │   └── confirmation_workflow.py
│   │
│   └── utils/
│       ├── datetime_utils.py
│       ├── id_generator.py
│       └── file_validation.py
│
├── migrations/                       # Database schema migrations
├── tests/
│   ├── unit/
│   ├── api/
│   ├── access_control/
│   └── workflows/
│
├── requirements.txt
├── pyproject.toml
├── alembic.ini
└── README.md
```

### Important backend responsibilities

1.  **Authentication:** OTP verification and short-lived JWT issuance.
2.  **Encounter management:** create an encounter and associate it with
    the patient and assigned doctor.
3.  **Consent management:** store consent state, notice version,
    timestamps and revocation.
4.  **Access gate:** permit a doctor to read an encounter only when the
    doctor is assigned and consent is active at the time of access.
5.  **Fact management:** store extracted facts with source, status and
    confidence-related metadata.
6.  **Doctor confirmation:** only facts marked edited or confirmed may
    enter the final clinical record.
7.  **Audit logging:** record access decisions and relevant actions;
    protect the audit chain against undetected modification.
8.  **Handoff tokens:** issue short-lived, single-use pointer tokens.
    Re-check authorisation when redeemed.
9.  **Offline synchronisation:** accept queued events idempotently and
    apply version/order checks.
10. **FHIR adapter:** map confirmed data to HL7 FHIR R4 resources.
    ABDM/HIS connectivity remains a proposed/mock integration until
    actually connected and tested.

### Proposed API route groups

  --------------------------------------------------------------------------
  Route                                  Purpose
  -------------------------------------- -----------------------------------
  `POST /auth/otp/request`               Request an OTP

  `POST /auth/otp/verify`                Verify OTP and issue a session
                                         token

  `POST /encounters`                     Create an encounter

  `POST /encounters/{id}/consent`        Grant encounter consent

  `DELETE /encounters/{id}/consent`      Revoke consent

  `POST /encounters/{id}/turns`          Submit an interview answer and
                                         obtain the next question

  `POST /encounters/{id}/documents`      Upload a document page

  `GET /encounters/{id}/summary`         Retrieve summary after server-side
                                         access checks

  `PATCH /encounters/{id}/facts/{fid}`   Edit a fact

  `POST /encounters/{id}/confirm`        Confirm/reject facts or finalise
                                         review

  `POST /handoff/tokens`                 Create a pointer-only handoff token

  `POST /handoff/redeem`                 Redeem token after full
                                         authorisation checks

  `POST /sync/events`                    Synchronise queued offline events

  `GET /audit?encounter={id}`            Retrieve an authorised access trail
  --------------------------------------------------------------------------

These are proposed service interfaces from the paper, not evidence that
the endpoints are already deployed.

## 4. AI and document-processing service --- `services/ai-processing/`

This is a separate logical service so speech, OCR and language-model
processing can evolve without mixing them with the backend's security
responsibilities.

``` text
services/ai-processing/
│
├── app/
│   ├── main.py
│   ├── config.py
│   │
│   ├── interview/
│   │   ├── question_controller.py     # Controls interview progression
│   │   ├── state_machine.py           # Enforces required history domains
│   │   ├── question_phraser.py        # LLM phrasing adapter
│   │   ├── domain_coverage.py         # Tracks answered/missing domains
│   │   └── readback.py                # Reads answers back for confirmation
│   │
│   ├── speech/
│   │   ├── speech_to_text.py
│   │   ├── text_to_speech.py
│   │   ├── language_detection.py
│   │   └── providers/
│   │       ├── bhashini_provider.py
│   │       └── ai4bharat_provider.py
│   │
│   ├── document_ai/
│   │   ├── image_preprocessing.py
│   │   ├── ocr_engine.py
│   │   ├── text_extraction.py
│   │   ├── field_extraction.py
│   │   ├── source_region_linking.py
│   │   └── document_classifier.py
│   │
│   ├── medical_history/
│   │   ├── fact_normalizer.py
│   │   ├── timeline_builder.py
│   │   ├── summary_generator.py
│   │   └── source_linker.py
│   │
│   ├── verification/
│   │   ├── confidence_scoring.py
│   │   ├── calibration.py
│   │   ├── missing_information.py
│   │   ├── red_flag_rules.py
│   │   ├── high_risk_validator.py
│   │   └── confirmation_rules.py
│   │
│   ├── prompts/
│   │   ├── interview_prompts/
│   │   ├── extraction_prompts/
│   │   └── summary_prompts/
│   │
│   └── schemas/
│       ├── extracted_fact.py
│       ├── document_result.py
│       └── summary_result.py
│
├── tests/
│   ├── interview/
│   ├── speech/
│   ├── document_ai/
│   └── verification/
│
├── requirements.txt
└── README.md
```

### AI pipeline responsibilities

-   **Interview controller:** maintain a structured interview and ensure
    required history domains are covered. The finite-state machine
    controls coverage; the language model should only help phrase
    questions.
-   **Speech processing:** convert Hindi/English speech to text and
    provide spoken prompts where supported.
-   **Document OCR:** preprocess uploaded pages, recognise text and
    extract relevant medical fields.
-   **Source linking:** retain which document/page/region supports an
    extracted fact.
-   **Timeline generation:** arrange history facts chronologically where
    dates are available.
-   **Summary generation:** produce a structured draft for doctor
    review.
-   **Confidence and verification:** flag uncertain, missing,
    contradictory or high-risk facts. Do not silently treat a model
    score as clinical certainty.
-   **Doctor confirmation:** AI output remains a draft. The doctor must
    review and confirm or edit facts before they become part of the
    final clinical record.

**Implementation warning:** The research paper describes these AI
modules as proposed/not integrated. Provider adapter files and tests in
this structure are planned placeholders until actual services are
connected and evaluated.

## 5. Shared contracts --- `shared/`

Shared definitions reduce inconsistencies between the frontend, backend
and AI service.

``` text
shared/
│
├── contracts/
│   ├── auth/
│   ├── patient/
│   ├── encounter/
│   ├── consent/
│   ├── interview/
│   ├── document/
│   ├── medical-fact/
│   ├── summary/
│   ├── handoff/
│   └── audit/
│
└── clinical-schema/
    ├── history-domains/
    │   ├── demographics
    │   ├── chief-complaint
    │   ├── history-of-present-illness
    │   ├── past-medical-history
    │   ├── medication-history
    │   ├── allergy-history
    │   ├── family-history
    │   └── relevant-social-history
    ├── fact-status/
    └── fhir-mappings/
```

The exact clinical fields and conditional domains should be reviewed
with qualified clinicians. The schema should distinguish mandatory,
conditional and optional domains rather than asking every patient every
question.

## 6. Infrastructure --- `infrastructure/`

``` text
infrastructure/
│
├── docker/
│   ├── frontend.Dockerfile
│   ├── backend.Dockerfile
│   └── ai-service.Dockerfile
│
├── database/
│   ├── init/
│   └── seeds/
│       └── synthetic_demo_data.sql
│
├── monitoring/
│   ├── healthchecks/
│   └── dashboards/
│
└── deployment/
    ├── development/
    ├── staging/
    └── production/
```

Use environment variables for credentials and service configuration.
Never commit real OTP credentials, JWT secrets, database passwords,
patient documents, or real patient records. Use synthetic data for
development and demonstrations.

## 7. Documentation --- `docs/`

``` text
docs/
│
├── architecture/
│   ├── system-architecture.md
│   ├── component-diagram.md
│   ├── data-flow.md
│   ├── patient-workflow.md
│   └── deployment-architecture.md
│
├── api/
│   ├── endpoint-reference.md
│   └── sample-requests.md
│
├── research/
│   ├── research-paper/
│   ├── dissertation/
│   ├── literature-review.md
│   └── evaluation-plan.md
│
├── security/
│   ├── threat-model.md
│   ├── access-control.md
│   ├── consent-lifecycle.md
│   ├── audit-logging.md
│   └── data-protection.md
│
└── user-guides/
    ├── patient-guide.md
    ├── doctor-guide.md
    └── admin-guide.md
```

## 8. Testing strategy --- `tests/`

``` text
tests/
│
├── integration/
│   ├── auth-encounter-flow.test
│   ├── consent-access-flow.test
│   └── document-summary-flow.test
│
├── end-to-end/
│   ├── patient-journey.test
│   └── doctor-review-journey.test
│
├── security/
│   ├── unassigned-doctor-denied.test
│   ├── revoked-consent-denied.test
│   ├── expired-token-denied.test
│   ├── replayed-token-denied.test
│   └── audit-tampering.test
│
└── test-data/
    ├── synthetic-patients/
    ├── synthetic-encounters/
    └── sample-documents/
```

Test cases should cover both permitted and denied actions. In
particular:

-   An Encounter ID alone must never grant access.
-   A doctor who is not assigned to the encounter must be denied.
-   Revoked or expired consent must block future reads.
-   A QR/BLE token must be short-lived and single-use, and must not
    contain medical data.
-   Every access decision should be audited.
-   Offline events should synchronise idempotently.
-   Uncertain or high-risk facts must not be auto-confirmed.
-   AI/OCR quality requires separate evaluation; passing backend logic
    tests does not prove AI accuracy or clinical safety.

## 9. Suggested database entities

The following are logical entities; the final relational schema should
be normalised and reviewed before implementation.

  -----------------------------------------------------------------------
  Entity/table                        Purpose
  ----------------------------------- -----------------------------------
  `users`                             Login identity and role

  `patients`                          Patient profile

  `doctors`                           Doctor profile

  `encounters`                        Consultation instance and assigned
                                      doctor

  `consents`                          Consent state, notice version,
                                      grant/revoke timestamps

  `interview_sessions`                Interview progress and language

  `interview_answers`                 Patient-provided answers

  `documents`                         Uploaded prescription/report
                                      metadata

  `document_pages`                    Individual uploaded pages and
                                      processing status

  `medical_facts`                     Extracted or patient-reported facts
                                      with source and review status

  `summaries`                         Generated draft summaries and
                                      versions

  `handoff_tokens`                    Hashed token metadata, expiry and
                                      redemption state

  `audit_logs`                        Access and modification events

  `sync_events`                       Offline event identifiers and
                                      processing status
  -----------------------------------------------------------------------

Medical facts should preserve provenance: whether a fact came from a
patient answer, an uploaded document or another source; which source
supports it; and whether it is pending, edited, confirmed or rejected.

## 10. How the main workflow maps to folders

  -------------------------------------------------------------------------------------------------------
  Workflow step           Main frontend area           Main backend area            AI/service area
  ----------------------- ---------------------------- ---------------------------- ---------------------
  Patient OTP login       `features/authentication`    `api/v1/auth.py`,            ---
                                                       `services/auth_service.py`   

  Appointment/encounter   `features/appointments`      `encounter_service.py`       ---

  Consent                 `features/consent`           `consent_service.py`,        ---
                                                       `access_gate.py`             

  Hindi/English interview `features/case-taking`       `interview_service.py`       `interview/`,
                                                                                    `speech/`

  Prescription/report     `features/document-upload`   `document_service.py`        `document_ai/`
  upload                                                                            

  Timeline and summary    `features/medical-history`   `history_service.py`,        `medical_history/`,
                                                       `summary_service.py`         `verification/`

  Doctor review           `features/doctor-review`     `facts.py`, `summaries.py`   Confidence and
                                                                                    red-flag output

  QR/BLE handoff          `features/secure-sharing`    `handoff_service.py`,        ---
                                                       `access_gate.py`             

  Offline capture/sync    `features/offline-sync`      `sync_service.py`            ---

  FHIR exchange           ---                          `integrations/fhir/`         ---
  -------------------------------------------------------------------------------------------------------

## 11. Recommended implementation order

The research paper's roadmap can be translated into the following
development sequence:

1.  **Foundation and backend control logic:** authentication interfaces,
    roles, encounters, consent lifecycle, server-side access gate and
    audit trail.
2.  **Patient interface and interview workflow:** Hindi/English UI,
    touch/text capture, interview state and progress tracking. Add
    speech/LLM providers only when ready to integrate and test them.
3.  **Document module:** secure upload, image preprocessing, OCR,
    extraction and source-region linking.
4.  **Verification and doctor dashboard:** confidence/uncertainty
    handling, missing-domain checks, red-flag rules, fact editing and
    mandatory confirmation.
5.  **Offline-first behaviour and sharing:** encrypted local capture,
    idempotent sync queue and pointer-only QR/BLE tokens.
6.  **Interoperability and evaluation:** FHIR R4 mapping, mock ABDM/HIS
    adapter, component testing and a properly approved simulated-patient
    evaluation.

## 12. Important project boundaries

-   Swasthik is a **patient case-taking and medical-history organisation
    system**, not an autonomous diagnosis system.
-   The initial language scope is Hindi and English.
-   AI-generated summaries are drafts for clinician review, not final
    clinical decisions.
-   Access depends on both doctor assignment and active patient consent.
    An Encounter ID or QR code is not an access credential.
-   FHIR mapping and mock ABDM/HIS adapters are planned; do not describe
    them as live integrations until implemented and tested.
-   Offline capture does not mean that cloud-based speech recognition,
    OCR or LLM processing works without connectivity. The paper
    describes deferred processing after reconnection for those
    components.
-   The project should use synthetic data during development and
    demonstration unless an approved, compliant clinical-data process is
    established.
-   Passing deterministic control-logic tests does not establish
    production security, AI accuracy, usability or clinical benefit.

## 13. Root README checklist

The root `README.md` should include:

1.  Project overview and problem statement.
2.  Scope and limitations.
3.  Main features and user roles.
4.  Architecture diagram.
5.  Technology stack, clearly marking planned versus implemented items.
6.  Prerequisites and local setup instructions.
7.  Environment variable setup using `.env.example`.
8.  Database setup and migration commands.
9.  How to run frontend, backend and AI service separately.
10. Test commands and current test status.
11. API documentation location.
12. Security and synthetic-data warning.
13. Team member responsibilities.
14. Roadmap and known limitations.

------------------------------------------------------------------------

**Final note:** Start with the smallest working vertical slice: patient
login → encounter → consent → structured text interview → doctor access
gate → doctor review. Add OCR, speech, LLM processing, offline
synchronisation and FHIR integration incrementally. This keeps the
project testable and prevents the folder structure from becoming a
collection of empty modules.
