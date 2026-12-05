"""OCR API security tests: authentication, RBAC, patient ownership, consent gating and encryption at rest."""

import json
from unittest.mock import MagicMock

import pytest
import requests
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from audit.models import AuditLog
from documents.models import SecureDocument
from medical_history.models import OCRDraft, OCRSourceDocument
from test_security_rbac import (  # noqa: F401  (fixtures are registered by import)
    _auth_client,
    _create_verified_hospital_and_active_admin,
    _onboard_and_activate_doctor,
    _register_patient,
    capture_invites,
    capture_sms_otps,
    super_admin,
)

INTERNAL_TOKEN = "test-internal-ocr-token"
PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"synthetic-image-bytes"
OCR_TEXT = "Patient Name: Synthetic Riya\nSymptoms: cough"


def _png(name="visit.png"):
    return SimpleUploadedFile(name, PNG_BYTES, content_type="image/png")


def _worker_reply():
    source = {"document_id": "worker-doc-id", "source_name": "visit.png", "value": "Synthetic Riya"}
    empty = {"value": "", "original_value": "", "status": "missing", "confidence": None, "sources": []}
    return {
        "document_id": "worker-doc-id",
        "filename": "visit.png",
        "document_type": "prescription",
        "document_date": "2026-03-04",
        "ocr_text": OCR_TEXT,
        "fields": {
            "patient_name": {"value": "Synthetic Riya", "original_value": "Synthetic Riya", "status": "review", "confidence": None, "sources": [source]},
            "age": dict(empty),
            "sex": dict(empty),
            "symptoms": {"value": "cough", "original_value": "cough", "status": "review", "confidence": None, "sources": []},
        },
    }


@pytest.fixture(autouse=True)
def isolated_rate_limits():
    # Onboarding helpers share per-IP rate-limit counters in the local cache; keep other test modules unaffected.
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def ocr_worker(monkeypatch, settings):
    settings.SWASTHIK_OCR_INTERNAL_TOKEN = INTERNAL_TOKEN
    reply = MagicMock(status_code=200)
    reply.json.return_value = _worker_reply()
    post = MagicMock(return_value=reply)
    monkeypatch.setattr("medical_history.ocr_views.requests.post", post)
    return post


@pytest.fixture
def care_team(super_admin, capture_sms_otps, capture_invites):
    _, admin_user = _create_verified_hospital_and_active_admin(super_admin, capture_sms_otps, capture_invites, "GOV-OCR", "ocr@h.gov.in", "+919811100077")
    doc1 = _onboard_and_activate_doctor(admin_user, capture_sms_otps, capture_invites, "NMC-O1", "doco1@h.gov.in", "+919822200077")
    doc2 = _onboard_and_activate_doctor(admin_user, capture_sms_otps, capture_invites, "NMC-O2", "doco2@h.gov.in", "+919822200088")
    pat1_user, pat1, _ = _register_patient(capture_sms_otps, "Synthetic Patient One", "+919833300077", "ocr1@example.org")
    pat2_user, _, _ = _register_patient(capture_sms_otps, "Synthetic Patient Two", "+919833300088", "ocr2@example.org")
    p1 = _auth_client(pat1_user)
    book = p1.post(
        "/api/appointments/my/",
        {"doctor_id": str(doc1.id), "scheduled_date": "2026-12-10", "scheduled_slot": "10:30", "chief_complaint": "Cough", "grant_consent": True},
        format="json",
    )
    assert book.status_code == 201, book.data
    return {
        "p1": p1,
        "p2": _auth_client(pat2_user),
        "d1": _auth_client(doc1.user),
        "d2": _auth_client(doc2.user),
        "doc1": doc1,
        "pat1": pat1,
        "encounter_id": book.data["encounter_id"],
    }


def _parse(client, name="visit.png"):
    return client.post("/api/ocr/parse", {"file": _png(name), "ocr_language": "eng"}, format="multipart")


@pytest.mark.django_db
def test_ocr_endpoints_require_authentication_and_patient_role(care_team, ocr_worker):
    anonymous = APIClient()
    assert anonymous.post("/api/ocr/parse", {"file": _png()}, format="multipart").status_code == 401
    assert anonymous.post("/api/ocr/drafts", {"fields": {}}, format="json").status_code == 401
    assert _parse(care_team["d1"]).status_code == 403
    assert care_team["d1"].post("/api/ocr/drafts", {"fields": {}}, format="json").status_code == 403
    ocr_worker.assert_not_called()


@pytest.mark.django_db
def test_parse_stores_encrypted_patient_document_and_enforces_ownership(care_team, ocr_worker):
    response = _parse(care_team["p1"])
    assert response.status_code == 200, response.data
    data = response.data
    assert ocr_worker.call_args.kwargs["headers"] == {"X-OCR-Internal-Token": INTERNAL_TOKEN}
    assert data["fields"]["patient_name"]["sources"][0]["document_id"] == data["document_id"]

    doc = SecureDocument.objects.get(id=data["document_id"])
    assert doc.owner_type == SecureDocument.OwnerType.PATIENT_RECORD
    assert str(doc.owner_id) == str(care_team["pat1"].id)
    assert doc.doc_category == SecureDocument.DocCategory.PRESCRIPTION
    assert PNG_BYTES not in bytes(doc.encrypted_content)
    assert doc.get_decrypted_bytes() == PNG_BYTES
    assert "Synthetic Riya" not in OCRSourceDocument.objects.get(document=doc).encrypted_payload

    owner_file = care_team["p1"].get(f"/api/ocr/documents/{doc.id}/file")
    assert owner_file.status_code == 200
    assert owner_file.content == PNG_BYTES
    assert owner_file["Cache-Control"] == "no-store"
    assert care_team["p1"].get(f"/api/ocr/documents/{doc.id}").data["ocr_text"] == OCR_TEXT
    assert care_team["p2"].get(f"/api/ocr/documents/{doc.id}").status_code == 403
    assert care_team["p2"].get(f"/api/ocr/documents/{doc.id}/file").status_code == 403
    assert care_team["d2"].get(f"/api/ocr/documents/{doc.id}/file").status_code == 403
    assert care_team["d1"].get(f"/api/ocr/documents/{doc.id}/file").status_code == 200


