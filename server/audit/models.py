"""Tamper-evident hash-chained AuditLog model and helper."""

import json
import uuid
from django.conf import settings
from django.db import models, transaction
from django.utils import timezone

from common.crypto import sha256_hex
from common.rate_limit import get_client_ip
from hospitals.models import Hospital


class AuditLog(models.Model):
    class Outcome(models.TextChoices):
        ALLOW = "ALLOW", "Allow"
        DENY = "DENY", "Deny"
        INFO = "INFO", "Info"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sequence_number = models.BigIntegerField(unique=True, db_index=True)
    actor_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_events",
    )
    actor_identifier = models.CharField(max_length=120, blank=True, default="")
    action = models.CharField(max_length=100, db_index=True)
    target_type = models.CharField(max_length=64, db_index=True)
    target_id = models.CharField(max_length=64, blank=True, default="")
    hospital = models.ForeignKey(
        Hospital, on_delete=models.SET_NULL, null=True, blank=True, related_name="audit_logs"
    )
    outcome = models.CharField(max_length=16, choices=Outcome.choices, default=Outcome.INFO)
    ip_address = models.CharField(max_length=64, blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)
    timestamp = models.DateTimeField(default=timezone.now, db_index=True)
    prev_hash = models.CharField(max_length=64)
    hash = models.CharField(max_length=64, unique=True)

    class Meta:
        db_table = "sw_audit_logs"
        ordering = ["-sequence_number"]
        indexes = [
            models.Index(fields=["hospital", "timestamp"]),
            models.Index(fields=["action", "timestamp"]),
        ]


def record_audit_event(
    *,
    action: str,
    target_type: str,
    target_id: str = "",
    actor_user=None,
    actor_identifier: str = "",
    hospital=None,
    outcome: str = AuditLog.Outcome.INFO,
    request=None,
    metadata: dict | None = None,
) -> AuditLog:
    """Append an entry to the SHA-256 hash-chained audit log safely inside a transaction."""
    ip_address = get_client_ip(request) if request is not None else "system"
    clean_meta = dict(metadata or {})
    # Never allow secret fields in audit logs
    for forbidden in ("password", "otp", "token", "secret"):
        clean_meta.pop(forbidden, None)

    ts = timezone.now()
    with transaction.atomic():
        last_entry = AuditLog.objects.select_for_update().order_by("-sequence_number").first()
        seq = (last_entry.sequence_number + 1) if last_entry else 1
        prev_hash = last_entry.hash if last_entry else ("0" * 64)

        payload = {
            "seq": seq,
            "actor_id": str(actor_user.id) if actor_user else actor_identifier,
            "action": action,
            "target_type": target_type,
            "target_id": str(target_id),
            "hospital_id": str(hospital.id) if hospital else "",
            "outcome": outcome,
            "ip_address": ip_address,
            "timestamp": ts.isoformat(),
            "metadata": clean_meta,
        }
        canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
        entry_hash = sha256_hex(f"{prev_hash}{canonical}")

        return AuditLog.objects.create(
            sequence_number=seq,
            actor_user=actor_user if (actor_user and getattr(actor_user, "is_authenticated", False)) else None,
            actor_identifier=actor_identifier or (actor_user.login_id if actor_user and getattr(actor_user, "is_authenticated", False) else "anonymous"),
            action=action,
            target_type=target_type,
            target_id=str(target_id),
            hospital=hospital,
            outcome=outcome,
            ip_address=ip_address,
            metadata=clean_meta,
            timestamp=ts,
            prev_hash=prev_hash,
            hash=entry_hash,
        )
