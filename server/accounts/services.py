"""Core identity, token issuance, OTP, MFA, invitation, and Google OAuth services."""

from datetime import timedelta
import logging
import pyotp
from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import exceptions
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from audit.models import AuditLog, record_audit_event
from common.crypto import (
    decrypt_text,
    encrypt_text,
    generate_numeric_otp,
    generate_secure_token,
    hash_otp,
    hash_phone,
    normalize_phone,
    sha256_hex,
    verify_otp_hash,
)
from common.id_generator import generate_patient_code
from common.sms import send_invitation_notice, send_sms_otp
from patients.models import Patient

from .models import InvitationToken, OAuthAccount, OTPVerification, User

logger = logging.getLogger(__name__)


def build_user_session_payload(user: User) -> dict:
    """Return safe, DB-verified user profile and role-scoped assignment summary."""
    payload = {
        "id": str(user.id),
        "login_id": user.login_id,
        "full_name": user.full_name,
        "email": user.email,
        "phone": user.phone,
        "role": user.role,
        "account_status": user.account_status,
        "preferred_language": user.preferred_language,
        "phone_verified": user.phone_verified,
        "email_verified": user.email_verified,
        "mfa_enabled": user.mfa_enabled,
        "google_linked": user.oauth_accounts.filter(provider="google").exists(),
        "assignment": None,
    }
    if user.role == User.Role.HOSPITAL_ADMIN and hasattr(user, "hospital_admin_profile"):
        ha = user.hospital_admin_profile
        payload["assignment"] = {
            "hospital_id": str(ha.hospital_id),
            "hospital_code": ha.hospital.hospital_code,
            "hospital_name": ha.hospital.hospital_name,
            "hospital_status": ha.hospital.verification_status,
            "designation": ha.designation,
            "status": ha.status,
        }
    elif user.role == User.Role.DOCTOR and hasattr(user, "doctor_profile"):
        doc = user.doctor_profile
        payload["assignment"] = {
            "doctor_id": str(doc.id),
            "doctor_code": doc.doctor_code,
            "hospital_id": str(doc.hospital_id),
            "hospital_code": doc.hospital.hospital_code,
            "hospital_name": doc.hospital.hospital_name,
            "hospital_status": doc.hospital.verification_status,
            "department_id": str(doc.department_id) if doc.department_id else None,
            "department_name": doc.department.name if doc.department else None,
            "specialization": doc.specialization,
            "verification_status": doc.verification_status,
            "is_available": doc.is_available,
        }
    elif user.role == User.Role.PATIENT and hasattr(user, "patient_profile"):
        pat = user.patient_profile
        payload["assignment"] = {
            "patient_id": str(pat.id),
            "patient_code": pat.patient_code,
            "date_of_birth": pat.date_of_birth.isoformat() if pat.date_of_birth else None,
            "gender": pat.gender,
            "blood_group": pat.blood_group,
        }
    return payload


def issue_tokens_for_user(user: User) -> dict:
    """Issue short-lived JWT access + refresh tokens bound to user.token_version."""
    refresh = RefreshToken.for_user(user)
    refresh["swasthik_scope"] = "FULL_ACCESS"
    refresh["token_version"] = user.token_version
    refresh["role"] = user.role

    access = refresh.access_token
    access["swasthik_scope"] = "FULL_ACCESS"
    access["token_version"] = user.token_version
    access["role"] = user.role

    return {
        "access": str(access),
        "refresh": str(refresh),
        "user": build_user_session_payload(user),
    }


def issue_mfa_challenge_token(user: User, scope: str = "MFA_PENDING") -> str:
    """Create a 5-minute temporary token for completing MFA or second-factor password verification."""
    token = AccessToken.for_user(user)
    token.set_exp(lifetime=timedelta(minutes=5))
    token["swasthik_scope"] = scope
    token["token_version"] = user.token_version
    return str(token)


