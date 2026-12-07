"""Authentication, OTP, MFA, Google OAuth, activation, and password reset views."""

from datetime import timedelta
import pyotp
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import exceptions, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from audit.models import AuditLog, record_audit_event
from common.crypto import hash_phone, normalize_phone, sha256_hex
from common.id_generator import generate_patient_code
from common.permissions import IsActiveAuthenticated
from common.rate_limit import enforce_rate_limit, get_client_ip
from common.sms import mask_phone
from patients.models import Patient

from .models import InvitationToken, OAuthAccount, OTPVerification, User
from .serializers import (
    GoogleLinkSerializer,
    GoogleLoginSerializer,
    InvitationActivateSerializer,
    MFAVerifySerializer,
    OTPRequestSerializer,
    OTPVerifyLoginSerializer,
    PasswordLoginSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    PatientRegisterSerializer,
    PhoneLoginSecondFactorSerializer,
    ProfileUpdateSerializer,
)
from .services import (
    build_user_session_payload,
    create_otp_challenge,
    ensure_hospital_membership_active,
    ensure_mfa_secret,
    find_user_by_login_identifier,
    issue_mfa_challenge_token,
    issue_tokens_for_user,
    register_patient_account,
    verify_google_id_token_payload,
    verify_otp_challenge,
    verify_user_mfa_code,
)


def _masked_phone_payload(phone: str) -> dict:
    return {"masked_phone": mask_phone(phone)} if phone else {}


