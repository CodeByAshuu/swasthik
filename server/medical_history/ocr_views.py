"""Authenticated OCR endpoints: patient-owned encrypted documents and drafts, consent-gated doctor review.

Text recognition and field extraction run in the internal OCR worker (services/ai-processing);
this module owns authentication, authorisation, consent checks, encrypted persistence and audit.
"""

import json
from pathlib import Path

import requests
from django.conf import settings
from django.core.exceptions import ValidationError
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.models import AuditLog, record_audit_event
from common.crypto import decrypt_text, encrypt_text
from common.permissions import IsActiveAuthenticated, IsDoctor, IsPatient
from documents.models import SecureDocument
from encounters.models import Encounter

from .models import OCRDraft, OCRSourceDocument

OCR_MEDIA_TYPES = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".tif": "image/tiff",
    ".tiff": "image/tiff",
}
OCR_LANGUAGES = {"eng", "hin", "eng+hin"}
MAX_OCR_UPLOAD_BYTES = 12 * 1024 * 1024
REQUIRED_VERIFICATION_FIELDS = ("patient_name", "age", "sex", "symptoms")
DOC_CATEGORY_BY_TYPE = {
    "prescription": SecureDocument.DocCategory.PRESCRIPTION,
    "lab_report": SecureDocument.DocCategory.LAB_REPORT,
}
ACCESS_DENIED = {"detail": "Record not found or access denied."}


def _is_owner_patient(user, patient_id) -> bool:
    profile = getattr(user, "patient_profile", None) if user.role == "PATIENT" else None
    return bool(profile and str(profile.id) == str(patient_id))


def _doctor_has_consented_access(user, patient_id) -> bool:
    """True only for an approved doctor assigned to an encounter with this patient and active consent."""
    if user.role != "DOCTOR":
        return False
    doctor = getattr(user, "doctor_profile", None)
    if not doctor or doctor.verification_status != "APPROVED" or doctor.hospital.verification_status != "VERIFIED":
        return False
    encounters = Encounter.objects.filter(patient_id=patient_id, doctor=doctor, hospital=doctor.hospital)
    for enc in encounters:
        consent = getattr(enc, "consent", None)
        if consent and consent.is_active_now():
            return True
    return False


def _can_read_patient_ocr(user, patient_id) -> bool:
    return _is_owner_patient(user, patient_id) or _doctor_has_consented_access(user, patient_id)


def _deny(request, action, target_type, target_id):
    record_audit_event(
        action=action,
        target_type=target_type,
        target_id=str(target_id),
        actor_user=request.user,
        outcome=AuditLog.Outcome.DENY,
        request=request,
    )
    return Response(ACCESS_DENIED, status=status.HTTP_403_FORBIDDEN)


def _document_metadata(doc: SecureDocument) -> dict:
    ocr = getattr(doc, "ocr_source", None)
    payload = json.loads(decrypt_text(ocr.encrypted_payload)) if ocr else {}
    return {
        "id": str(doc.id),
        "filename": doc.original_filename,
        "media_type": doc.content_type,
        "document_type": ocr.document_type if ocr else "medical_document",
        "document_date": payload.get("document_date"),
        "uploaded_at": doc.created_at.isoformat(),
        "ocr_text": payload.get("ocr_text", ""),
    }


def _draft_response(draft: OCRDraft) -> dict:
    documents = draft.documents.select_related("ocr_source").order_by("created_at")
    return {
        "id": str(draft.id),
        "fields": json.loads(decrypt_text(draft.encrypted_fields)),
        "document_ids": [str(doc.id) for doc in documents],
        "documents": [_document_metadata(doc) for doc in documents],
        "status": draft.status,
        "created_at": draft.created_at.isoformat(),
        "updated_at": draft.updated_at.isoformat(),
        "verified_at": draft.verified_at.isoformat() if draft.verified_at else None,
        "verified_by": draft.verified_by.doctor_code if draft.verified_by else None,
    }


def _optional_number(value):
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError
    return float(value)


def _clean_fields(raw) -> dict:
    """Validate the draft field structure accepted by the original OCR draft API."""
    if not isinstance(raw, dict):
        raise ValueError
    cleaned = {}
    for key, field in raw.items():
        if not isinstance(key, str) or not isinstance(field, dict):
            raise ValueError
        text_values = {name: field.get(name, default) for name, default in (("value", ""), ("original_value", ""), ("status", "missing"))}
        if not all(isinstance(value, str) for value in text_values.values()):
            raise ValueError
        sources = field.get("sources", [])
        if not isinstance(sources, list):
            raise ValueError
        clean_sources = []
        for source in sources:
            if not isinstance(source, dict):
                raise ValueError
            document_id = source.get("document_id")
            if document_id is not None and not isinstance(document_id, str):
                raise ValueError
            if not isinstance(source.get("source_name"), str) or not isinstance(source.get("value"), str):
                raise ValueError
            clean_sources.append(
                {
                    "document_id": document_id,
                    "source_name": source["source_name"],
                    "value": source["value"],
                    "confidence": _optional_number(source.get("confidence")),
                }
            )
        cleaned[key] = {**text_values, "confidence": _optional_number(field.get("confidence")), "sources": clean_sources}
    return cleaned


