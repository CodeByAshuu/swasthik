"""Comprehensive security, RBAC, provisioning, isolation, and workflow test suite."""

from datetime import timedelta
from unittest.mock import patch
import pyotp
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import InvitationToken, OAuthAccount, OTPVerification, User
from accounts.services import create_invitation_token
from audit.models import AuditLog
from common.crypto import decrypt_text, sha256_hex
from doctors.models import Doctor, DoctorApplication
from documents.models import SecureDocument
from hospitals.models import Hospital, HospitalAdmin, HospitalApplication
from patients.models import Patient


def _pdf_file(name="doc.pdf"):
    return SimpleUploadedFile(name, b"%PDF-1.4\n%Swasthik test doc\n%%EOF", content_type="application/pdf")


@pytest.fixture(autouse=True)
def capture_sms_otps(monkeypatch):
    sent = []

    def _fake_send(phone, otp_code, purpose):
        sent.append({"phone": phone, "otp": otp_code, "purpose": purpose})
        return True

    monkeypatch.setattr("accounts.services.send_sms_otp", _fake_send)
    return sent


@pytest.fixture(autouse=True)
def capture_invites(monkeypatch):
    invites = []

    def _fake_invite(user, raw_token, purpose):
        invites.append({"login_id": user.login_id, "token": raw_token, "purpose": purpose})

    monkeypatch.setattr("accounts.services.send_invitation_notice", _fake_invite)
    return invites


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def super_admin(db):
    call_command(
        "bootstrap_superadmin",
        name="Root Super Admin",
        email="root@swasthik.gov.in",
        phone="+919000000010",
        password="StrongRootPassword!23",
    )
    return User.objects.get(role=User.Role.SUPER_ADMIN)


