"""Identity, authentication, OTP, invitation, MFA, and OAuth models."""

import uuid
from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models
from django.utils import timezone

from common.crypto import hash_phone, normalize_phone


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, login_id: str, password: str | None, **extra_fields):
        if not login_id:
            raise ValueError("login_id is required.")
        email = self.normalize_email(extra_fields.pop("email", None)) or None
        raw_phone = extra_fields.pop("phone", None)
        phone = normalize_phone(raw_phone) if raw_phone else None
        phone_hash = hash_phone(phone) if phone else ""

        user = self.model(
            login_id=login_id,
            email=email,
            phone=phone,
            phone_hash=phone_hash,
            **extra_fields,
        )
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_user(self, login_id: str, password: str | None = None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(login_id, password, **extra_fields)

    def create_superuser(self, login_id: str, password: str, **extra_fields):
        extra_fields["role"] = User.Role.SUPER_ADMIN
        extra_fields["account_status"] = User.AccountStatus.ACTIVE
        extra_fields["is_staff"] = True
        extra_fields["is_superuser"] = True
        extra_fields["is_active"] = True
        extra_fields["email_verified"] = True
        extra_fields["phone_verified"] = True
        return self._create_user(login_id, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    class Role(models.TextChoices):
        SUPER_ADMIN = "SUPER_ADMIN", "Super Admin"
        HOSPITAL_ADMIN = "HOSPITAL_ADMIN", "Hospital Admin"
        DOCTOR = "DOCTOR", "Doctor"
        PATIENT = "PATIENT", "Patient"

    class AccountStatus(models.TextChoices):
        PENDING_VERIFICATION = "PENDING_VERIFICATION", "Pending Verification"
        PENDING_ACTIVATION = "PENDING_ACTIVATION", "Pending Activation"
        ACTIVE = "ACTIVE", "Active"
        SUSPENDED = "SUSPENDED", "Suspended"
        REJECTED = "REJECTED", "Rejected"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    login_id = models.CharField(max_length=32, unique=True, db_index=True)
    full_name = models.CharField(max_length=150)
    email = models.EmailField(unique=True, null=True, blank=True)
    phone = models.CharField(max_length=24, unique=True, null=True, blank=True)
    phone_hash = models.CharField(max_length=64, db_index=True, blank=True, default="")
    role = models.CharField(max_length=20, choices=Role.choices, db_index=True)
    account_status = models.CharField(
        max_length=24,
        choices=AccountStatus.choices,
        default=AccountStatus.PENDING_VERIFICATION,
        db_index=True,
    )
    preferred_language = models.CharField(max_length=8, default="en")
    phone_verified = models.BooleanField(default=False)
    email_verified = models.BooleanField(default=False)
    mfa_enabled = models.BooleanField(default=False)
    mfa_secret_encrypted = models.TextField(blank=True, default="")
    token_version = models.PositiveIntegerField(default=1)
    failed_login_attempts = models.PositiveIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "login_id"
    REQUIRED_FIELDS = ["full_name", "role"]

    class Meta:
        db_table = "sw_users"
        indexes = [
            models.Index(fields=["role", "account_status"]),
            models.Index(fields=["phone_hash"]),
        ]

    def save(self, *args, **kwargs):
        if self.phone:
            self.phone = normalize_phone(self.phone)
            self.phone_hash = hash_phone(self.phone)
        if self.email == "":
            self.email = None
        super().save(*args, **kwargs)

    def revoke_all_sessions(self):
        self.token_version += 1
        self.save(update_fields=["token_version", "updated_at"])

    def is_locked(self) -> bool:
        return bool(self.locked_until and timezone.now() < self.locked_until)

    def __str__(self) -> str:
        return f"{self.login_id} ({self.role})"


class SequenceCounter(models.Model):
    name = models.CharField(max_length=64, primary_key=True)
    current_value = models.BigIntegerField(default=0)

    class Meta:
        db_table = "sw_sequence_counters"


class OTPVerification(models.Model):
    class Purpose(models.TextChoices):
        PATIENT_LOGIN = "PATIENT_LOGIN", "Patient Login"
        UNIFIED_PHONE_LOGIN = "UNIFIED_PHONE_LOGIN", "Unified Phone Login"
        PATIENT_REGISTER = "PATIENT_REGISTER", "Patient Registration"
        STAFF_ACTIVATION = "STAFF_ACTIVATION", "Staff Activation"
        MFA_CHALLENGE = "MFA_CHALLENGE", "Privileged MFA Challenge"
        PASSWORD_RESET = "PASSWORD_RESET", "Password Reset"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    identifier = models.CharField(max_length=128, db_index=True)
    phone = models.CharField(max_length=24, blank=True, default="")
    purpose = models.CharField(max_length=24, choices=Purpose.choices)
    otp_hash = models.CharField(max_length=64)
    attempts = models.PositiveSmallIntegerField(default=0)
    max_attempts = models.PositiveSmallIntegerField(default=5)
    expires_at = models.DateTimeField()
    consumed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sw_otp_verifications"
        indexes = [
            models.Index(fields=["identifier", "purpose", "created_at"]),
        ]

    def is_valid_window(self) -> bool:
        return (
            self.consumed_at is None
            and self.attempts < self.max_attempts
            and timezone.now() < self.expires_at
        )


class InvitationToken(models.Model):
    class Purpose(models.TextChoices):
        HOSPITAL_ADMIN_ACTIVATION = "HOSPITAL_ADMIN_ACTIVATION", "Hospital Admin Activation"
        DOCTOR_ACTIVATION = "DOCTOR_ACTIVATION", "Doctor Activation"
        PASSWORD_RESET = "PASSWORD_RESET", "Password Reset"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="invitation_tokens")
    purpose = models.CharField(max_length=32, choices=Purpose.choices)
    token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="issued_invitations"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sw_invitation_tokens"

    def is_usable(self) -> bool:
        return self.used_at is None and timezone.now() < self.expires_at


class OAuthAccount(models.Model):
    class Provider(models.TextChoices):
        GOOGLE = "google", "Google"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="oauth_accounts")
    provider = models.CharField(max_length=24, choices=Provider.choices, default=Provider.GOOGLE)
    provider_subject = models.CharField(max_length=255)
    verified_email = models.EmailField()
    linked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "sw_oauth_accounts"
        constraints = [
            models.UniqueConstraint(
                fields=["provider", "provider_subject"],
                name="uq_oauth_provider_subject",
            ),
            models.UniqueConstraint(
                fields=["user", "provider"],
                name="uq_oauth_user_provider",
            ),
        ]
