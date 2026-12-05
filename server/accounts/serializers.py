"""Serializers for authentication, OTP, patient registration, MFA, and activation."""

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from patients.models import Patient


class OTPRequestSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=24)
    purpose = serializers.ChoiceField(
        choices=[
            "PATIENT_LOGIN",
            "UNIFIED_PHONE_LOGIN",
            "PATIENT_REGISTER",
            "STAFF_ACTIVATION",
            "PASSWORD_RESET",
        ],
        default="PATIENT_LOGIN",
    )


class OTPVerifyLoginSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=24)
    otp_code = serializers.CharField(max_length=10)
    purpose = serializers.ChoiceField(
        choices=["PATIENT_LOGIN", "UNIFIED_PHONE_LOGIN"],
        default="PATIENT_LOGIN",
        required=False,
    )


class PhoneLoginSecondFactorSerializer(serializers.Serializer):
    step2_token = serializers.CharField()
    password = serializers.CharField(write_only=True, style={"input_type": "password"})


class PasswordLoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, style={"input_type": "password"})


class MFAVerifySerializer(serializers.Serializer):
    mfa_token = serializers.CharField()
    code = serializers.CharField(max_length=12)


class PatientRegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=24)
    otp_code = serializers.CharField(max_length=10)
    password = serializers.CharField(write_only=True, min_length=8)
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    date_of_birth = serializers.DateField(required=False, allow_null=True)
    gender = serializers.ChoiceField(
        choices=Patient.Gender.choices,
        default=Patient.Gender.PREFER_NOT_TO_SAY,
        required=False,
    )
    address = serializers.CharField(required=False, allow_blank=True, default="")
    preferred_language = serializers.CharField(required=False, default="en", max_length=8)
    consent_acknowledged = serializers.BooleanField(default=True)

    def validate_password(self, value):
        validate_password(value)
        return value

    def validate_consent_acknowledged(self, value):
        if not value:
            raise serializers.ValidationError("You must acknowledge consent to create your patient record.")
        return value


class GoogleLoginSerializer(serializers.Serializer):
    id_token = serializers.CharField()
    phone = serializers.CharField(required=False, allow_blank=True)
    otp_code = serializers.CharField(required=False, allow_blank=True)
    date_of_birth = serializers.DateField(required=False, allow_null=True)
    gender = serializers.ChoiceField(
        choices=Patient.Gender.choices,
        default=Patient.Gender.PREFER_NOT_TO_SAY,
        required=False,
    )


class GoogleLinkSerializer(serializers.Serializer):
    id_token = serializers.CharField()
    current_password = serializers.CharField(write_only=True)


class InvitationActivateSerializer(serializers.Serializer):
    token = serializers.CharField()
    password = serializers.CharField(write_only=True, min_length=8)
    otp_code = serializers.CharField(max_length=10)

    def validate_password(self, value):
        validate_password(value)
        return value


class PasswordResetRequestSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=150)


class PasswordResetConfirmSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=150)
    otp_code = serializers.CharField(max_length=10)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_new_password(self, value):
        validate_password(value)
        return value


class ProfileUpdateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, required=False)
    preferred_language = serializers.CharField(max_length=8, required=False)
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    address = serializers.CharField(required=False, allow_blank=True)
    blood_group = serializers.CharField(max_length=8, required=False, allow_blank=True)
    emergency_contact = serializers.CharField(max_length=24, required=False, allow_blank=True)