def _auth_client(user: User) -> APIClient:
    from accounts.services import issue_tokens_for_user

    client = APIClient()
    tokens = issue_tokens_for_user(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return client


def _create_verified_hospital_and_active_admin(super_admin, capture_sms_otps, capture_invites, reg_no="GOV-REG-100", email="admin1@hosp.gov.in", phone="+919811100001"):
    client = _auth_client(super_admin)
    resp = APIClient().post(
        "/api/hospitals/apply/",
        {
            "hospital_name": f"Civil Hospital {reg_no}",
            "hospital_type": "DISTRICT_HOSPITAL",
            "registration_number": reg_no,
            "address": "Sector 1, Main Road",
            "state": "Punjab",
            "district": "Kapurthala",
            "city": "Phagwara",
            "official_phone": phone,
            "official_email": email,
            "representative_name": "Dr. Rep Admin",
            "representative_designation": "Medical Superintendent",
            "registration_document": _pdf_file("hosp_reg.pdf"),
        },
        format="multipart",
    )
    assert resp.status_code == 201, resp.data
    app_id = resp.data["application"]["id"]

    rev = client.post(
        f"/api/hospitals/applications/{app_id}/review/",
        {"action": "APPROVE", "notes": "Verified against state registry"},
        format="json",
    )
    assert rev.status_code == 200, rev.data
    invite_token = capture_invites[-1]["token"]

    # Activate hospital admin via OTP + password (OTP never leaked in HTTP response)
    otp_req = APIClient().post("/api/auth/invitations/otp/", {"token": invite_token}, format="json")
    assert otp_req.status_code == 200
    assert "dev_otp" not in otp_req.data
    act = APIClient().post(
        "/api/auth/invitations/activate/",
        {
            "token": invite_token,
            "password": "HospitalAdmin!Pass1",
            "otp_code": capture_sms_otps[-1]["otp"],
        },
        format="json",
    )
    assert act.status_code == 200, act.data
    hospital = Hospital.objects.get(hospital_code=rev.data["hospital"]["hospital_code"])
    admin_user = User.objects.get(login_id=rev.data["hospital_admin"]["login_id"])
    return hospital, admin_user


def _onboard_and_activate_doctor(hospital_admin_user, capture_sms_otps, capture_invites, reg_no="NMC-5501", email="doc1@hosp.gov.in", phone="+919822200001"):
    ha_client = _auth_client(hospital_admin_user)
    sub = ha_client.post(
        "/api/doctors/applications/",
        {
            "full_name": f"Dr. Clinician {reg_no}",
            "phone": phone,
            "email": email,
            "medical_registration_number": reg_no,
            "registration_authority": "NMC",
            "specialization": "General Medicine",
            "qualification": "MBBS, MD",
            "identity_proof": _pdf_file("id.pdf"),
            "medical_registration_certificate": _pdf_file("med.pdf"),
        },
        format="multipart",
    )
    assert sub.status_code == 201, sub.data
    app_id = sub.data["application"]["id"]

    rev = ha_client.post(
        f"/api/doctors/applications/{app_id}/review/",
        {"action": "APPROVE", "registry_verified": True},
        format="json",
    )
    assert rev.status_code == 200, rev.data
    invite_token = capture_invites[-1]["token"]

    otp_req = APIClient().post("/api/auth/invitations/otp/", {"token": invite_token}, format="json")
    assert otp_req.status_code == 200
    assert "dev_otp" not in otp_req.data
    act = APIClient().post(
        "/api/auth/invitations/activate/",
        {
            "token": invite_token,
            "password": "Doctor!Pass123",
            "otp_code": capture_sms_otps[-1]["otp"],
        },
        format="json",
    )
    assert act.status_code == 200, act.data
    doctor = Doctor.objects.get(doctor_code=rev.data["doctor"]["doctor_code"])
    return doctor


def _register_patient(capture_sms_otps, name="Ananya Sharma", phone="+919833300001", email="ananya@example.org"):
    c = APIClient()
    otp_req = c.post("/api/auth/otp/request/", {"phone": phone, "purpose": "PATIENT_REGISTER"}, format="json")
    assert otp_req.status_code == 200, otp_req.data
    assert "dev_otp" not in otp_req.data
    reg = c.post(
        "/api/auth/register/patient/",
        {
            "full_name": name,
            "phone": phone,
            "otp_code": capture_sms_otps[-1]["otp"],
            "password": "Patient!Pass123",
            "email": email,
            "gender": "FEMALE",
            "consent_acknowledged": True,
        },
        format="json",
    )
    assert reg.status_code == 201, reg.data
    user = User.objects.get(login_id=reg.data["user"]["login_id"])
    return user, user.patient_profile, reg.data


@pytest.mark.django_db
def test_super_admin_bootstrap_and_mfa_login(super_admin, api_client):
    assert super_admin.role == User.Role.SUPER_ADMIN
    assert super_admin.password.startswith("argon2$")
    assert super_admin.mfa_enabled is True

    # Step 1: password login returns MFA challenge, not full access
    resp = api_client.post(
        "/api/auth/login/",
        {"identifier": super_admin.login_id, "password": "StrongRootPassword!23"},
        format="json",
    )
    assert resp.status_code == 200
    assert resp.data["mfa_required"] is True
    assert "dev_otp" not in resp.data
    assert "access" not in resp.data

    # Step 2: verify via TOTP secret
    totp = pyotp.TOTP(decrypt_text(super_admin.mfa_secret_encrypted))
    mfa_resp = api_client.post(
        "/api/auth/mfa/verify/",
        {"mfa_token": resp.data["mfa_token"], "code": totp.now()},
        format="json",
    )
    assert mfa_resp.status_code == 200
    assert mfa_resp.data["user"]["role"] == "SUPER_ADMIN"
    assert "access" in mfa_resp.data


@pytest.mark.django_db
def test_super_admin_unified_phone_otp_plus_password_login(super_admin, api_client, capture_sms_otps):
    # Update Super Admin phone to 6394287525 via --update
    call_command("bootstrap_superadmin", phone="6394287525", update=True)
    super_admin.refresh_from_db()
    assert super_admin.phone == "+916394287525"

    # Request OTP via unified phone login (must NOT expose dev_otp in HTTP response)
    otp_req = api_client.post(
        "/api/auth/otp/request/",
        {"phone": "6394287525", "purpose": "UNIFIED_PHONE_LOGIN"},
        format="json",
    )
    assert otp_req.status_code == 200
    assert "dev_otp" not in otp_req.data

    # Verify OTP -> privileged role requires second-factor password (no access token yet)
    step1 = api_client.post(
        "/api/auth/otp/verify/",
        {"phone": "6394287525", "otp_code": capture_sms_otps[-1]["otp"], "purpose": "UNIFIED_PHONE_LOGIN"},
        format="json",
    )
    assert step1.status_code == 200
    assert step1.data["password_required"] is True
    assert "access" not in step1.data

    # Verify password -> full Super Admin session
    step2 = api_client.post(
        "/api/auth/otp/verify-password/",
        {"step2_token": step1.data["step2_token"], "password": "StrongRootPassword!23"},
        format="json",
    )
    assert step2.status_code == 200
    assert step2.data["user"]["role"] == "SUPER_ADMIN"
    assert "access" in step2.data


@pytest.mark.django_db
def test_hospital_registration_approval_rejection_and_admin_provisioning(super_admin, api_client, capture_sms_otps, capture_invites):
    # Rejection requires reason and creates no Hospital
    rej_sub = api_client.post(
        "/api/hospitals/apply/",
        {
            "hospital_name": "Fake Clinic",
            "hospital_type": "PHC",
            "registration_number": "FAKE-001",
            "address": "1 Road",
            "state": "Punjab",
            "district": "Ludhiana",
            "city": "Ludhiana",
            "official_phone": "+919800011122",
            "official_email": "fake@clinic.org",
            "representative_name": "Mr X",
            "representative_designation": "Owner",
            "registration_document": _pdf_file(),
        },
        format="multipart",
    )
    assert rej_sub.status_code == 201
    app_id = rej_sub.data["application"]["id"]

    sa_client = _auth_client(super_admin)
    bad_rej = sa_client.post(f"/api/hospitals/applications/{app_id}/review/", {"action": "REJECT"}, format="json")
    assert bad_rej.status_code == 400
    ok_rej = sa_client.post(
        f"/api/hospitals/applications/{app_id}/review/",
        {"action": "REJECT", "rejection_reason": "Unverified private entity"},
        format="json",
    )
    assert ok_rej.status_code == 200
    assert ok_rej.data["application"]["verification_status"] == "REJECTED"
    assert Hospital.objects.filter(registration_number="FAKE-001").count() == 0

    # Approval generates HSP-XXXXXX and Hospital Admin pending activation
    hospital, admin_user = _create_verified_hospital_and_active_admin(super_admin, capture_sms_otps, capture_invites)
    assert hospital.hospital_code.startswith("HSP-")
    assert admin_user.role == User.Role.HOSPITAL_ADMIN
    assert admin_user.account_status == User.AccountStatus.ACTIVE


@pytest.mark.django_db
def test_doctor_onboarding_verification_duplicates_and_id_generation(super_admin, capture_sms_otps, capture_invites):
    hospital, admin_user = _create_verified_hospital_and_active_admin(super_admin, capture_sms_otps, capture_invites, "GOV-200")
    doctor = _onboard_and_activate_doctor(admin_user, capture_sms_otps, capture_invites, "NMC-9001")
    assert doctor.doctor_code.startswith(f"DOC-{hospital.hospital_code.split('-')[1]}-")
    assert doctor.hospital_id == hospital.id

    # Duplicate medical registration number must be rejected
    ha_client = _auth_client(admin_user)
    dup = ha_client.post(
        "/api/doctors/applications/",
        {
            "full_name": "Dr Duplicate",
            "phone": "+919822200099",
            "email": "dupdoc@hosp.gov.in",
            "medical_registration_number": "NMC-9001",
            "registration_authority": "NMC",
            "specialization": "ENT",
            "qualification": "MBBS",
            "identity_proof": _pdf_file(),
            "medical_registration_certificate": _pdf_file(),
        },
        format="multipart",
    )
    assert dup.status_code == 400


@pytest.mark.django_db
def test_patient_self_registration_otp_login_and_duplicate_prevention(capture_sms_otps):
    user, patient, reg_data = _register_patient(capture_sms_otps)
    assert patient.patient_code.startswith("PAT-")
    assert len(patient.patient_code) == 12
    assert user.role == User.Role.PATIENT

    # Patient OTP login
    c = APIClient()
    otp_req = c.post("/api/auth/otp/request/", {"phone": "+919833300001", "purpose": "PATIENT_LOGIN"}, format="json")
    assert otp_req.status_code == 200
    assert "dev_otp" not in otp_req.data
    login_resp = c.post(
        "/api/auth/otp/verify/",
        {"phone": "+919833300001", "otp_code": capture_sms_otps[-1]["otp"]},
        format="json",
    )
    assert login_resp.status_code == 200
    assert login_resp.data["user"]["role"] == "PATIENT"

    # Duplicate phone rejected
    dup_otp = c.post("/api/auth/otp/request/", {"phone": "+919833300001", "purpose": "PATIENT_REGISTER"}, format="json")
    assert dup_otp.status_code == 400


@pytest.mark.django_db
def test_hospital_data_isolation_and_cross_hospital_denial(super_admin, capture_sms_otps, capture_invites):
    hosp_a, admin_a = _create_verified_hospital_and_active_admin(super_admin, capture_sms_otps, capture_invites, "GOV-A", "a@h.gov.in", "+919811100011")
    hosp_b, admin_b = _create_verified_hospital_and_active_admin(super_admin, capture_sms_otps, capture_invites, "GOV-B", "b@h.gov.in", "+919811100022")

    ha_b = _auth_client(admin_b)
    sub_b = ha_b.post(
        "/api/doctors/applications/",
        {
            "full_name": "Dr B",
            "phone": "+919822200022",
            "email": "docb@h.gov.in",
            "medical_registration_number": "NMC-B-1",
            "registration_authority": "NMC",
            "specialization": "Surgery",
            "qualification": "MS",
            "identity_proof": _pdf_file(),
            "medical_registration_certificate": _pdf_file(),
        },
        format="multipart",
    )
    assert sub_b.status_code == 201
    app_b_id = sub_b.data["application"]["id"]

    # Hospital Admin A cannot inspect or approve Hospital B's doctor application
    ha_a = _auth_client(admin_a)
    assert ha_a.get(f"/api/doctors/applications/{app_b_id}/").status_code == 404
    assert (
        ha_a.post(
            f"/api/doctors/applications/{app_b_id}/review/",
            {"action": "APPROVE", "registry_verified": True},
            format="json",
        ).status_code
        == 404
    )


@pytest.mark.django_db
def test_doctor_encounter_consent_gate_and_patient_privacy(super_admin, capture_sms_otps, capture_invites):
    hosp, admin_user = _create_verified_hospital_and_active_admin(super_admin, capture_sms_otps, capture_invites, "GOV-C", "c@h.gov.in", "+919811100033")
    doc1 = _onboard_and_activate_doctor(admin_user, capture_sms_otps, capture_invites, "NMC-C1", "docc1@h.gov.in", "+919822200033")
    doc2 = _onboard_and_activate_doctor(admin_user, capture_sms_otps, capture_invites, "NMC-C2", "docc2@h.gov.in", "+919822200044")
    pat1_user, pat1, _ = _register_patient(capture_sms_otps, "Patient One", "+919833300011", "p1@example.org")
    pat2_user, pat2, _ = _register_patient(capture_sms_otps, "Patient Two", "+919833300022", "p2@example.org")

    p1_client = _auth_client(pat1_user)
    book = p1_client.post(
        "/api/appointments/my/",
        {
            "doctor_id": str(doc1.id),
            "scheduled_date": "2026-12-10",
            "scheduled_slot": "10:30",
            "chief_complaint": "Persistent cough",
            "grant_consent": True,
        },
        format="json",
    )
    assert book.status_code == 201, book.data
    encounter_id = book.data["encounter_id"]

    # Assigned doctor with active consent can access
    d1_client = _auth_client(doc1.user)
    assert d1_client.get(f"/api/medical-history/encounters/{encounter_id}/").status_code == 200

    # Unassigned doctor at same hospital is DENIED
    d2_client = _auth_client(doc2.user)
    assert d2_client.get(f"/api/medical-history/encounters/{encounter_id}/").status_code == 403

    # Patient 1 revokes consent -> Doctor 1 is immediately DENIED
    rev = p1_client.post(f"/api/consent/{encounter_id}/", {"action": "REVOKE"}, format="json")
    assert rev.status_code == 200
    assert d1_client.get(f"/api/medical-history/encounters/{encounter_id}/").status_code == 403

    # Patient 2 cannot upload or read Patient 1's encrypted documents
    up = p1_client.post(
        "/api/medical-history/my-documents/upload/",
        {"document": _pdf_file("p1_lab.pdf"), "doc_category": "LAB_REPORT"},
        format="multipart",
    )
    assert up.status_code == 201
    doc_url = up.data["download_url"]
    p2_client = _auth_client(pat2_user)
    assert p2_client.get(doc_url).status_code == 403
    assert p1_client.get(doc_url).status_code == 200


@pytest.mark.django_db
def test_google_oauth_prevents_privileged_escalation_and_links_explicitly(super_admin, capture_sms_otps, capture_invites):
    hosp, admin_user = _create_verified_hospital_and_active_admin(super_admin, capture_sms_otps, capture_invites, "GOV-G", "g@h.gov.in", "+919811100055")
    doc = _onboard_and_activate_doctor(admin_user, capture_sms_otps, capture_invites, "NMC-G1", "docg@h.gov.in", "+919822200055")

    c = APIClient()
    # Unlinked Google token matching doctor email must be BLOCKED (403)
    with patch(
        "accounts.views.verify_google_id_token_payload",
        return_value={"sub": "google-sub-doc-1", "email": "docg@h.gov.in", "email_verified": True, "name": "Doc G"},
    ):
        denied = c.post("/api/auth/google/", {"id_token": "fake-token"}, format="json")
        assert denied.status_code == 403

    # Explicit authenticated linking after password verification succeeds
    doc_client = _auth_client(doc.user)
    with patch(
        "accounts.views.verify_google_id_token_payload",
        return_value={"sub": "google-sub-doc-1", "email": "docg@h.gov.in", "email_verified": True, "name": "Doc G"},
    ):
        linked = doc_client.post(
            "/api/auth/google/link/",
            {"id_token": "fake-token", "current_password": "Doctor!Pass123"},
            format="json",
        )
        assert linked.status_code == 200

        # Now Google login works for linked doctor
        ok_login = c.post("/api/auth/google/", {"id_token": "fake-token"}, format="json")
        assert ok_login.status_code == 200
        assert ok_login.data["user"]["role"] == "DOCTOR"


@pytest.mark.django_db
def test_suspension_privilege_escalation_expired_invite_password_reset_and_audit_chain(super_admin, capture_sms_otps, capture_invites):
    hosp, admin_user = _create_verified_hospital_and_active_admin(super_admin, capture_sms_otps, capture_invites, "GOV-S", "s@h.gov.in", "+919811100066")
    doc = _onboard_and_activate_doctor(admin_user, capture_sms_otps, capture_invites, "NMC-S1", "docs@h.gov.in", "+919822200066")
    pat_user, _, _ = _register_patient(capture_sms_otps, "Priya", "+919833300066", "priya@example.org")

    # 1. Privilege escalation via profile update or admin endpoint is impossible
    pat_client = _auth_client(pat_user)
    pat_client.patch("/api/auth/me/", {"role": "SUPER_ADMIN", "full_name": "Priya K"}, format="json")
    pat_user.refresh_from_db()
    assert pat_user.role == User.Role.PATIENT
    assert pat_client.get("/api/hospitals/superadmin/overview/").status_code == 403

    # 2. Suspending a doctor immediately revokes existing JWT tokens
    doc_client = _auth_client(doc.user)
    assert doc_client.get("/api/doctors/me/").status_code == 200
    ha_client = _auth_client(admin_user)
    assert ha_client.post(f"/api/doctors/hospital-doctors/{doc.id}/manage/", {"action": "SUSPEND"}, format="json").status_code == 200
    assert doc_client.get("/api/doctors/me/").status_code == 401
    # Suspended doctor cannot log in
    assert APIClient().post("/api/auth/login/", {"identifier": doc.doctor_code, "password": "Doctor!Pass123"}, format="json").status_code == 403

    # 3. Expired invitation token rejected
    _, raw_tok = create_invitation_token(user=doc.user, purpose=InvitationToken.Purpose.DOCTOR_ACTIVATION)
    inv = InvitationToken.objects.get(token_hash=sha256_hex(raw_tok))
    inv.expires_at = timezone.now() - timedelta(hours=1)
    inv.save(update_fields=["expires_at"])
    assert APIClient().get(f"/api/auth/invitations/verify/?token={raw_tok}").status_code == 404

    # 4. Password reset via OTP revokes old sessions
    old_pat_token_ver = pat_user.token_version
    rst_req = APIClient().post("/api/auth/password-reset/request/", {"identifier": pat_user.login_id}, format="json")
    assert rst_req.status_code == 200
    assert "dev_otp" not in rst_req.data
    rst_ok = APIClient().post(
        "/api/auth/password-reset/confirm/",
        {"identifier": pat_user.login_id, "otp_code": capture_sms_otps[-1]["otp"], "new_password": "NewStrong!Pass99"},
        format="json",
    )
    assert rst_ok.status_code == 200
    pat_user.refresh_from_db()
    assert pat_user.token_version > old_pat_token_ver
    assert pat_client.get("/api/auth/me/").status_code == 401

    # 5. Audit chain integrity verifies cleanly and detects tampering
    sa_client = _auth_client(super_admin)
    chain_ok = sa_client.get("/api/audit/verify-chain/")
    assert chain_ok.status_code == 200
    assert chain_ok.data["valid"] is True

    # Simulate database tampering on an audit row -> verify-chain must detect it!
    first_log = AuditLog.objects.order_by("sequence_number").first()
    AuditLog.objects.filter(id=first_log.id).update(action="TAMPERED_ACTION")
    chain_bad = sa_client.get("/api/audit/verify-chain/")
    assert chain_bad.status_code == 500
    assert chain_bad.data["valid"] is False


@pytest.mark.django_db
def test_hospital_application_metadata_docs_and_approval_sms(super_admin, api_client, monkeypatch, settings):
    from django.core import mail
    from common import sms as sms_mod

    dispatched_sms = []

    def _fake_twilio_send(phone, body):
        dispatched_sms.append({"phone": phone, "body": body})
        return True

    settings.SMS_PROVIDER = "twilio"
    settings.EMAIL_HOST = "smtp.example.org"
    settings.EMAIL_HOST_USER = "noreply@example.org"
    settings.EMAIL_HOST_PASSWORD = "secret"
    settings.DEFAULT_FROM_EMAIL = "noreply@example.org"
    monkeypatch.setattr(sms_mod, "_send_twilio_sms", _fake_twilio_send)
    monkeypatch.setattr("accounts.services.send_invitation_notice", sms_mod.send_invitation_notice)

    sub = api_client.post(
        "/api/hospitals/apply/",
        {
            "hospital_name": "Civil Hospital Kapurthala",
            "hospital_type": "DISTRICT_HOSPITAL",
            "registration_number": "GOV-PB-KAP-2026",
            "issuing_authority": "Punjab Health Systems Corp",
            "registration_date": "2025-04-01",
            "bed_capacity": "200 beds",
            "opd_specialties": "General Medicine, Pediatrics",
            "address": "Mall Road Campus",
            "pin_code": "144601",
            "state": "Punjab",
            "district": "Kapurthala",
            "city": "Kapurthala",
            "official_phone": "9876543210",
            "official_email": "civil.kap@punjab.gov.in",
            "representative_name": "Dr. Meera Gill",
            "representative_designation": "Medical Superintendent",
            "representative_govt_id": "EMP-PB-442",
            "document_notes": "Verified state registration",
            "registration_document": _pdf_file("reg_cert.pdf"),
            "supporting_document": _pdf_file("auth_letter.pdf"),
            "additional_document": _pdf_file("seal_proof.pdf"),
        },
        format="multipart",
    )
    assert sub.status_code == 201, sub.data
    app_id = sub.data["application"]["id"]

    sa_client = _auth_client(super_admin)
    detail = sa_client.get(f"/api/hospitals/applications/{app_id}/")
    assert detail.status_code == 200
    assert len(detail.data["documents"]) == 3
    assert detail.data["hospital_details"]["issuing_authority"] == "Punjab Health Systems Corp"
    assert detail.data["applicant_details"]["representative_govt_id"] == "EMP-PB-442"

    rev = sa_client.post(f"/api/hospitals/applications/{app_id}/review/", {"action": "APPROVE"}, format="json")
    assert rev.status_code == 200, rev.data
    hosp_code = rev.data["hospital"]["hospital_code"]
    admin_id = rev.data["hospital_admin"]["login_id"]
    admin_uuid = rev.data["hospital_admin"]["id"]
    assert rev.data["hospital_admin"]["masked_phone"] == "******3210"
    assert rev.data["hospital_admin"]["sms_dispatched"] is True
    assert rev.data["hospital_admin"]["email_dispatched"] is True

    assert len(dispatched_sms) == 1
    assert dispatched_sms[0]["phone"] == "+919876543210"
    assert hosp_code in dispatched_sms[0]["body"]
    assert admin_id in dispatched_sms[0]["body"]
    assert "/activate?token=" in dispatched_sms[0]["body"]
    assert len(mail.outbox) == 1
    assert hosp_code in mail.outbox[0].body
    assert admin_id in mail.outbox[0].body

    # Resend invite generates fresh activation credentials and dispatches again
    resend = sa_client.post(f"/api/hospitals/admins/{admin_uuid}/resend-invite/", {}, format="json")
    assert resend.status_code == 200, resend.data
    assert resend.data["hospital_admin"]["sms_dispatched"] is True
    assert len(dispatched_sms) == 2
    assert len(mail.outbox) == 2

    # Rejection sends rejection reason to registered phone (SMS) and email (SMTP)
    rej_app = api_client.post(
        "/api/hospitals/apply/",
        {
            "hospital_name": "Invalid Docs Hospital",
            "hospital_type": "PHC",
            "registration_number": "GOV-PB-REJ-99",
            "address": "12 Main St",
            "state": "Punjab",
            "district": "Ludhiana",
            "city": "Ludhiana",
            "official_phone": "9811122233",
            "official_email": "reject.hosp@punjab.gov.in",
            "representative_name": "Dr. Test Rej",
            "representative_designation": "Director",
            "registration_document": _pdf_file("bad_doc.pdf"),
        },
        format="multipart",
    )
    assert rej_app.status_code == 201, rej_app.data
    rej_id = rej_app.data["application"]["id"]
    rej_res = sa_client.post(
        f"/api/hospitals/applications/{rej_id}/review/",
        {"action": "REJECT", "rejection_reason": "Blurred certificate & missing official seal"},
        format="json",
    )
    assert rej_res.status_code == 200, rej_res.data
    assert rej_res.data["notification"]["sms_dispatched"] is True
    assert rej_res.data["notification"]["email_dispatched"] is True
    assert dispatched_sms[-1]["phone"] == "+919811122233"
    assert "Blurred certificate & missing official seal" in dispatched_sms[-1]["body"]
    assert "Blurred certificate & missing official seal" in mail.outbox[-1].body
