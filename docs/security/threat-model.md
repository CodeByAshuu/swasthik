# Swasthik — Threat Model

## 1. Purpose and scope

This document identifies security threats to Swasthik and defines practical controls to reduce their likelihood and impact.

Swasthik is a proposed patient case-taking and medical-history sharing system for Indian hospital OPDs. It handles patient profiles, medical histories, uploaded reports, consent records, encounters and staff accounts.

The threat model covers the planned web application, backend APIs, database, document storage, authentication, AI-processing integrations and deployment infrastructure. It is a design-time assessment, not evidence that the controls have already been implemented or independently tested.

## 2. Security objectives

Swasthik must protect:

- **Confidentiality:** Only authorised users can view patient information.
- **Integrity:** Patient records, consent and clinical summaries cannot be changed without authorisation; changes are traceable.
- **Availability:** Patients and authorised hospital staff can use the system when needed.
- **Authenticity:** Users and connected services must prove their identity.
- **Accountability:** Sensitive actions must be recorded in audit logs.
- **Patient control:** Consent must be specific to an encounter and revocable.

## 3. System components and trust boundaries

Main components:

1. **Patient frontend:** Registration, OTP login, consent, history submission and document upload.
2. **Doctor frontend:** Assigned encounter list, patient-history review and confirmation.
3. **Hospital/Admin interface:** Hospital and staff-account management.
4. **Backend API:** Authentication, RBAC, hospital scoping, encounter assignment, consent checks and audit logging.
5. **Database:** Accounts, hospital relationships, encounters, consent, extracted facts and audit metadata.
6. **Private document storage:** Uploaded prescriptions, reports and other medical files.
7. **AI/data-processing services:** Proposed speech recognition, OCR, extraction, summarisation and data processing.
8. **External services:** OTP/SMS provider, optional Google identity provider and future interoperability endpoints.

Trust boundaries exist between user devices and the backend, the backend and database/storage, the backend and AI services, and Swasthik and external providers. Treat all data crossing these boundaries as untrusted until validated.

## 4. Assets to protect

| Asset | Security concern |
|---|---|
| Patient identity and contact details | Privacy and identity theft |
| Medical history, prescriptions and reports | Highly sensitive disclosure or alteration |
| Doctor/Admin credentials and sessions | Account takeover |
| Hospital and doctor relationships | Cross-hospital or unauthorised access |
| Encounter assignments | Incorrect patient-record access |
| Consent and revocation records | Access without valid patient permission |
| AI-generated facts and summaries | Incorrect or maliciously manipulated information |
| Audit logs | Deletion, alteration or unauthorised viewing |
| API keys, signing keys and database credentials | System compromise |
| Backups and stored documents | Data leakage or loss |

## 5. Threat actors

- **Unauthorised external user:** Attempts to access accounts or data without permission.
- **Malicious or compromised patient account:** Attempts to access another patient's records or manipulate submissions.
- **Compromised staff account:** Uses a legitimate account beyond its authorised scope.
- **Malicious insider:** Abuses legitimate access to view, copy or alter information.
- **Compromised third-party service:** OTP, Google sign-in, AI provider or other integration is breached or behaves unexpectedly.
- **Automated attacker:** Uses scripts or bots for credential attacks, API abuse or denial of service.

## 6. Attack surfaces

- Login, registration, OTP and password-reset endpoints.
- Frontend-to-backend APIs and object identifiers.
- Doctor, hospital and encounter assignment workflows.
- Consent grant, expiry and revocation operations.
- Document uploads, downloads and file previews.
- QR/BLE handoff tokens, if implemented.
- AI service inputs and outputs.
- Admin interfaces and account-management operations.
- Database, object storage, backups, logs and deployment secrets.
- External integrations and webhooks.

## 7. STRIDE threat analysis

STRIDE is used to classify threats: Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service and Elevation of Privilege.

| STRIDE category | Example threat in Swasthik | Planned mitigation |
|---|---|---|
| **Spoofing** | Attacker impersonates a doctor or patient | Password hashing, OTP verification, optional MFA, secure session handling and linked Google identity verification |
| **Tampering** | Attacker changes a medical fact, consent state or encounter assignment | Server-side validation, permission checks, database constraints, version history and audit events |
| **Repudiation** | User denies viewing or modifying a patient record | Tamper-resistant, access-controlled audit logs with actor, action, target and timestamp |
| **Information Disclosure** | Doctor accesses an unassigned patient's record or a file URL is shared | Hospital scoping, assignment and consent checks on every request, private storage and short-lived authorised downloads |
| **Denial of Service** | Bots flood OTP, login or API endpoints | Rate limiting, request throttling, quotas, monitoring and infrastructure-level protection |
| **Elevation of Privilege** | Patient changes a request to obtain Doctor/Admin permissions | Backend-controlled roles, deny-by-default permissions, object-level authorisation and tests for privilege escalation |

## 8. Priority risks and controls

The following priorities are preliminary design assessments. Reassess them after implementation and testing.

| Risk | Initial priority | Key controls |
|---|---|---|
| Unauthorised access to medical records | Critical | Doctor role + active account + hospital association + encounter assignment + valid consent checks |
| Cross-hospital data exposure | Critical | Hospital-scoped queries and server-side object-level authorisation |
| Staff account takeover | High | Strong password hashing, rate limits, secure recovery, MFA where feasible and session revocation |
| Patient account takeover | High | OTP expiry, attempt limits, rate limiting and secure mobile-number change process |
| Malicious or unsafe document upload | High | File-size/type validation, malware scanning, private storage and safe processing |
| Consent bypass or stale access | Critical | Check consent on every protected request; enforce expiry and revocation |
| QR/handoff token theft or replay | High | Random, short-lived, single-use pointer tokens; server-side validation |
| AI extraction error or prompt injection | High | Treat AI output as untrusted, validate schema, show source/confidence, require doctor review and never auto-confirm clinical facts |
| Audit-log manipulation | High | Restrict log write/read access, centralise logs and monitor unusual activity |
| Service outage or data loss | High | Backups, restore testing, monitoring and recovery procedures |
| Secret or API-key exposure | High | Secret manager/environment configuration, key rotation and no secrets in Git |

