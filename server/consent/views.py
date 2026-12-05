"""Encounter consent grant/revocation endpoints strictly for the Encounter's Patient."""

from datetime import timedelta
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.models import AuditLog, record_audit_event
from common.permissions import IsPatient
from encounters.models import Encounter
from .models import Consent


class EncounterConsentToggleView(APIView):
    permission_classes = [IsPatient]

    def post(self, request, encounter_id):
        patient = request.user.patient_profile
        enc = Encounter.objects.select_related("hospital").filter(id=encounter_id, patient=patient).first()
        if not enc:
            return Response({"detail": "Encounter not found."}, status=status.HTTP_404_NOT_FOUND)

        action = (request.data.get("action") or "GRANT").upper()
        consent, _ = Consent.objects.get_or_create(encounter=enc, defaults={"patient": patient})

        if action == "REVOKE":
            consent.state = Consent.State.REVOKED
            consent.revoked_at = timezone.now()
            consent.save(update_fields=["state", "revoked_at"])
            record_audit_event(
                action="CONSENT_REVOKED",
                target_type="Encounter",
                target_id=str(enc.id),
                actor_user=request.user,
                hospital=enc.hospital,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
            )
            return Response({"state": consent.state, "detail": "Consent revoked immediately."})

        if consent.state in (Consent.State.REVOKED, Consent.State.DECLINED, Consent.State.EXPIRED):
            return Response(
                {"detail": "Terminal consent states cannot be reactivated. Book a new encounter if needed."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        consent.state = Consent.State.ACTIVE
        consent.granted_at = timezone.now()
        consent.expires_at = timezone.now() + timedelta(days=7)
        consent.save(update_fields=["state", "granted_at", "expires_at"])
        record_audit_event(
            action="CONSENT_GRANTED",
            target_type="Encounter",
            target_id=str(enc.id),
            actor_user=request.user,
            hospital=enc.hospital,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
        )
        return Response({"state": consent.state, "detail": "Consent is active for the assigned doctor."})
