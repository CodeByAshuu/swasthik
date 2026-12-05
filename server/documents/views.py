"""Private encrypted document validation and RBAC-gated streaming download."""

from django.http import HttpResponse
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from audit.models import AuditLog, record_audit_event
from common.permissions import IsActiveAuthenticated
from consent.models import Consent
from encounters.models import Encounter

from .models import SecureDocument

ALLOWED_MIME_TYPES = {
    "application/pdf": b"%PDF",
    "image/jpeg": b"\xff\xd8\xff",
    "image/png": b"\x89PNG",
}
MAX_DOCUMENT_BYTES = 5 * 1024 * 1024  # 5 MB


def validate_and_store_uploaded_document(
    *,
    uploaded_file,
    owner_type: str,
    owner_id,
    doc_category: str,
    hospital=None,
    uploaded_by=None,
) -> SecureDocument:
    """Validate file size, MIME type, and magic header before encrypting at rest."""
    if uploaded_file.size > MAX_DOCUMENT_BYTES:
        raise exceptions.ValidationError("Document exceeds the 5 MB file size limit.")

    content_type = (uploaded_file.content_type or "").lower().split(";")[0].strip()
    if content_type not in ALLOWED_MIME_TYPES:
        raise exceptions.ValidationError("Only PDF, JPEG, and PNG documents are accepted.")

    raw_bytes = uploaded_file.read()
    expected_magic = ALLOWED_MIME_TYPES[content_type]
    if not raw_bytes.startswith(expected_magic):
        raise exceptions.ValidationError("File content does not match the declared document format.")

    return SecureDocument.create_encrypted(
        owner_type=owner_type,
        owner_id=owner_id,
        doc_category=doc_category,
        original_filename=uploaded_file.name,
        content_type=content_type,
        raw_bytes=raw_bytes,
        hospital=hospital,
        uploaded_by=uploaded_by,
    )


def _user_can_access_document(user: User, doc: SecureDocument) -> bool:
    if doc.owner_type == SecureDocument.OwnerType.HOSPITAL_APPLICATION:
        return user.role == User.Role.SUPER_ADMIN

    if doc.owner_type == SecureDocument.OwnerType.DOCTOR_APPLICATION:
        if user.role == User.Role.SUPER_ADMIN:
            return True
        if user.role == User.Role.HOSPITAL_ADMIN and hasattr(user, "hospital_admin_profile"):
            return str(user.hospital_admin_profile.hospital_id) == str(doc.hospital_id)
        return False

    if doc.owner_type == SecureDocument.OwnerType.PATIENT_RECORD:
        if user.role == User.Role.PATIENT and hasattr(user, "patient_profile"):
            return str(user.patient_profile.id) == str(doc.owner_id)
        if user.role == User.Role.DOCTOR and hasattr(user, "doctor_profile"):
            doctor = user.doctor_profile
            if doctor.verification_status != "APPROVED" or doctor.hospital.verification_status != "VERIFIED":
                return False
            encounters = Encounter.objects.filter(
                patient_id=doc.owner_id,
                doctor=doctor,
                hospital=doctor.hospital,
            )
            for enc in encounters:
                consent = getattr(enc, "consent", None)
                if consent and consent.is_active_now():
                    return True
            return False
        return False

    return False


class DocumentDownloadView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request, doc_id):
        doc = SecureDocument.objects.filter(id=doc_id).first()
        if not doc or not _user_can_access_document(request.user, doc):
            record_audit_event(
                action="DOCUMENT_ACCESS_DENIED",
                target_type="SecureDocument",
                target_id=str(doc_id),
                actor_user=request.user,
                hospital=doc.hospital if doc else None,
                outcome=AuditLog.Outcome.DENY,
                request=request,
            )
            return Response({"detail": "Document not found or access denied."}, status=status.HTTP_403_FORBIDDEN)

        raw_bytes = doc.get_decrypted_bytes()
        record_audit_event(
            action="DOCUMENT_ACCESSED",
            target_type="SecureDocument",
            target_id=str(doc.id),
            actor_user=request.user,
            hospital=doc.hospital,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
            metadata={"owner_type": doc.owner_type, "category": doc.doc_category},
        )
        response = HttpResponse(raw_bytes, content_type=doc.content_type)
        response["Content-Disposition"] = f'inline; filename="{doc.original_filename}"'
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "no-store"
        return response
