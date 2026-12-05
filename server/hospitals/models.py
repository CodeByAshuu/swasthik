"""Hospital, HospitalApplication, Department, and HospitalAdmin models."""

import uuid
from django.conf import settings
from django.db import models


class Hospital(models.Model):
    class VerificationStatus(models.TextChoices):
        VERIFIED = "VERIFIED", "Verified"
        SUSPENDED = "SUSPENDED", "Suspended"

    class HospitalType(models.TextChoices):
        MEDICAL_COLLEGE = "MEDICAL_COLLEGE", "Government Medical College"
        DISTRICT_HOSPITAL = "DISTRICT_HOSPITAL", "District Hospital"
        CHC = "CHC", "Community Health Centre (CHC)"
        PHC = "PHC", "Primary Health Centre (PHC)"
        AIIMS_TERTIARY = "AIIMS_TERTIARY", "Tertiary / AIIMS"
        SPECIALTY = "SPECIALTY", "Government Specialty Hospital"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    hospital_code = models.CharField(max_length=20, unique=True, db_index=True)
    hospital_name = models.CharField(max_length=200)
    registration_number = models.CharField(max_length=120, unique=True)
    hospital_type = models.CharField(max_length=32, choices=HospitalType.choices)
    address = models.TextField()
    state = models.CharField(max_length=100)
    district = models.CharField(max_length=100)
    city = models.CharField(max_length=100)
    official_email = models.EmailField()
    official_phone = models.CharField(max_length=24)
    verification_status = models.CharField(
        max_length=20,
        choices=VerificationStatus.choices,
        default=VerificationStatus.VERIFIED,
        db_index=True,
    )
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="verified_hospitals",
    )
    verified_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sw_hospitals"
        indexes = [
            models.Index(fields=["state", "district"]),
            models.Index(fields=["verification_status"]),
        ]

    def __str__(self) -> str:
        return f"{self.hospital_code} - {self.hospital_name}"


class HospitalApplication(models.Model):
    class VerificationStatus(models.TextChoices):
        PENDING_VERIFICATION = "PENDING_VERIFICATION", "Pending Verification"
        ADDITIONAL_DOCS_REQUESTED = "ADDITIONAL_DOCS_REQUESTED", "Additional Documents Requested"
        VERIFIED = "VERIFIED", "Verified"
        REJECTED = "REJECTED", "Rejected"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    application_number = models.CharField(max_length=24, unique=True, db_index=True)
    hospital_name = models.CharField(max_length=200)
    hospital_type = models.CharField(max_length=32, choices=Hospital.HospitalType.choices)
    registration_number = models.CharField(max_length=120, db_index=True)
    address = models.TextField()
    state = models.CharField(max_length=100)
    district = models.CharField(max_length=100)
    city = models.CharField(max_length=100)
    official_phone = models.CharField(max_length=24)
    official_email = models.EmailField()
    representative_name = models.CharField(max_length=150)
    representative_designation = models.CharField(max_length=120)
    applicant_details = models.JSONField(default=dict, blank=True)
    hospital_details = models.JSONField(default=dict, blank=True)
    verification_status = models.CharField(
        max_length=32,
        choices=VerificationStatus.choices,
        default=VerificationStatus.PENDING_VERIFICATION,
        db_index=True,
    )
    verification_notes = models.TextField(blank=True, default="")
    rejection_reason = models.TextField(blank=True, default="")
    submitted_at = models.DateTimeField(auto_now_add=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_hospital_applications",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    hospital = models.OneToOneField(
        Hospital,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="application",
    )

    class Meta:
        db_table = "sw_hospital_applications"
        ordering = ["-submitted_at"]


class Department(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, related_name="departments")
    name = models.CharField(max_length=120)
    code = models.CharField(max_length=24)
    opd_room = models.CharField(max_length=40, blank=True, default="")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sw_departments"
        constraints = [
            models.UniqueConstraint(fields=["hospital", "name"], name="uq_dept_hospital_name"),
            models.UniqueConstraint(fields=["hospital", "code"], name="uq_dept_hospital_code"),
        ]

    def __str__(self) -> str:
        return f"{self.hospital.hospital_code} - {self.name}"


class HospitalAdmin(models.Model):
    class Status(models.TextChoices):
        PENDING_ACTIVATION = "PENDING_ACTIVATION", "Pending Activation"
        ACTIVE = "ACTIVE", "Active"
        SUSPENDED = "SUSPENDED", "Suspended"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="hospital_admin_profile",
    )
    hospital = models.ForeignKey(
        Hospital,
        on_delete=models.CASCADE,
        related_name="hospital_admins",
    )
    designation = models.CharField(max_length=120, default="Hospital Administrator")
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="provisioned_hospital_admins",
    )
    assigned_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(
        max_length=24,
        choices=Status.choices,
        default=Status.PENDING_ACTIVATION,
    )

    class Meta:
        db_table = "sw_hospital_admins"
