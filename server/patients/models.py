"""Patient profile model with collision-safe non-sequential patient_code."""

import uuid
from django.conf import settings
from django.db import models


class Patient(models.Model):
    class Gender(models.TextChoices):
        FEMALE = "FEMALE", "Female"
        MALE = "MALE", "Male"
        OTHER = "OTHER", "Other"
        PREFER_NOT_TO_SAY = "PREFER_NOT_TO_SAY", "Prefer not to say"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="patient_profile",
    )
    patient_code = models.CharField(max_length=20, unique=True, db_index=True)
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(
        max_length=24, choices=Gender.choices, default=Gender.PREFER_NOT_TO_SAY
    )
    address = models.TextField(blank=True, default="")
    blood_group = models.CharField(max_length=8, blank=True, default="")
    emergency_contact = models.CharField(max_length=24, blank=True, default="")
    medical_profile = models.JSONField(default=dict, blank=True)
    consent_acknowledged = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sw_patients"

    def __str__(self) -> str:
        return f"{self.patient_code} - {self.user.full_name}"
