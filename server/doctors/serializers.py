"""Serializers for Doctor onboarding, verification, schedules, and directories."""

from rest_framework import serializers
from common.crypto import normalize_phone
from .models import Doctor, DoctorApplication, DoctorSchedule


class DoctorApplicationCreateSerializer(serializers.ModelSerializer):
    department_id = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = DoctorApplication
        fields = [
            "full_name",
            "phone",
            "email",
            "medical_registration_number",
            "registration_authority",
            "specialization",
            "qualification",
            "department_id",
        ]

    def validate_phone(self, value):
        norm = normalize_phone(value)
        if not norm or len(norm) < 10:
            raise serializers.ValidationError("Enter a valid phone number.")
        return norm


class DoctorApplicationReviewSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["START_REVIEW", "APPROVE", "REJECT"])
    registry_verified = serializers.BooleanField(required=False, default=True)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    rejection_reason = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if attrs["action"] == "REJECT" and not attrs.get("rejection_reason", "").strip():
            raise serializers.ValidationError({"rejection_reason": "Rejection reason is required."})
        return attrs


class DoctorScheduleSerializer(serializers.ModelSerializer):
    class Meta:
        model = DoctorSchedule
        fields = [
            "id",
            "day_of_week",
            "start_time",
            "end_time",
            "slot_duration_minutes",
            "max_patients",
            "is_active",
        ]
        read_only_fields = ["id"]

    def validate_day_of_week(self, val):
        if val < 0 or val > 6:
            raise serializers.ValidationError("day_of_week must be between 0 (Mon) and 6 (Sun).")
        return val


class DoctorStatusUpdateSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["SUSPEND", "REACTIVATE", "ASSIGN_DEPARTMENT"])
    department_id = serializers.UUIDField(required=False, allow_null=True)
    reason = serializers.CharField(required=False, allow_blank=True, default="")
