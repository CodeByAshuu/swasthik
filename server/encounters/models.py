"""Clinical Encounter linking Patient, Hospital, Doctor, and Appointment."""

import uuid
from django.db import models

from appointments.models import Appointment
from doctors.models import Doctor
from hospitals.models import Hospital
from patients.models import Patient


class Encounter(models.Model):
    class Status(models.TextChoices):
        CREATED = "CREATED", "Created"
        HISTORY_COMPLETED = "HISTORY_COMPLETED", "History Completed"
        IN_CONSULTATION = "IN_CONSULTATION", "In Consultation"
        COMPLETED = "COMPLETED", "Completed"
        CLOSED = "CLOSED", "Closed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    appointment = models.OneToOneField(
        Appointment, on_delete=models.CASCADE, related_name="encounter"
    )
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name="encounters")
    hospital = models.ForeignKey(Hospital, on_delete=models.PROTECT, related_name="encounters")
    doctor = models.ForeignKey(Doctor, on_delete=models.PROTECT, related_name="encounters")
    status = models.CharField(
        max_length=24, choices=Status.choices, default=Status.CREATED, db_index=True
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sw_encounters"
        ordering = ["-created_at"]
