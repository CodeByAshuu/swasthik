"""Private encrypted document storage metadata and encrypted payload."""

import hashlib
import uuid
from django.conf import settings
from django.db import models

from common.crypto import decrypt_bytes, encrypt_bytes
from hospitals.models import Hospital


class SecureDocument(models.Model):
    class OwnerType(models.TextChoices):
        HOSPITAL_APPLICATION = "HOSPITAL_APPLICATION", "Hospital Application"
        DOCTOR_APPLICATION = "DOCTOR_APPLICATION", "Doctor Application"
        PATIENT_RECORD = "PATIENT_RECORD", "Patient Medical Record"

    class DocCategory(models.TextChoices):
        HOSPITAL_REG = "HOSPITAL_REG", "Hospital Registration Certificate"
        HOSPITAL_SUPPORTING = "HOSPITAL_SUPPORTING", "Hospital Supporting Document"
        DOCTOR_ID_PROOF = "DOCTOR_ID_PROOF", "Doctor Identity Proof"
        DOCTOR_MED_REG = "DOCTOR_MED_REG", "Medical Registration Certificate"
        DOCTOR_QUALIFICATION = "DOCTOR_QUALIFICATION", "Qualification Certificate"
        PRESCRIPTION = "PRESCRIPTION", "Prescription"
        LAB_REPORT = "LAB_REPORT", "Lab Report"
        OTHER = "OTHER", "Other"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner_type = models.CharField(max_length=32, choices=OwnerType.choices, db_index=True)
    owner_id = models.UUIDField(db_index=True)
    hospital = models.ForeignKey(
        Hospital, on_delete=models.SET_NULL, null=True, blank=True, related_name="documents"
    )
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_documents",
    )
    doc_category = models.CharField(max_length=32, choices=DocCategory.choices)
    original_filename = models.CharField(max_length=255)
    content_type = models.CharField(max_length=100)
    file_size = models.PositiveIntegerField()
    encrypted_content = models.BinaryField()
    sha256_checksum = models.CharField(max_length=64)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sw_secure_documents"
        indexes = [
            models.Index(fields=["owner_type", "owner_id"]),
        ]

    @classmethod
    def create_encrypted(
        cls,
        *,
        owner_type: str,
        owner_id,
        doc_category: str,
        original_filename: str,
        content_type: str,
        raw_bytes: bytes,
        hospital=None,
        uploaded_by=None,
    ):
        checksum = hashlib.sha256(raw_bytes).hexdigest()
        encrypted = encrypt_bytes(raw_bytes)
        return cls.objects.create(
            owner_type=owner_type,
            owner_id=owner_id,
            hospital=hospital,
            uploaded_by=uploaded_by,
            doc_category=doc_category,
            original_filename=original_filename[:255],
            content_type=content_type,
            file_size=len(raw_bytes),
            encrypted_content=encrypted,
            sha256_checksum=checksum,
        )

    def get_decrypted_bytes(self) -> bytes:
        return decrypt_bytes(bytes(self.encrypted_content))