@pytest.mark.django_db
def test_draft_ownership_correction_and_individual_doctor_verification(care_team, ocr_worker):
    p1, p2, d1, d2 = care_team["p1"], care_team["p2"], care_team["d1"], care_team["d2"]
    parsed = _parse(p1).data
    fields = parsed["fields"]
    created = p1.post("/api/ocr/drafts", {"fields": fields, "document_ids": [parsed["document_id"]]}, format="json")
    assert created.status_code == 201, created.data
    draft_id = created.data["id"]
    assert created.data["documents"][0]["document_date"] == "2026-03-04"
    assert "Synthetic Riya" not in OCRDraft.objects.get(id=draft_id).encrypted_fields

    # Another patient can neither read, edit nor attach this patient's document to their own draft
    assert p2.get(f"/api/ocr/drafts/{draft_id}").status_code == 403
    assert p2.put(f"/api/ocr/drafts/{draft_id}", {"fields": fields}, format="json").status_code == 403
    stolen = p2.post("/api/ocr/drafts", {"fields": fields, "document_ids": [parsed["document_id"]]}, format="json")
    assert stolen.status_code == 422
    assert p1.post("/api/ocr/drafts", {"fields": fields, "unexpected": 1}, format="json").status_code == 422

    # Patients cannot self-verify; unassigned doctors are denied; incomplete drafts are rejected
    assert p1.post(f"/api/ocr/drafts/{draft_id}/verify").status_code == 403
    assert d2.post(f"/api/ocr/drafts/{draft_id}/verify").status_code == 403
    assert d2.get(f"/api/ocr/drafts/{draft_id}").status_code == 403
    assert d1.post(f"/api/ocr/drafts/{draft_id}/verify").status_code == 409

    # Manual corrections keep the original OCR value
    fields["patient_name"]["value"] = "Synthetic Rhea"
    fields["age"] = {"value": "34", "original_value": "", "status": "manual", "sources": []}
    fields["sex"] = {"value": "Female", "original_value": "", "status": "manual", "sources": []}
    updated = p1.put(f"/api/ocr/drafts/{draft_id}", {"fields": fields, "document_ids": [parsed["document_id"]]}, format="json")
    assert updated.status_code == 200, updated.data
    assert updated.data["fields"]["patient_name"]["original_value"] == "Synthetic Riya"
    assert updated.data["fields"]["age"]["status"] == "corrected"

    # Assigned doctor sees the draft in the encounter and verifies with their own identity
    encounter = d1.get(f"/api/medical-history/encounters/{care_team['encounter_id']}/")
    assert [item["id"] for item in encounter.data["ocr_drafts"]] == [draft_id]
    assert d1.get(f"/api/ocr/drafts/{draft_id}").status_code == 200
    verified = d1.post(f"/api/ocr/drafts/{draft_id}/verify")
    assert verified.status_code == 200, verified.data
    assert verified.data["status"] == "verified"
    assert verified.data["verified_by"] == care_team["doc1"].doctor_code
    assert AuditLog.objects.filter(action="OCR_DRAFT_VERIFIED", target_id=draft_id).exists()
    assert p1.put(f"/api/ocr/drafts/{draft_id}", {"fields": fields}, format="json").status_code == 409
    assert d1.post(f"/api/ocr/drafts/{draft_id}/verify").status_code == 409

    # Revoking consent immediately removes the doctor's access to drafts and documents
    assert p1.post(f"/api/consent/{care_team['encounter_id']}/", {"action": "REVOKE"}, format="json").status_code == 200
    assert d1.get(f"/api/ocr/drafts/{draft_id}").status_code == 403
    assert d1.get(f"/api/ocr/documents/{parsed['document_id']}/file").status_code == 403
    assert AuditLog.objects.filter(action="OCR_DRAFT_ACCESS_DENIED", target_id=draft_id).exists()


@pytest.mark.django_db
def test_parse_fails_closed_without_worker_and_validates_uploads(care_team, ocr_worker, settings):
    p1 = care_team["p1"]
    unsupported = p1.post(
        "/api/ocr/parse", {"file": SimpleUploadedFile("note.txt", b"text", content_type="text/plain")}, format="multipart"
    )
    assert unsupported.status_code == 415
    assert p1.post("/api/ocr/parse", {"file": _png(), "ocr_language": "fr"}, format="multipart").status_code == 422

    ocr_worker.side_effect = requests.ConnectionError("worker down")
    assert _parse(p1).status_code == 503

    settings.SWASTHIK_OCR_INTERNAL_TOKEN = ""
    assert _parse(p1).status_code == 503
    assert not SecureDocument.objects.filter(owner_id=care_team["pat1"].id).exists()


@pytest.mark.django_db
def test_worker_errors_are_relayed_without_storing_documents(care_team, ocr_worker):
    rejected = MagicMock(status_code=422)
    rejected.json.return_value = {"detail": "No readable text was found."}
    ocr_worker.return_value = rejected
    response = _parse(care_team["p1"])
    assert response.status_code == 422
    assert json.loads(response.content)["detail"] == "No readable text was found."
    assert not OCRSourceDocument.objects.exists()
