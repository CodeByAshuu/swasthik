"""Serializers for hospital applications, verification, departments, and Hospital Admins."""

from rest_framework import serializers
from common.crypto import normalize_phone
from .models import Department, Hospital, HospitalAdmin, HospitalApplication


class HospitalApplicationCreateSerializer(serializers.ModelSerializer):
    issuing_authority = serializers.CharField(required=False, allow_blank=True, default="", max_length=160)
    registration_date = serializers.CharField(required=False, allow_blank=True, default="", max_length=40)
    pin_code = serializers.CharField(required=False, allow_blank=True, default="", max_length=12)
    bed_capacity = serializers.CharField(required=False, allow_blank=True, default="", max_length=40)
    opd_specialties = serializers.CharField(required=False, allow_blank=True, default="", max_length=300)
    representative_govt_id = serializers.CharField(required=False, allow_blank=True, default="", max_length=80)
    document_notes = serializers.CharField(required=False, allow_blank=True, default="", max_length=500)

    class Meta:
        model = HospitalApplication
        fields = [
            "hospital_name",
            "hospital_type",
            "registration_number",
            "address",
            "state",
            "district",
            "city",
            "official_phone",
            "official_email",
            "representative_name",
            "representative_designation",
            "issuing_authority",
            "registration_date",
            "pin_code",
            "bed_capacity",
            "opd_specialties",
            "representative_govt_id",
            "document_notes",
        ]

    def validate_official_phone(self, value):
        norm = normalize_phone(value)
        if not norm or len(norm) < 10:
            raise serializers.ValidationError("Enter a valid official contact number.")
        return norm


class HospitalApplicationReviewSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["APPROVE", "REJECT", "REQUEST_DOCS"])
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    rejection_reason = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if attrs["action"] == "REJECT" and not attrs.get("rejection_reason", "").strip():
            raise serializers.ValidationError({"rejection_reason": "Rejection reason is required."})
        return attrs


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ["id", "name", "code", "opd_room", "is_active", "created_at"]
        read_only_fields = ["id", "created_at"]


class HospitalSerializer(serializers.ModelSerializer):
    departments = DepartmentSerializer(many=True, read_only=True)

    class Meta:
        model = Hospital
        fields = [
            "id",
            "hospital_code",
            "hospital_name",
            "registration_number",
            "hospital_type",
            "address",
            "state",
            "district",
            "city",
            "official_email",
            "official_phone",
            "verification_status",
            "verified_at",
            "created_at",
            "departments",
        ]
        read_only_fields = ["id", "hospital_code", "verification_status", "verified_at", "created_at"]


class HospitalStatusActionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["SUSPEND", "REACTIVATE"])
    reason = serializers.CharField(required=False, allow_blank=True, default="")
