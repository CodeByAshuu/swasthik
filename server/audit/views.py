"""Audit Log views and SHA-256 hash-chain integrity verifier."""

import json
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from common.crypto import sha256_hex
from common.permissions import IsActiveAuthenticated, IsSuperAdmin
from .models import AuditLog


class AuditLogListView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request):
        user = request.user
        if user.role == User.Role.SUPER_ADMIN:
            qs = AuditLog.objects.select_related("hospital").all()
            hospital_id = request.query_params.get("hospital_id")
            if hospital_id:
                qs = qs.filter(hospital_id=hospital_id)
        elif user.role == User.Role.HOSPITAL_ADMIN and hasattr(user, "hospital_admin_profile"):
            qs = AuditLog.objects.select_related("hospital").filter(
                hospital=user.hospital_admin_profile.hospital
            )
        else:
            return Response({"detail": "Audit log access requires Admin authorization."}, status=status.HTTP_403_FORBIDDEN)

        action = (request.query_params.get("action") or "").strip()
        outcome = (request.query_params.get("outcome") or "").strip()
        if action:
            qs = qs.filter(action__icontains=action)
        if outcome:
            qs = qs.filter(outcome=outcome)

        items = [
            {
                "id": str(entry.id),
                "sequence_number": entry.sequence_number,
                "actor": entry.actor_identifier,
                "action": entry.action,
                "target_type": entry.target_type,
                "target_id": entry.target_id,
                "hospital_code": entry.hospital.hospital_code if entry.hospital else None,
                "outcome": entry.outcome,
                "ip_address": entry.ip_address,
                "timestamp": entry.timestamp.isoformat(),
                "metadata": entry.metadata,
                "hash": entry.hash[:16] + "...",
            }
            for entry in qs[:100]
        ]
        return Response({"logs": items})


class AuditChainVerifyView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        entries = AuditLog.objects.order_by("sequence_number")
        expected_prev = "0" * 64
        verified_count = 0
        for entry in entries:
            if entry.prev_hash != expected_prev:
                return Response(
                    {"valid": False, "broken_at_sequence": entry.sequence_number, "reason": "prev_hash mismatch"},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )
            payload = {
                "seq": entry.sequence_number,
                "actor_id": str(entry.actor_user_id) if entry.actor_user_id else entry.actor_identifier,
                "action": entry.action,
                "target_type": entry.target_type,
                "target_id": entry.target_id,
                "hospital_id": str(entry.hospital_id) if entry.hospital_id else "",
                "outcome": entry.outcome,
                "ip_address": entry.ip_address,
                "timestamp": entry.timestamp.isoformat(),
                "metadata": entry.metadata,
            }
            canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
            recomputed = sha256_hex(f"{expected_prev}{canonical}")
            if recomputed != entry.hash:
                return Response(
                    {"valid": False, "broken_at_sequence": entry.sequence_number, "reason": "hash mismatch"},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )
            expected_prev = entry.hash
            verified_count += 1
        return Response({"valid": True, "verified_entries": verified_count})