def create_otp_challenge(*, identifier: str, phone: str, purpose: str, ttl_minutes: int = 5) -> tuple[OTPVerification, str]:
    """Invalidate prior unconsumed OTPs for (identifier, purpose) and generate a new HMAC-hashed OTP."""
    OTPVerification.objects.filter(
        identifier=identifier, purpose=purpose, consumed_at__isnull=True
    ).update(consumed_at=timezone.now())

    raw_otp = generate_numeric_otp(6)
    otp_rec = OTPVerification.objects.create(
        identifier=identifier,
        phone=phone,
        purpose=purpose,
        otp_hash=hash_otp(identifier, purpose, raw_otp),
        expires_at=timezone.now() + timedelta(minutes=ttl_minutes),
    )
    if phone:
        send_sms_otp(phone, raw_otp, purpose)
    logger.info("OTP generated for purpose=%s identifier=%s", purpose, identifier[:6] + "***")
    return otp_rec, raw_otp


def verify_otp_challenge(*, identifier: str, purpose: str, otp_code: str) -> OTPVerification:
    """Verify OTP with attempt tracking and constant-time HMAC comparison."""
    otp_rec = (
        OTPVerification.objects.filter(
            identifier=identifier,
            purpose=purpose,
            consumed_at__isnull=True,
        )
        .order_by("-created_at")
        .first()
    )
    if not otp_rec or not otp_rec.is_valid_window():
        raise exceptions.ValidationError("OTP is invalid or has expired.")

    if not verify_otp_hash(identifier, purpose, otp_code.strip(), otp_rec.otp_hash):
        otp_rec.attempts += 1
        otp_rec.save(update_fields=["attempts"])
        remaining = max(0, otp_rec.max_attempts - otp_rec.attempts)
        raise exceptions.ValidationError(f"Incorrect verification code. {remaining} attempts remaining.")

    otp_rec.consumed_at = timezone.now()
    otp_rec.save(update_fields=["consumed_at"])
    return otp_rec


def create_invitation_token(*, user: User, purpose: str, created_by: User | None = None, ttl_hours: int = 48) -> tuple[InvitationToken, str]:
    """Generate a single-use, expiring invitation/reset token storing only its SHA-256 hash."""
    InvitationToken.objects.filter(
        user=user, purpose=purpose, used_at__isnull=True
    ).update(used_at=timezone.now())

    raw_token = generate_secure_token(32)
    token_rec = InvitationToken.objects.create(
        user=user,
        purpose=purpose,
        token_hash=sha256_hex(raw_token),
        expires_at=timezone.now() + timedelta(hours=ttl_hours),
        created_by=created_by,
    )
    send_invitation_notice(user, raw_token, purpose)
    return token_rec, raw_token


def find_user_by_login_identifier(identifier: str) -> User | None:
    """Look up user by login_id, email, or normalized phone without inferring role from format."""
    raw = (identifier or "").strip()
    if not raw:
        return None
    norm_phone = normalize_phone(raw) if any(ch.isdigit() for ch in raw) else ""
    q = Q(login_id__iexact=raw) | Q(email__iexact=raw)
    if norm_phone:
        q |= Q(phone_hash=hash_phone(norm_phone))
    return User.objects.filter(q).first()


def verify_user_mfa_code(user: User, code: str) -> bool:
    """Accept either valid TOTP authenticator code or MFA_CHALLENGE OTP sent to user's phone."""
    cleaned = (code or "").strip()
    if not cleaned:
        return False

    if user.mfa_secret_encrypted:
        secret = decrypt_text(user.mfa_secret_encrypted)
        if pyotp.TOTP(secret).verify(cleaned, valid_window=1):
            return True

    try:
        verify_otp_challenge(
            identifier=str(user.id),
            purpose=OTPVerification.Purpose.MFA_CHALLENGE,
            otp_code=cleaned,
        )
        return True
    except exceptions.ValidationError:
        return False