## 9. Essential security rules

### Authentication and account management
- Admin, Hospital Admin and Doctor accounts are provisioned by authorised administrators; they cannot self-register.
- Patients register themselves and verify their mobile number using OTP.
- Numeric user-facing IDs are identifiers, not passwords or security secrets. Internal UUIDs remain hidden.
- Store passwords using a strong password hash such as Argon2id; never store plain-text passwords.
- Apply OTP expiry, attempt limits, rate limiting and secure recovery/change procedures.
- Deactivated accounts must lose access. Revoke active sessions/tokens when accounts are suspended or permissions change.

### Authorisation and patient consent
- Enforce permissions in the backend, not only in frontend routes or hidden buttons.
- Apply least privilege and deny access by default.
- For doctor access to an encounter, verify the authenticated Doctor role, active account, hospital association, encounter assignment and valid consent.
- Repeat the checks on every patient-data and document request. Do not rely on a check performed only at login.
- An ID, Encounter ID, QR code or handoff token must never grant access on its own.
- Record consent grant, expiry and revocation. Revocation must prevent subsequent access.

### Data and document protection
- Use HTTPS in transit and encryption at rest for databases, backups and object storage.
- Keep medical documents in private storage; do not expose permanent public URLs.
- Validate file size and allowed formats; scan uploads before processing where feasible.
- Keep secrets and signing keys out of source control. Rotate exposed or compromised credentials.
- Avoid placing passwords, OTPs, access tokens or unnecessary medical details in application logs.

### AI-processing protection
- Treat uploaded files, extracted text and model output as untrusted input.
- Validate AI output against expected schemas and limits before saving it.
- Preserve links to source documents and distinguish patient-provided, machine-extracted and doctor-confirmed facts.
- Flag uncertain or conflicting information for human review.
- Do not allow AI output to grant permissions, change consent or independently confirm a clinical record.
- Do not send identifiable patient data to an external AI provider unless the provider, data handling, consent and applicable requirements have been reviewed and approved.

## 10. QR/BLE handoff security

If QR or Bluetooth handoff is included:

- Generate a cryptographically random, short-lived token.
- Store only a hash of the token where practical.
- Keep medical information out of the QR/BLE payload.
- Make the token single-use and invalidate it after redemption, expiry or consent revocation.
- Bind redemption to the authenticated doctor and intended encounter.
- Re-check hospital association, assignment and consent at redemption and when retrieving the record.

A photographed or copied QR code must not bypass backend authorisation.

## 11. Logging, monitoring and incident response

Record security-relevant events such as:

- Successful and failed authentication attempts.
- Account creation, activation, suspension and role changes.
- Consent grant and revocation.
- Patient-record and document access.
- Encounter assignment changes.
- Doctor edits and confirmation of summaries.
- Administrative actions and security-setting changes.

Logs should include actor, action, target, timestamp and outcome, while avoiding secrets and unnecessary clinical content. Restrict log access and monitor repeated failures, unusual access patterns and cross-hospital access attempts.

Define an incident process to contain the issue, revoke affected sessions/keys, preserve evidence, assess affected records, restore service and notify appropriate stakeholders according to applicable requirements.

## 12. Verification and security testing

Before deployment, test at least:

- Patient attempts to access another patient's profile or encounter.
- Doctor attempts to access an unassigned encounter.
- Doctor from Hospital A attempts to access Hospital B data.
- Access after consent expiry or revocation.
- Access using a deactivated account or revoked session.
- Patient attempts to change their role through an API request.
- Reuse of an expired or already-redeemed handoff token.
- Malformed, oversized or disallowed document uploads.
- OTP brute-force and login rate-limit behaviour.
- Exposure of secrets or sensitive data in logs, API responses and file URLs.
- Backup restoration and recovery from service failure.

Use synthetic or de-identified data for development and testing. Do not test with real patient records without appropriate authorisation and safeguards.

## 13. Assumptions, limitations and residual risks

- This is an initial threat model based on the proposed architecture and workflows.
- AI speech, OCR and LLM components are planned; their provider-specific risks must be reviewed once selected.
- Google sign-in, QR/BLE handoff and external interoperability integrations are optional/planned and require separate review before release.
- Controls listed here are requirements or recommendations, not claims that they are already implemented.
- No design can eliminate all risk. Reassess this document when architecture, integrations, data flows or deployment environments change.

## 14. Implementation checklist

- [ ] Draw a data-flow diagram showing components, data stores and trust boundaries.
- [ ] Implement authentication, account status checks and secure session/token handling.
- [ ] Implement centralised RBAC and hospital-level/object-level authorisation.
- [ ] Enforce doctor assignment and encounter-specific consent on every clinical-data request.
- [ ] Secure document upload, storage and download.
- [ ] Add audit logging, monitoring and alerting for sensitive actions.
- [ ] Protect secrets, backups, databases and deployment infrastructure.
- [ ] Validate and review all AI-generated information before clinical use.
- [ ] Run the security tests listed above and track unresolved risks.
- [ ] Review and update this threat model before production deployment and after major changes.

## 15. Key security principle

**Knowing an ID is never enough to access a Swasthik account or patient record.** Authentication establishes who the user is; RBAC defines their general capabilities; hospital membership, encounter assignment and valid patient consent determine whether they can access a particular clinical record. Every decision must be enforced by the backend.