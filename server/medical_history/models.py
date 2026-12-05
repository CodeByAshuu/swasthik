"""OPD Consultation records and Prescriptions scoped strictly by Encounter & Doctor assignment."""

import uuid
from django.db import models

from doctors.models import Doctor
from encounters.models import Encounter
from hospitals.models import Hospital
from patients.models import Patient


class ConsultationRecord(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    encounter = models.OneToOneField(
        Encounter, on_delete=models.CASCADE, related_name="consultation"
    )
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name="consultations")
    hospital = models.ForeignKey(Hospital, on_delete=models.PROTECT, related_name="consultations")
    doctor = models.ForeignKey(Doctor, on_delete=models.PROTECT, related_name="consultations")
    symptoms_summary = models.TextField(blank=True, default="")
    clinical_notes = models.TextField(blank=True, default="")
    diagnosis = models.TextField(blank=True, default="")
    vitals = models.JSONField(default=dict, blank=True)
    follow_up_date = models.DateField(null=True, blank=True)
    is_finalized = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "sw_consultation_records"


class Prescription(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    consultation = models.ForeignKey(
        ConsultationRecord, on_delete=models.CASCADE, related_name="prescriptions"
    )
    medication_name = models.CharField(max_length=150)
    dosage = models.CharField(max_length=80)
    frequency = models.CharField(max_length=80)
    duration_days = models.PositiveSmallIntegerField(default=5)
    instructions = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sw_prescriptions"