def ensure_hospital_membership_active(user: User) -> None:
    """Ensure privileged users belong to an active, verified hospital and are not suspended."""
    if user.role == User.Role.HOSPITAL_ADMIN:
        ha = getattr(user, "hospital_admin_profile", None)
        if not ha or ha.status != "ACTIVE" or ha.hospital.verification_status != "VERIFIED":
            raise exceptions.AuthenticationFailed("Hospital or administrator account is suspended or unverified.")
    elif user.role == User.Role.DOCTOR:
        doc = getattr(user, "doctor_profile", None)
        if not doc or doc.verification_status != "APPROVED" or doc.hospital.verification_status != "VERIFIED":
            raise exceptions.AuthenticationFailed("Doctor or assigned hospital account is suspended or unverified.")


def verify_google_id_token_payload(id_token_str: str) -> dict:
    """Verify Google OIDC ID token using google-auth library."""
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token as google_id_token

    client_id = getattr(settings, "GOOGLE_OAUTH_CLIENT_ID", "")
    if not client_id:
        raise exceptions.ValidationError(
            "Google OAuth is not configured on this server (missing GOOGLE_OAUTH_CLIENT_ID)."
        )
    try:
        info = google_id_token.verify_oauth2_token(
            id_token_str,
            google_requests.Request(),
            client_id,
        )
    except Exception as exc:
        raise exceptions.AuthenticationFailed("Invalid Google identity token.") from exc

    if not info.get("email") or not info.get("email_verified"):
        raise exceptions.AuthenticationFailed("Google account email is not verified.")
    return info


@transaction.atomic
def register_patient_account(
    *,
    full_name: str,
    phone: str,
    password: str,
    otp_code: str,
    email: str | None = None,
    date_of_birth=None,
    gender: str = Patient.Gender.PREFER_NOT_TO_SAY,
    address: str = "",
    preferred_language: str = "en",
    consent_acknowledged: bool = True,
    request=None,
) -> tuple[User, Patient]:
    """Verify phone OTP and atomically create a Patient user with collision-safe PAT-XXXXXXXX ID."""
    norm_phone = normalize_phone(phone)
    if not norm_phone:
        raise exceptions.ValidationError("Valid mobile number is required.")

    verify_otp_challenge(
        identifier=hash_phone(norm_phone),
        purpose=OTPVerification.Purpose.PATIENT_REGISTER,
        otp_code=otp_code,
    )

    if User.objects.filter(phone_hash=hash_phone(norm_phone)).exists():
        raise exceptions.ValidationError("An account with this mobile number already exists.")
    if email and User.objects.filter(email__iexact=email.strip()).exists():
        raise exceptions.ValidationError("An account with this email address already exists.")

    patient_code = generate_patient_code()
    user = User.objects.create_user(
        login_id=patient_code,
        password=password,
        full_name=full_name.strip(),
        email=email.strip() if email else None,
        phone=norm_phone,
        role=User.Role.PATIENT,
        account_status=User.AccountStatus.ACTIVE,
        preferred_language=preferred_language or "en",
        phone_verified=True,
        email_verified=False,
        is_active=True,
    )
    patient = Patient.objects.create(
        user=user,
        patient_code=patient_code,
        date_of_birth=date_of_birth,
        gender=gender or Patient.Gender.PREFER_NOT_TO_SAY,
        address=address.strip(),
        consent_acknowledged=bool(consent_acknowledged),
    )
    record_audit_event(
        action="PATIENT_SELF_REGISTERED",
        target_type="Patient",
        target_id=str(patient.id),
        actor_user=user,
        actor_identifier=patient_code,
        outcome=AuditLog.Outcome.ALLOW,
        request=request,
        metadata={"patient_code": patient_code},
    )
    return user, patient


def ensure_mfa_secret(user: User) -> str:
    """Ensure a user has an encrypted TOTP secret and return plaintext base32 secret."""
    if user.mfa_secret_encrypted:
        return decrypt_text(user.mfa_secret_encrypted)
    secret = pyotp.random_base32()
    user.mfa_secret_encrypted = encrypt_text(secret)
    user.mfa_enabled = True
    user.save(update_fields=["mfa_secret_encrypted", "mfa_enabled", "updated_at"])
    return secret
