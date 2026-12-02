# Swasthik — System Architecture

## 1. Purpose

Swasthik is an AI-assisted patient case-taking and medical-history sharing system designed for government hospital OPDs in India.

It helps patients submit their medical history before consultation, digitises relevant information from previous medical documents, and presents an organised summary to the assigned doctor.

**Swasthik supports clinical decision-making; it does not diagnose patients or replace doctors.** AI-generated information must be reviewed and confirmed by a doctor before becoming part of the confirmed clinical record.

Initial patient-facing language support: **Hindi and English**.

## 2. Architecture Overview

The system is organised into four main application areas:

1. **Patient frontend** — registration, login, consent, interview, document upload and history review.
2. **Backend API** — authentication, users, hospitals, appointments, encounters, consent, access control, records and audit logs.
3. **AI and data-processing services** — proposed speech processing, OCR, information extraction, summarisation, timeline generation and data-quality checks.
4. **Doctor frontend** — assigned encounters, patient history, AI-generated summaries, editing and confirmation.

PostgreSQL stores structured application data. Medical files are stored in private object storage. The backend controls access to both.

## 3. High-Level System Flow

```text
Patient
  |
  v
React + Vite Frontend
  |
  v
Django REST Framework API
  |
  +------ Authentication and Role Management
  +------ Hospital, Doctor and Patient Management
  +------ Appointment and Encounter Management
  +------ Consent and Access-Control Checks
  +------ Interview and Medical-History Management
  +------ Document Metadata and Secure Sharing
  +------ Audit Logging
  |
  +--------------------+
  |                    |
  v                    v
PostgreSQL        Private Object Storage
                       |
                       v
                Medical Documents

Django Backend
  |
  v
AI Processing Service (proposed)
  |
  +------ Speech-to-Text / Text-to-Speech
  +------ OCR
  +------ Medical Information Extraction
  +------ Summary and Timeline Generation
  +------ Confidence and Uncertainty Flags
  |
  v
Structured results returned to Backend
  |
  v
Doctor Dashboard
  |
  v
Doctor reviews, edits and confirms
  |
  v
Confirmed clinical record
```

## 4. Main Components

### 4.1 Frontend

**Technology:** React, Vite, TypeScript, Tailwind CSS, React Router, Axios and TanStack Query.

The frontend provides role-specific interfaces through one application:

- **Patient:** sign-up, mobile OTP login, consent, interview, document upload and medical-history view.
- **Doctor:** assigned patient encounters, history timeline, extracted information, review and confirmation.
- **Hospital Admin:** doctor account creation, department/OPD assignment and hospital-level management.
- **Platform Admin:** hospital provisioning and platform-level administration.

The frontend is not a security boundary. All permissions must be enforced by the backend.

### 4.2 Backend API

**Technology:** Python, Django, Django REST Framework and Django ORM.

The backend is the central authority for application rules and data access. It manages:

- User authentication and role-based permissions.
- Hospital and doctor account provisioning.
- Patient profiles and appointments.
- Encounter creation and doctor assignment.
- Consent granting and revocation.
- Interview answers and medical-history records.
- Document metadata and controlled file access.
- AI-processing requests and result storage.
- Doctor review and confirmation.
- Audit events and offline-sync handling, where implemented.

Use Django ORM and Django migrations for database operations. FastAPI, SQLAlchemy and Alembic are not part of the selected backend stack.

### 4.3 AI Processing Service

**Status: Proposed; not yet integrated.**

This service is responsible for AI/ML tasks and should communicate with the backend through authenticated internal APIs.

Planned capabilities:

- Hindi and English speech recognition and, where needed, speech synthesis.
- OCR for uploaded prescriptions and medical reports.
- Extraction of relevant medical facts from text and documents.
- Structured history and timeline generation.
- Draft summaries and suggested follow-up questions.
- Confidence indicators, missing-information flags and uncertainty handling.

AI output must remain identifiable as machine-generated. It must not silently overwrite patient-provided information or confirmed clinical records. The doctor must review and confirm it.

Potential speech and OCR providers should be evaluated before final selection. No provider or model should be treated as validated until tested on representative data.

### 4.4 Data Processing Service

**Status: Planned.**

A separate Python module/service may handle:

- Data cleaning and normalisation.
- Medical terminology and value standardisation.
- Timeline preparation.
- Missing-data and consistency checks.
- Synthetic-data generation and evaluation.

It should not independently grant access to patient records. Access remains controlled by the backend.

### 4.5 Database

**Technology:** PostgreSQL with Django ORM.

The database stores structured application data, including:

- Users, roles and hospital relationships.
- Patient and doctor profiles.
- Appointments and encounters.
- Doctor assignments.
- Consent records and consent status.
- Interview sessions and answers.
- Document metadata.
- Extracted medical facts and summaries.
- Doctor reviews and confirmation status.
- Secure-sharing token metadata.
- Audit logs and synchronisation events.

Use internal UUID primary keys for database relationships. Human-readable numeric IDs may be displayed to users, but they are not authentication credentials and must not grant access.

### 4.6 File Storage

**Technology:** MinIO for local development; S3-compatible private object storage for deployment.

- Store uploaded prescriptions and reports as files in private storage.
- Store file metadata and ownership relationships in PostgreSQL.
- Do not expose permanent public file URLs.
- Provide access only after backend authorisation, using controlled downloads or short-lived signed URLs.
- Validate file type and size, and scan uploads where suitable tooling is available.

### 4.7 Supporting Infrastructure

