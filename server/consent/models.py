"""Encounter-specific patient consent lifecycle model."""

import uuid
from django.db import models
from django.utils import timezone

from encounters.models import Encounter
from patients.models import Patient


class Consent(models.Model):
    class State(models.TextChoices):
        NOT_GIVEN = "NOT_GIVEN", "Not Given"
        ACTIVE = "ACTIVE", "Active"
        DECLINED = "DECLINED", "Declined"
        REVOKED = "REVOKED", "Revoked"
        EXPIRED = "EXPIRED", "Expired"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    encounter = models.OneToOneField(Encounter, on_delete=models.CASCADE, related_name="consent")
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name="consents")
    notice_version = models.CharField(max_length=24, default="1.0")
    language = models.CharField(max_length=8, default="en")
    state = models.CharField(max_length=20, choices=State.choices, default=State.ACTIVE)
    granted_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "sw_consents"

    def is_active_now(self) -> bool:
        if self.state != self.State.ACTIVE:
            return False
        if self.expires_at and timezone.now() >= self.expires_at:
            self.state = self.State.EXPIRED
            self.save(update_fields=["state"])
            return False
        return True
