"""Doctor onboarding application, verified Doctor profile, and OPD schedule models."""

import uuid
from django.conf import settings
from django.db import models

from hospitals.models import Department, Hospital


class DoctorApplication(models.Model):
    class VerificationStatus(models.TextChoices):
        PENDING_VERIFICATION = "PENDING_VERIFICATION", "Pending Verification"
        UNDER_REVIEW = "UNDER_REVIEW", "Under Review"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"
        SUSPENDED = "SUSPENDED", "Suspended"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    application_number = models.CharField(max_length=24, unique=True, db_index=True)
    hospital = models.ForeignKey(
        Hospital,
        on_delete=models.CASCADE,
        related_name="doctor_applications",
    )
    department = models.ForeignKey(
        Department,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="doctor_applications",
    )
    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=24)
    email = models.EmailField()
    medical_registration_number = models.CharField(max_length=80, db_index=True)
    registration_authority = models.CharField(max_length=150)
    specialization = models.CharField(max_length=120)
    qualification = models.CharField(max_length=180)
    registry_verified = models.BooleanField(default=False)
    doctor_details = models.JSONField(default=dict, blank=True)
    verification_status = models.CharField(
        max_length=24,
        choices=VerificationStatus.choices,
        default=VerificationStatus.PENDING_VERIFICATION,
        db_index=True,
    )
    verification_notes = models.TextField(blank=True, default="")
    rejection_reason = models.TextField(blank=True, default="")
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="submitted_doctor_applications",
    )
    submitted_at = models.DateTimeField(auto_now_add=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_doctor_applications",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "sw_doctor_applications"
        ordering = ["-submitted_at"]


class Doctor(models.Model):
    class VerificationStatus(models.TextChoices):
        PENDING_ACTIVATION = "PENDING_ACTIVATION", "Pending Activation"
        APPROVED = "APPROVED", "Approved"
        SUSPENDED = "SUSPENDED", "Suspended"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="doctor_profile",
    )
    doctor_code = models.CharField(max_length=28, unique=True, db_index=True)
    medical_registration_number = models.CharField(max_length=80, unique=True)
    registration_authority = models.CharField(max_length=150)
    specialization = models.CharField(max_length=120)
    qualification = models.CharField(max_length=180, blank=True, default="")
    hospital = models.ForeignKey(
        Hospital,
        on_delete=models.PROTECT,
        related_name="doctors",
    )
    department = models.ForeignKey(
        Department,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="doctors",
    )
    application = models.OneToOneField(
        DoctorApplication,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="doctor",
    )
    verification_status = models.CharField(
        max_length=24,
        choices=VerificationStatus.choices,
        default=VerificationStatus.PENDING_ACTIVATION,
        db_index=True,
    )
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="verified_doctors",
    )
    verified_at = models.DateTimeField()
    is_available = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sw_doctors"
        indexes = [
            models.Index(fields=["hospital", "verification_status"]),
            models.Index(fields=["specialization"]),
        ]

    def __str__(self) -> str:
        return f"{self.doctor_code} - {self.user.full_name}"


class DoctorSchedule(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE, related_name="schedules")
    day_of_week = models.PositiveSmallIntegerField()  # 0=Mon .. 6=Sun
    start_time = models.TimeField()
    end_time = models.TimeField()
    slot_duration_minutes = models.PositiveSmallIntegerField(default=10)
    max_patients = models.PositiveSmallIntegerField(default=40)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "sw_doctor_schedules"
        constraints = [
            models.UniqueConstraint(
                fields=["doctor", "day_of_week", "start_time"],
                name="uq_doctor_schedule_slot",
            )
        ]