- **Docker and Docker Compose:** consistent development and service packaging.
- **Jenkins:** primary CI/CD pipeline.
- **Terraform:** infrastructure provisioning.
- **Ansible:** server configuration and deployment.
- **NGINX:** reverse proxy and HTTPS termination.
- **Nagios:** host and service monitoring.
- **Redis/Celery:** optional; introduce when caching, rate limiting or background processing requires them.

Within Docker Compose, services should communicate using service names (for example, `db` or `backend`) rather than `localhost`. Databases, Redis and object storage should not be publicly exposed.

## 5. Authentication and Access Control

Swasthik has four roles:

| Role | Account creation | Main scope |
|---|---|---|
| Platform Admin | Privileged provisioning | Platform-wide hospital management |
| Hospital Admin | Created by Platform Admin | One assigned hospital |
| Doctor | Created by Hospital Admin | Assigned hospital and authorised encounters |
| Patient | Self-registration | Own profile and records |

There is one login page. The backend identifies the account, verifies the appropriate authentication method and retrieves the role from the database. The frontend then displays the relevant dashboard.

- Patients authenticate using their registered mobile number and OTP.
- Doctors use their provisioned Doctor ID and password, with optional Google login linked to the existing account.
- Hospital Admins and Platform Admins use provisioned IDs and passwords.
- Patient-facing IDs are generated by the system; patients do not need them to log in.
- Internal UUIDs remain hidden from normal users.

**Patient-record access must not depend on role alone.** For a doctor to access an encounter, the backend must verify authentication, doctor role, hospital relationship, assignment to that encounter and valid patient consent. These checks must be performed on every protected request.

QR/BLE handoff, if implemented, must use a short-lived, single-use reference token. The token must not contain medical information and must not bypass the normal server-side access checks.

See `access-control.md` for the detailed role and permission rules.

## 6. Core Patient-to-Doctor Workflow

1. Patient registers or logs in using their registered mobile number and OTP.
2. An appointment is created or selected, and the encounter is associated with the relevant hospital and doctor.
3. The patient is shown the purpose and scope of data sharing and provides consent for that encounter.
4. The patient submits history through the Hindi/English interview interface using available text, touch or voice input.
5. The patient uploads previous prescriptions and reports.
6. The backend stores submitted answers and document metadata. Files are stored privately.
7. Proposed AI services process speech and documents, extract facts and prepare a draft summary and timeline.
8. The backend checks the doctor assignment and active consent before providing encounter information.
9. The assigned doctor reviews the patient-provided information and AI-generated output, corrects errors and confirms the record.
10. Only doctor-confirmed information is treated as a confirmed clinical record. Access and important changes are audit-logged.

If AI services are unavailable, the system should preserve submitted information and allow the workflow to continue through manual review where feasible.

## 7. Security and Privacy Principles

- Enforce least privilege and server-side authorisation.
- Separate hospital data and prevent cross-hospital access.
- Require encounter-specific assignment and valid consent for doctor access.
- Support consent revocation and re-check consent on every protected request.
- Use HTTPS in deployed environments and encrypt sensitive data at rest where supported.
- Hash passwords using a strong password-hashing algorithm; never store plaintext passwords or OTPs.
- Apply OTP expiry, attempt limits and login/API rate limiting.
- Keep secrets out of source control and use environment-specific configuration.
- Maintain audit logs for authentication, access, consent, account administration and record changes.
- Restrict file storage and validate uploaded documents.
- Do not treat a QR code, patient ID or doctor ID as proof of authorisation.

See `threat-model.md` for threat analysis and mitigations.

## 8. Deployment and CI/CD

Planned deployment workflow:

```text
Developer Push / Pull Request
          |
          v
        GitHub
          |
          v
        Jenkins
          |
          +---- Run tests and quality checks
          +---- Build container images
          +---- Publish images
          |
          v
       Terraform
  (provision infrastructure)
          |
          v
        Ansible
  (configure and deploy)
          |
          v
        Docker Services
          |
          v
        NGINX / HTTPS
          |
          v
      Swasthik Application

Nagios monitors configured hosts and services.
```

Terraform provisions infrastructure; Ansible configures it and deploys the application. Jenkins is the primary CI/CD system. This workflow is the intended design and should only be described as implemented after deployment and verification.

## 9. Current Implementation Status and Boundaries

The architecture is the target design and will be implemented incrementally.

- The selected frontend and Django backend stack form the planned application foundation.
- AI speech, OCR, extraction and summarisation are proposed capabilities until integrated and evaluated.
- Offline synchronisation, QR/BLE handoff and FHIR/ABDM interoperability are planned features; do not claim production integration before it exists.
- Use synthetic or appropriately de-identified data during development and testing.
- Do not claim clinical accuracy, improved patient outcomes or production-grade security without suitable validation.

## 10. Recommended Implementation Order

1. Set up the repository, React frontend, Django API, PostgreSQL and Docker Compose.
2. Implement the four roles, account provisioning, patient OTP login and server-side permissions.
3. Implement hospitals, doctors, appointments, encounters, consent and doctor assignment.
4. Build the patient text-based history submission and doctor review workflow.
5. Add private document upload and metadata management.
6. Integrate and evaluate OCR, speech and information extraction independently.
7. Add summaries, timelines, uncertainty indicators and doctor confirmation.
8. Implement deployment automation, monitoring, backups and security testing.
9. Add offline support and interoperability adapters incrementally.

## 11. Key Architecture Decision

Start with a **modular Django backend and a separate AI-processing service**, rather than splitting every feature into an independent microservice. This keeps development and deployment manageable for the team while allowing AI workloads to evolve separately.

The first complete vertical slice should be:

**Patient OTP login → encounter → consent → text-based history → doctor assignment and access check → doctor review and confirmation.**

Once this flow works securely, add document processing, speech and other advanced capabilities.