class OTPRequestView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = OTPRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        norm_phone = normalize_phone(serializer.validated_data["phone"])
        purpose = serializer.validated_data["purpose"]
        if not norm_phone or len(norm_phone) < 10:
            return Response({"detail": "Enter a valid mobile number."}, status=status.HTTP_400_BAD_REQUEST)

        ip = get_client_ip(request)
        enforce_rate_limit("otp_ip", ip, max_requests=20, window_seconds=900)
        p_hash = hash_phone(norm_phone)
        enforce_rate_limit("otp_phone", f"{purpose}:{p_hash}", max_requests=5, window_seconds=300)

        if purpose in ("PATIENT_LOGIN", "UNIFIED_PHONE_LOGIN"):
            user = User.objects.filter(phone_hash=p_hash).first()
            if not user:
                if getattr(settings, "DEBUG", False) and not User.objects.exists():
                    return Response(
                        {
                            "detail": "Local database has no accounts yet. Run 'python manage.py bootstrap_superadmin' in server/ first."
                        },
                        status=status.HTTP_404_NOT_FOUND,
                    )
                return Response(
                    {"detail": "No account found for this mobile number. Please sign up first."},
                    status=status.HTTP_404_NOT_FOUND,
                )
            if purpose == "PATIENT_LOGIN" and user.role != User.Role.PATIENT:
                return Response(
                    {"detail": "Staff and doctors must sign in with User ID and password."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if not user.is_active or user.account_status != User.AccountStatus.ACTIVE:
                return Response({"detail": "Account is suspended or inactive."}, status=status.HTTP_403_FORBIDDEN)
            ensure_hospital_membership_active(user)

        if purpose == "PATIENT_REGISTER" and User.objects.filter(phone_hash=p_hash).exists():
            return Response(
                {"detail": "This mobile number is already registered. Please log in instead."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        _, raw_otp = create_otp_challenge(identifier=p_hash, phone=norm_phone, purpose=purpose)
        record_audit_event(
            action="OTP_REQUESTED",
            target_type="OTPVerification",
            actor_identifier=p_hash[:12],
            outcome=AuditLog.Outcome.INFO,
            request=request,
            metadata={"purpose": purpose},
        )
        return Response(
            {
                "detail": "Verification code sent to your mobile number.",
                "expires_in_seconds": 300,
                **_masked_phone_payload(norm_phone),
            },
            status=status.HTTP_200_OK,
        )


class OTPVerifyLoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = OTPVerifyLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        norm_phone = normalize_phone(serializer.validated_data["phone"])
        otp_code = serializer.validated_data["otp_code"]
        purpose = serializer.validated_data.get("purpose") or OTPVerification.Purpose.PATIENT_LOGIN
        p_hash = hash_phone(norm_phone)

        enforce_rate_limit("otp_verify", p_hash, max_requests=10, window_seconds=300)
        verify_otp_challenge(
            identifier=p_hash,
            purpose=purpose,
            otp_code=otp_code,
        )

        qs = User.objects.filter(phone_hash=p_hash)
        if purpose == OTPVerification.Purpose.PATIENT_LOGIN:
            qs = qs.filter(role=User.Role.PATIENT)
        user = qs.first()

        if not user or not user.is_active or user.account_status != User.AccountStatus.ACTIVE:
            return Response({"detail": "Account is unavailable or suspended."}, status=status.HTTP_403_FORBIDDEN)

        ensure_hospital_membership_active(user)

        # Privileged accounts (Super Admin, Hospital Admin, Doctor) must also verify password as 2nd factor
        if user.role != User.Role.PATIENT:
            step2_token = issue_mfa_challenge_token(user, scope="PASSWORD_SECOND_FACTOR")
            return Response(
                {
                    "password_required": True,
                    "step2_token": step2_token,
                    "login_id": user.login_id,
                    "detail": "Phone verified. Enter your account password to complete sign-in.",
                },
                status=status.HTTP_200_OK,
            )

        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])
        record_audit_event(
            action="PATIENT_OTP_LOGIN",
            target_type="User",
            target_id=str(user.id),
            actor_user=user,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
        )
        return Response(issue_tokens_for_user(user), status=status.HTTP_200_OK)


class PhoneSecondFactorPasswordView(APIView):
    """Second-factor password check after phone OTP verification for privileged roles."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PhoneLoginSecondFactorSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            validated = AccessToken(serializer.validated_data["step2_token"])
        except Exception:
            return Response({"detail": "Invalid or expired verification session."}, status=status.HTTP_401_UNAUTHORIZED)

        if validated.get("swasthik_scope") != "PASSWORD_SECOND_FACTOR":
            return Response({"detail": "Invalid verification token scope."}, status=status.HTTP_401_UNAUTHORIZED)

        user = User.objects.filter(id=validated.get("user_id")).first()
        if not user or user.token_version != validated.get("token_version"):
            return Response({"detail": "Session revoked."}, status=status.HTTP_401_UNAUTHORIZED)

        if user.is_locked():
            return Response(
                {"detail": "Account temporarily locked due to repeated failed attempts."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        if not user.check_password(serializer.validated_data["password"]):
            user.failed_login_attempts += 1
            fields = ["failed_login_attempts"]
            if user.failed_login_attempts >= 5:
                user.locked_until = timezone.now() + timedelta(minutes=15)
                fields.append("locked_until")
            user.save(update_fields=fields)
            record_audit_event(
                action="PHONE_MFA_PASSWORD_FAILED",
                target_type="User",
                target_id=str(user.id),
                actor_user=user,
                outcome=AuditLog.Outcome.DENY,
                request=request,
            )
            return Response({"detail": "Incorrect password."}, status=status.HTTP_401_UNAUTHORIZED)

        if not user.is_active or user.account_status != User.AccountStatus.ACTIVE:
            return Response({"detail": "Account is suspended or inactive."}, status=status.HTTP_403_FORBIDDEN)

        ensure_hospital_membership_active(user)
        user.failed_login_attempts = 0
        user.locked_until = None
        user.last_login = timezone.now()
        user.save(update_fields=["failed_login_attempts", "locked_until", "last_login"])

        record_audit_event(
            action="PHONE_MFA_LOGIN_SUCCESS",
            target_type="User",
            target_id=str(user.id),
            actor_user=user,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
        )
        return Response(issue_tokens_for_user(user), status=status.HTTP_200_OK)


class PatientRegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        ip = get_client_ip(request)
        enforce_rate_limit("patient_register", ip, max_requests=15, window_seconds=900)
        serializer = PatientRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user, patient = register_patient_account(
            full_name=data["full_name"],
            phone=data["phone"],
            password=data["password"],
            otp_code=data["otp_code"],
            email=data.get("email"),
            date_of_birth=data.get("date_of_birth"),
            gender=data.get("gender", Patient.Gender.PREFER_NOT_TO_SAY),
            address=data.get("address", ""),
            preferred_language=data.get("preferred_language", "en"),
            consent_acknowledged=data.get("consent_acknowledged", True),
            request=request,
        )
        return Response(issue_tokens_for_user(user), status=status.HTTP_201_CREATED)


class PasswordLoginView(APIView):
    """Unified single login portal password authentication for all roles."""

    permission_classes = [AllowAny]

    def post(self, request):
        ip = get_client_ip(request)
        enforce_rate_limit("pw_login_ip", ip, max_requests=30, window_seconds=900)

        serializer = PasswordLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        identifier = serializer.validated_data["identifier"]
        password = serializer.validated_data["password"]

        user = find_user_by_login_identifier(identifier)
        if not user:
            record_audit_event(
                action="LOGIN_FAILED",
                target_type="User",
                actor_identifier=identifier[:40],
                outcome=AuditLog.Outcome.DENY,
                request=request,
                metadata={"reason": "unknown_identifier"},
            )
            if getattr(settings, "DEBUG", False) and not User.objects.exists():
                return Response(
                    {
                        "detail": "Local database has no accounts yet. Run 'python manage.py bootstrap_superadmin' in server/ first."
                    },
                    status=status.HTTP_401_UNAUTHORIZED,
                )
            return Response({"detail": "Invalid credentials."}, status=status.HTTP_401_UNAUTHORIZED)

        if user.is_locked():
            return Response(
                {"detail": "Account temporarily locked due to repeated failed attempts. Try again later."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        if not user.check_password(password):
            user.failed_login_attempts += 1
            fields = ["failed_login_attempts"]
            if user.failed_login_attempts >= 5:
                user.locked_until = timezone.now() + timedelta(minutes=15)
                fields.append("locked_until")
            user.save(update_fields=fields)
            record_audit_event(
                action="LOGIN_FAILED",
                target_type="User",
                target_id=str(user.id),
                actor_user=user,
                outcome=AuditLog.Outcome.DENY,
                request=request,
                metadata={"reason": "bad_password"},
            )
            return Response({"detail": "Invalid credentials."}, status=status.HTTP_401_UNAUTHORIZED)

        if not user.is_active or user.account_status != User.AccountStatus.ACTIVE:
            record_audit_event(
                action="LOGIN_DENIED_INACTIVE",
                target_type="User",
                target_id=str(user.id),
                actor_user=user,
                outcome=AuditLog.Outcome.DENY,
                request=request,
                metadata={"account_status": user.account_status},
            )
            return Response(
                {"detail": "Account is pending activation, unverified, or suspended."},
                status=status.HTTP_403_FORBIDDEN,
            )

        # Ensure hospital/doctor assignment is active and verified
        ensure_hospital_membership_active(user)

        # Reset brute-force counter on password match
        if user.failed_login_attempts or user.locked_until:
            user.failed_login_attempts = 0
            user.locked_until = None
            user.save(update_fields=["failed_login_attempts", "locked_until"])

        # Enforce MFA for privileged accounts (SUPER_ADMIN & HOSPITAL_ADMIN) or MFA-enabled users
        mfa_required = getattr(settings, "SWASTHIK_MFA_REQUIRED_FOR_PRIVILEGED", True) and (
            user.role in (User.Role.SUPER_ADMIN, User.Role.HOSPITAL_ADMIN) or user.mfa_enabled
        )
        if mfa_required:
            mfa_token = issue_mfa_challenge_token(user)
            _, raw_otp = create_otp_challenge(
                identifier=str(user.id),
                phone=user.phone or "",
                purpose=OTPVerification.Purpose.MFA_CHALLENGE,
            )
            return Response(
                {
                    "mfa_required": True,
                    "mfa_token": mfa_token,
                    "detail": f"Multi-factor verification code sent to {mask_phone(user.phone)}. Enter your authenticator or 6-digit SMS MFA code.",
                    **_masked_phone_payload(user.phone or ""),
                },
                status=status.HTTP_200_OK,
            )

        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])
        record_audit_event(
            action="PASSWORD_LOGIN",
            target_type="User",
            target_id=str(user.id),
            actor_user=user,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
        )
        return Response(issue_tokens_for_user(user), status=status.HTTP_200_OK)


class MFAVerifyView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = MFAVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        raw_token = serializer.validated_data["mfa_token"]
        code = serializer.validated_data["code"]

        try:
            validated = AccessToken(raw_token)
        except Exception:
            return Response({"detail": "Invalid or expired MFA session."}, status=status.HTTP_401_UNAUTHORIZED)

        if validated.get("swasthik_scope") != "MFA_PENDING":
            return Response({"detail": "Invalid MFA token scope."}, status=status.HTTP_401_UNAUTHORIZED)

        user = User.objects.filter(id=validated.get("user_id")).first()
        if not user or user.token_version != validated.get("token_version"):
            return Response({"detail": "Invalid or revoked MFA session."}, status=status.HTTP_401_UNAUTHORIZED)

        enforce_rate_limit("mfa_verify", str(user.id), max_requests=10, window_seconds=300)

        if not verify_user_mfa_code(user, code):
            record_audit_event(
                action="MFA_FAILED",
                target_type="User",
                target_id=str(user.id),
                actor_user=user,
                outcome=AuditLog.Outcome.DENY,
                request=request,
            )
            return Response({"detail": "Invalid MFA verification code."}, status=status.HTTP_401_UNAUTHORIZED)

        ensure_hospital_membership_active(user)
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])
        record_audit_event(
            action="MFA_LOGIN_SUCCESS",
            target_type="User",
            target_id=str(user.id),
            actor_user=user,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
        )
        return Response(issue_tokens_for_user(user), status=status.HTTP_200_OK)


class GoogleLoginView(APIView):
    """Google OAuth login: strict anti-privilege-escalation for staff; optional registration/login for patients."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = GoogleLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        info = verify_google_id_token_payload(serializer.validated_data["id_token"])

        sub = info["sub"]
        email = info["email"].lower().strip()
        full_name = info.get("name") or email.split("@")[0]

        oauth = OAuthAccount.objects.select_related("user").filter(
            provider=OAuthAccount.Provider.GOOGLE, provider_subject=sub
        ).first()

        if oauth:
            user = oauth.user
            if not user.is_active or user.account_status != User.AccountStatus.ACTIVE:
                return Response({"detail": "Account is suspended or inactive."}, status=status.HTTP_403_FORBIDDEN)
            ensure_hospital_membership_active(user)
            user.last_login = timezone.now()
            user.save(update_fields=["last_login"])
            record_audit_event(
                action="GOOGLE_OAUTH_LOGIN",
                target_type="User",
                target_id=str(user.id),
                actor_user=user,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
            )
            return Response(issue_tokens_for_user(user), status=status.HTTP_200_OK)

        # No linked OAuthAccount yet -> check if an account with this email already exists
        existing_user = User.objects.filter(email__iexact=email).first()
        if existing_user:
            if existing_user.role != User.Role.PATIENT:
                record_audit_event(
                    action="GOOGLE_OAUTH_PRIVILEGED_BLOCKED",
                    target_type="User",
                    target_id=str(existing_user.id),
                    actor_user=existing_user,
                    outcome=AuditLog.Outcome.DENY,
                    request=request,
                    metadata={"email": email},
                )
                return Response(
                    {
                        "detail": "Privileged accounts cannot sign in with Google until explicitly linked after password authentication."
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )
            # Patient already exists with this email -> prevent duplicate account and ask them to sign in & link
            return Response(
                {
                    "detail": "A patient account with this email already exists. Please sign in with OTP and link Google from your profile."
                },
                status=status.HTTP_409_CONFLICT,
            )

        # Unregistered user -> only PATIENT self-registration via Google is permitted, never privileged accounts
        raw_phone = serializer.validated_data.get("phone", "").strip()
        otp_code = serializer.validated_data.get("otp_code", "").strip()
        if not raw_phone or not otp_code:
            return Response(
                {
                    "requires_phone_verification": True,
                    "google_email": email,
                    "google_name": full_name,
                    "detail": "Verify your mobile number via OTP to complete patient registration with Google.",
                },
                status=status.HTTP_202_ACCEPTED,
            )

        norm_phone = normalize_phone(raw_phone)
        verify_otp_challenge(
            identifier=hash_phone(norm_phone),
            purpose=OTPVerification.Purpose.PATIENT_REGISTER,
            otp_code=otp_code,
        )
        if User.objects.filter(phone_hash=hash_phone(norm_phone)).exists():
            return Response(
                {"detail": "Mobile number already linked to an existing patient account."},
                status=status.HTTP_409_CONFLICT,
            )

        with transaction.atomic():
            patient_code = generate_patient_code()
            user = User.objects.create_user(
                login_id=patient_code,
                password=None,
                full_name=full_name,
                email=email,
                phone=norm_phone,
                role=User.Role.PATIENT,
                account_status=User.AccountStatus.ACTIVE,
                phone_verified=True,
                email_verified=True,
                is_active=True,
            )
            patient = Patient.objects.create(
                user=user,
                patient_code=patient_code,
                date_of_birth=serializer.validated_data.get("date_of_birth"),
                gender=serializer.validated_data.get("gender", Patient.Gender.PREFER_NOT_TO_SAY),
                consent_acknowledged=True,
            )
            OAuthAccount.objects.create(
                user=user,
                provider=OAuthAccount.Provider.GOOGLE,
                provider_subject=sub,
                verified_email=email,
            )
            record_audit_event(
                action="PATIENT_GOOGLE_REGISTERED",
                target_type="Patient",
                target_id=str(patient.id),
                actor_user=user,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
            )
        return Response(issue_tokens_for_user(user), status=status.HTTP_201_CREATED)


class GoogleLinkView(APIView):
    """Explicit authenticated linking of Google identity after password verification."""

    permission_classes = [IsActiveAuthenticated]

    def post(self, request):
        serializer = GoogleLinkSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user

        if not user.check_password(serializer.validated_data["current_password"]):
            return Response({"detail": "Current password verification failed."}, status=status.HTTP_403_FORBIDDEN)

        info = verify_google_id_token_payload(serializer.validated_data["id_token"])
        sub = info["sub"]
        email = info["email"].lower().strip()

        if user.email and user.email.lower() != email:
            return Response(
                {"detail": "Google email must match your verified account email."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if OAuthAccount.objects.filter(provider="google", provider_subject=sub).exclude(user=user).exists():
            return Response(
                {"detail": "This Google account is already linked to another user."},
                status=status.HTTP_409_CONFLICT,
            )

        with transaction.atomic():
            OAuthAccount.objects.update_or_create(
                user=user,
                provider=OAuthAccount.Provider.GOOGLE,
                defaults={"provider_subject": sub, "verified_email": email},
            )
            user.email_verified = True
            if not user.email:
                user.email = email
            user.save(update_fields=["email", "email_verified", "updated_at"])
            record_audit_event(
                action="GOOGLE_ACCOUNT_LINKED",
                target_type="User",
                target_id=str(user.id),
                actor_user=user,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
                metadata={"verified_email": email},
            )
        return Response({"detail": "Google account linked successfully.", "google_linked": True})


class InvitationVerifyView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        raw_token = request.query_params.get("token", "").strip()
        if not raw_token:
            return Response({"detail": "Invitation token is required."}, status=status.HTTP_400_BAD_REQUEST)
        inv = InvitationToken.objects.select_related("user").filter(token_hash=sha256_hex(raw_token)).first()
        if not inv or not inv.is_usable():
            return Response({"detail": "Invitation link is invalid or expired."}, status=status.HTTP_404_NOT_FOUND)

        user = inv.user
        return Response(
            {
                "valid": True,
                "purpose": inv.purpose,
                "login_id": user.login_id,
                "full_name": user.full_name,
                "role": user.role,
                "phone": user.phone,
                "email": user.email,
            }
        )


class InvitationRequestOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        raw_token = (request.data.get("token") or "").strip()
        inv = InvitationToken.objects.select_related("user").filter(token_hash=sha256_hex(raw_token)).first()
        if not inv or not inv.is_usable():
            return Response({"detail": "Invitation link is invalid or expired."}, status=status.HTTP_404_NOT_FOUND)
        user = inv.user
        if not user.phone:
            return Response({"detail": "No verified phone on file."}, status=status.HTTP_400_BAD_REQUEST)

        p_hash = hash_phone(user.phone)
        enforce_rate_limit("staff_act_otp", p_hash, max_requests=5, window_seconds=300)
        _, raw_otp = create_otp_challenge(
            identifier=p_hash,
            phone=user.phone,
            purpose=OTPVerification.Purpose.STAFF_ACTIVATION,
        )
        return Response(
            {
                "detail": "Activation OTP sent to your registered phone.",
                **_masked_phone_payload(user.phone),
            }
        )


class InvitationActivateView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = InvitationActivateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        raw_token = serializer.validated_data["token"]
        password = serializer.validated_data["password"]
        otp_code = serializer.validated_data["otp_code"]

        inv = InvitationToken.objects.select_related("user").filter(token_hash=sha256_hex(raw_token)).first()
        if not inv or not inv.is_usable():
            return Response({"detail": "Invitation token is invalid or expired."}, status=status.HTTP_400_BAD_REQUEST)

        user = inv.user
        p_hash = hash_phone(user.phone or "")
        verify_otp_challenge(
            identifier=p_hash,
            purpose=OTPVerification.Purpose.STAFF_ACTIVATION,
            otp_code=otp_code,
        )

        with transaction.atomic():
            user.set_password(password)
            user.phone_verified = True
            user.email_verified = True
            user.account_status = User.AccountStatus.ACTIVE
            user.is_active = True
            user.save(
                update_fields=[
                    "password",
                    "phone_verified",
                    "email_verified",
                    "account_status",
                    "is_active",
                    "updated_at",
                ]
            )
            totp_secret = None
            if user.role == User.Role.HOSPITAL_ADMIN:
                totp_secret = ensure_mfa_secret(user)
                if hasattr(user, "hospital_admin_profile"):
                    ha = user.hospital_admin_profile
                    ha.status = "ACTIVE"
                    ha.save(update_fields=["status"])
            elif user.role == User.Role.DOCTOR and hasattr(user, "doctor_profile"):
                doc = user.doctor_profile
                doc.verification_status = "APPROVED"
                doc.save(update_fields=["verification_status"])

            inv.used_at = timezone.now()
            inv.save(update_fields=["used_at"])

            record_audit_event(
                action="PROVISIONED_ACCOUNT_ACTIVATED",
                target_type="User",
                target_id=str(user.id),
                actor_user=user,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
                metadata={"role": user.role, "login_id": user.login_id},
            )

        resp = {
            "detail": "Account activated successfully. You can now sign in through the login portal.",
            "login_id": user.login_id,
            "role": user.role,
        }
        if totp_secret and getattr(settings, "SWASTHIK_EXPOSE_DEV_SECRETS", False):
            resp["mfa_totp_secret"] = totp_secret
            resp["mfa_provisioning_uri"] = pyotp.TOTP(totp_secret).provisioning_uri(
                name=user.login_id, issuer_name="Swasthik OPD"
            )
        return Response(resp, status=status.HTTP_200_OK)


class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        ip = get_client_ip(request)
        enforce_rate_limit("pw_reset_req", ip, max_requests=10, window_seconds=900)
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = find_user_by_login_identifier(serializer.validated_data["identifier"])

        if not user or not user.phone:
            return Response(
                {"detail": "If a matching active account exists, a reset code has been sent."}
            )

        _, raw_otp = create_otp_challenge(
            identifier=str(user.id),
            phone=user.phone,
            purpose=OTPVerification.Purpose.PASSWORD_RESET,
        )
        return Response(
            {
                "detail": "If a matching active account exists, a reset code has been sent.",
            }
        )


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = find_user_by_login_identifier(serializer.validated_data["identifier"])
        if not user:
            return Response({"detail": "Invalid reset request."}, status=status.HTTP_400_BAD_REQUEST)

        verify_otp_challenge(
            identifier=str(user.id),
            purpose=OTPVerification.Purpose.PASSWORD_RESET,
            otp_code=serializer.validated_data["otp_code"],
        )
        user.set_password(serializer.validated_data["new_password"])
        user.failed_login_attempts = 0
        user.locked_until = None
        user.token_version += 1
        user.save(update_fields=["password", "failed_login_attempts", "locked_until", "token_version", "updated_at"])
        record_audit_event(
            action="PASSWORD_RESET_COMPLETED",
            target_type="User",
            target_id=str(user.id),
            actor_user=user,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
        )
        return Response({"detail": "Password reset successfully. Please sign in with your new password."})


class TokenRefreshView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        raw_refresh = request.data.get("refresh")
        if not raw_refresh:
            return Response({"detail": "Refresh token required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            refresh = RefreshToken(raw_refresh)
            user = User.objects.get(id=refresh["user_id"])
            if (
                not user.is_active
                or user.account_status != User.AccountStatus.ACTIVE
                or refresh.get("token_version") != user.token_version
            ):
                return Response({"detail": "Session revoked."}, status=status.HTTP_401_UNAUTHORIZED)
            ensure_hospital_membership_active(user)
            return Response(issue_tokens_for_user(user))
        except exceptions.AuthenticationFailed as exc:
            return Response({"detail": str(exc.detail)}, status=status.HTTP_403_FORBIDDEN)
        except Exception:
            return Response({"detail": "Invalid refresh token."}, status=status.HTTP_401_UNAUTHORIZED)


class LogoutView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def post(self, request):
        user = request.user
        user.revoke_all_sessions()
        record_audit_event(
            action="USER_LOGOUT",
            target_type="User",
            target_id=str(user.id),
            actor_user=user,
            outcome=AuditLog.Outcome.INFO,
            request=request,
        )
        return Response({"detail": "Signed out securely."})


class MeView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request):
        return Response(build_user_session_payload(request.user))

    def patch(self, request):
        serializer = ProfileUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        user = request.user

        # Explicitly allow only safe profile fields; never role/status/login_id!
        if "full_name" in data:
            user.full_name = data["full_name"]
        if "preferred_language" in data:
            user.preferred_language = data["preferred_language"]
        if "email" in data:
            email = (data["email"] or "").strip() or None
            if email and User.objects.filter(email__iexact=email).exclude(id=user.id).exists():
                return Response({"detail": "Email already in use."}, status=status.HTTP_400_BAD_REQUEST)
            user.email = email
        user.save()

        if user.role == User.Role.PATIENT and hasattr(user, "patient_profile"):
            pat = user.patient_profile
            for f in ("address", "blood_group", "emergency_contact"):
                if f in data:
                    setattr(pat, f, data[f])
            pat.save()

        return Response(build_user_session_payload(user))