def _parse_draft_payload(request, patient):
    data = request.data
    if not isinstance(data, dict) or set(data) - {"fields", "document_ids"} or "fields" not in data:
        return None, None, Response({"detail": "Invalid draft payload."}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
    try:
        fields = _clean_fields(data["fields"])
    except ValueError:
        return None, None, Response({"detail": "Invalid draft fields."}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
    document_ids = data.get("document_ids", [])
    if not isinstance(document_ids, list) or not all(isinstance(item, str) for item in document_ids):
        return None, None, Response({"detail": "A source document reference is invalid."}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
    unique_ids = set(document_ids)
    try:
        documents = list(
            SecureDocument.objects.filter(
                id__in=unique_ids,
                owner_type=SecureDocument.OwnerType.PATIENT_RECORD,
                owner_id=patient.id,
                ocr_source__isnull=False,
            )
        )
    except (ValidationError, ValueError):
        documents = []
    if len(documents) != len(unique_ids):
        return None, None, Response({"detail": "A source document reference is invalid."}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
    return fields, documents, None


def _call_ocr_worker(filename, content, content_type, ocr_language, recognized_text):
    token = getattr(settings, "SWASTHIK_OCR_INTERNAL_TOKEN", "")
    if not token:
        return None, Response({"detail": "Server OCR is not configured."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    data = {"ocr_language": ocr_language}
    if recognized_text:
        data["recognized_text"] = recognized_text
    try:
        response = requests.post(
            settings.SWASTHIK_OCR_SERVICE_URL,
            files={"file": (filename, content, content_type)},
            data=data,
            headers={"X-OCR-Internal-Token": token},
            timeout=(5, 180),
        )
    except requests.RequestException:
        return None, Response({"detail": "The OCR service is unavailable."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    if response.status_code != 200:
        try:
            detail = response.json().get("detail")
        except ValueError:
            detail = None
        if response.status_code in (413, 415, 422, 503) and isinstance(detail, str):
            return None, Response({"detail": detail}, status=response.status_code)
        return None, Response({"detail": "The OCR service could not process this document."}, status=status.HTTP_502_BAD_GATEWAY)
    return response.json(), None


class OCRParseView(APIView):
    permission_classes = [IsPatient]

    def post(self, request):
        patient = request.user.patient_profile
        uploaded = request.FILES.get("file")
        if not uploaded:
            return Response({"detail": "Upload a PDF or supported image file."}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        filename = Path(uploaded.name or "document").name[:255]
        content_type = OCR_MEDIA_TYPES.get(Path(filename).suffix.lower())
        if not content_type:
            return Response({"detail": "Upload a PDF or supported image file."}, status=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE)
        if uploaded.size > MAX_OCR_UPLOAD_BYTES:
            return Response({"detail": "The document is larger than the 12 MB upload limit."}, status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
        content = uploaded.read()
        if not content:
            return Response({"detail": "The selected document is empty."}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        ocr_language = request.data.get("ocr_language", "eng")
        if ocr_language not in OCR_LANGUAGES:
            return Response({"detail": "Select English, Hindi, or Hindi and English."}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)

        parsed, error = _call_ocr_worker(
            filename, content, content_type, ocr_language, request.data.get("recognized_text", "")
        )
        if error:
            return error

        document_type = str(parsed.get("document_type") or "medical_document")[:40]
        doc = SecureDocument.create_encrypted(
            owner_type=SecureDocument.OwnerType.PATIENT_RECORD,
            owner_id=patient.id,
            doc_category=DOC_CATEGORY_BY_TYPE.get(document_type, SecureDocument.DocCategory.OTHER),
            original_filename=filename,
            content_type=content_type,
            raw_bytes=content,
            uploaded_by=request.user,
        )
        worker_document_id = parsed.get("document_id")
        fields = parsed.get("fields") or {}
        for field in fields.values():
            for source in field.get("sources", []):
                if source.get("document_id") == worker_document_id:
                    source["document_id"] = str(doc.id)
        OCRSourceDocument.objects.create(
            document=doc,
            patient=patient,
            document_type=document_type,
            encrypted_payload=encrypt_text(
                json.dumps(
                    {"ocr_text": parsed.get("ocr_text", ""), "document_date": parsed.get("document_date")},
                    ensure_ascii=False,
                )
            ),
        )
        record_audit_event(
            action="OCR_DOCUMENT_PARSED",
            target_type="SecureDocument",
            target_id=str(doc.id),
            actor_user=request.user,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
            metadata={"document_type": document_type},
        )
        return Response(
            {
                "document_id": str(doc.id),
                "filename": filename,
                "document_type": document_type,
                "document_date": parsed.get("document_date"),
                "uploaded_at": doc.created_at.isoformat(),
                "ocr_text": parsed.get("ocr_text", ""),
                "fields": fields,
            }
        )


def _get_readable_ocr_document(request, document_id):
    doc = SecureDocument.objects.select_related("ocr_source").filter(id=document_id, ocr_source__isnull=False).first()
    if not doc or not _can_read_patient_ocr(request.user, doc.owner_id):
        return None, _deny(request, "OCR_DOCUMENT_ACCESS_DENIED", "SecureDocument", document_id)
    return doc, None


class OCRDocumentDetailView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request, document_id):
        doc, error = _get_readable_ocr_document(request, document_id)
        if error:
            return error
        return Response(_document_metadata(doc))


class OCRDocumentFileView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request, document_id):
        doc, error = _get_readable_ocr_document(request, document_id)
        if error:
            return error
        record_audit_event(
            action="DOCUMENT_ACCESSED",
            target_type="SecureDocument",
            target_id=str(doc.id),
            actor_user=request.user,
            hospital=doc.hospital,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
            metadata={"owner_type": doc.owner_type, "category": doc.doc_category, "via": "ocr"},
        )
        response = HttpResponse(doc.get_decrypted_bytes(), content_type=doc.content_type)
        response["Content-Disposition"] = f'inline; filename="{doc.original_filename}"'
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "no-store"
        return response


class OCRDraftCreateView(APIView):
    permission_classes = [IsPatient]

    def post(self, request):
        patient = request.user.patient_profile
        fields, documents, error = _parse_draft_payload(request, patient)
        if error:
            return error
        draft = OCRDraft.objects.create(patient=patient, encrypted_fields=encrypt_text(json.dumps(fields, ensure_ascii=False)))
        draft.documents.set(documents)
        record_audit_event(
            action="OCR_DRAFT_CREATED",
            target_type="OCRDraft",
            target_id=str(draft.id),
            actor_user=request.user,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
        )
        return Response(_draft_response(draft), status=status.HTTP_201_CREATED)


class OCRDraftDetailView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request, draft_id):
        draft = OCRDraft.objects.filter(id=draft_id).first()
        if not draft or not _can_read_patient_ocr(request.user, draft.patient_id):
            return _deny(request, "OCR_DRAFT_ACCESS_DENIED", "OCRDraft", draft_id)
        if request.user.role == "DOCTOR":
            record_audit_event(
                action="DOCTOR_VIEWED_OCR_DRAFT",
                target_type="OCRDraft",
                target_id=str(draft.id),
                actor_user=request.user,
                hospital=request.user.doctor_profile.hospital,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
            )
        return Response(_draft_response(draft))

    def put(self, request, draft_id):
        draft = OCRDraft.objects.filter(id=draft_id).first()
        if not draft or not _is_owner_patient(request.user, draft.patient_id):
            return _deny(request, "OCR_DRAFT_ACCESS_DENIED", "OCRDraft", draft_id)
        if draft.status != OCRDraft.Status.DRAFT:
            return Response(
                {"detail": "Verified records cannot be changed through the draft endpoint."},
                status=status.HTTP_409_CONFLICT,
            )
        updated_fields, documents, error = _parse_draft_payload(request, draft.patient)
        if error:
            return error
        previous_fields = json.loads(decrypt_text(draft.encrypted_fields))
        for key, field in updated_fields.items():
            previous = previous_fields.get(key, {})
            if previous.get("original_value"):
                field["original_value"] = previous["original_value"]
            elif field.get("value") != field.get("original_value"):
                field["original_value"] = ""
                field["status"] = "corrected"
        draft.encrypted_fields = encrypt_text(json.dumps(updated_fields, ensure_ascii=False))
        draft.save(update_fields=["encrypted_fields", "updated_at"])
        draft.documents.set(documents)
        record_audit_event(
            action="OCR_DRAFT_UPDATED",
            target_type="OCRDraft",
            target_id=str(draft.id),
            actor_user=request.user,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
        )
        return Response(_draft_response(draft))


class OCRDraftVerifyView(APIView):
    permission_classes = [IsDoctor]

    def post(self, request, draft_id):
        draft = OCRDraft.objects.filter(id=draft_id).first()
        if not draft or not _doctor_has_consented_access(request.user, draft.patient_id):
            return _deny(request, "OCR_DRAFT_VERIFY_DENIED", "OCRDraft", draft_id)
        if draft.status == OCRDraft.Status.VERIFIED:
            return Response({"detail": "This record has already been verified."}, status=status.HTTP_409_CONFLICT)
        fields = json.loads(decrypt_text(draft.encrypted_fields))
        missing = [key for key in REQUIRED_VERIFICATION_FIELDS if not str(fields.get(key, {}).get("value", "")).strip()]
        if missing:
            return Response(
                {"detail": f"Complete required details before verification: {', '.join(missing)}."},
                status=status.HTTP_409_CONFLICT,
            )
        doctor = request.user.doctor_profile
        draft.status = OCRDraft.Status.VERIFIED
        draft.verified_at = timezone.now()
        draft.verified_by = doctor
        draft.save(update_fields=["status", "verified_at", "verified_by", "updated_at"])
        record_audit_event(
            action="OCR_DRAFT_VERIFIED",
            target_type="OCRDraft",
            target_id=str(draft.id),
            actor_user=request.user,
            hospital=doctor.hospital,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
        )
        return Response(_draft_response(draft))
