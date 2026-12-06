"""Server-side SMS OTP delivery adapters (Console, Fast2SMS, MSG91, Twilio)."""

import logging
import os
import threading
import requests
from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)
_last_gateway_error = threading.local()


def _set_last_error(msg: str) -> None:
    _last_gateway_error.value = msg


def get_last_sms_error() -> str:
    return getattr(_last_gateway_error, "value", "") or ""


def mask_phone(phone: str) -> str:
    """Return a privacy-safe masked phone display such as ******7525."""
    digits = "".join(ch for ch in (phone or "") if ch.isdigit())
    if len(digits) <= 4:
        return "****"
    return f"******{digits[-4:]}"


def _post_sms(provider_name: str, url: str, masked_target: str, **kwargs) -> bool:
    """Execute provider HTTP request and log status safely without exposing secrets or OTPs."""
    _set_last_error("")
    try:
        resp = requests.post(url, timeout=10, **kwargs)
    except requests.RequestException as exc:
        _set_last_error(f"{provider_name} network error: {exc}")
        logger.error("%s request error: %s", provider_name, exc)
        if getattr(settings, "DEBUG", False):
            print(f"[SWASTHIK {provider_name.upper()} ERROR] Request failed: {exc}", flush=True)
        return False
    if resp.ok:
        logger.info("%s OTP dispatched to %s", provider_name, masked_target)
        return True
    err_detail = resp.text
    try:
        payload = resp.json()
        code = payload.get("code")
        msg = payload.get("message") or payload.get("detail") or resp.text
        err_detail = f"Twilio error {code}: {msg}" if code else msg
    except ValueError:
        pass
    _set_last_error(err_detail)
    logger.error("%s delivery failed (%s): %s", provider_name, resp.status_code, err_detail)
    if getattr(settings, "DEBUG", False):
        print(f"[SWASTHIK {provider_name.upper()} ERROR] ({resp.status_code}): {err_detail}", flush=True)
    return False


def _send_twilio_sms(phone: str, message: str) -> bool | None:
    """Send an arbitrary text SMS via Twilio when configured; return None if creds missing."""
    sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    from_num = os.getenv("TWILIO_FROM_NUMBER", "").strip()
    if not (sid and token and from_num):
        logger.warning(
            "Twilio selected but TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM_NUMBER is missing; falling back."
        )
        return None
    return _post_sms(
        "Twilio",
        f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
        mask_phone(phone),
        auth=(sid, token),
        data={"From": from_num, "To": phone, "Body": message},
    )


def send_sms_otp(phone: str, otp_code: str, purpose: str) -> bool:
    """Deliver a 6-digit OTP to the user's phone via configured provider; never return OTP to HTTP clients."""
    if not phone:
        logger.warning("Cannot send SMS OTP for purpose=%s: no phone number on file.", purpose)
        return False

    provider = (getattr(settings, "SMS_PROVIDER", "") or os.getenv("SMS_PROVIDER", "console")).strip().lower()
    message = f"Your Swasthik OPD verification code is {otp_code}. Valid for 5 minutes. Do not share it."
    masked_target = mask_phone(phone)

    if provider == "fast2sms":
        api_key = os.getenv("FAST2SMS_API_KEY", "").strip()
        if not api_key:
            logger.error("FAST2SMS_API_KEY is not configured; falling back to server log.")
        else:
            digits = "".join(ch for ch in phone if ch.isdigit())[-10:]
            return _post_sms(
                "Fast2SMS",
                "https://www.fast2sms.com/dev/bulkV2",
                masked_target,
                headers={"authorization": api_key, "Content-Type": "application/json"},
                json={"route": "otp", "variables_values": otp_code, "numbers": digits},
            )

    if provider == "msg91":
        auth_key = os.getenv("MSG91_AUTH_KEY", "").strip()
        template_id = os.getenv("MSG91_TEMPLATE_ID", "").strip()
        if auth_key and template_id:
            digits = "".join(ch for ch in phone if ch.isdigit())
            return _post_sms(
                "MSG91",
                "https://control.msg91.com/api/v5/otp",
                masked_target,
                headers={"authkey": auth_key, "Content-Type": "application/json"},
                json={"template_id": template_id, "mobile": digits, "otp": otp_code},
            )

    if provider == "twilio":
        result = _send_twilio_sms(phone, message)
        if result is not None:
            return result

    # Development fallback: print to server terminal only (never sent to client browser)
    if getattr(settings, "DEBUG", False):
        print(f"\n[SWASTHIK SMS GATEWAY - DEV] To: {phone} | Purpose: {purpose} | OTP: {otp_code}\n", flush=True)
    else:
        logger.info("OTP dispatched via server channel to %s for %s", masked_target, purpose)
    return True


def dispatch_sms_and_email(
    *,
    phone: str,
    email: str,
    sms_body: str,
    email_subject: str,
    email_body: str,
    log_label: str,
) -> dict:
    """Send a notification via Twilio SMS and SMTP email (when configured), returning delivery status."""
    sms_dispatched = False
    sms_error = ""
    email_dispatched = False
    email_error = ""

    provider = (getattr(settings, "SMS_PROVIDER", "") or os.getenv("SMS_PROVIDER", "console")).strip().lower()
    if phone and provider == "twilio":
        dispatched = _send_twilio_sms(phone, sms_body)
        sms_dispatched = bool(dispatched)
        if not dispatched:
            sms_error = get_last_sms_error() or "Twilio SMS delivery failed."
    elif provider != "twilio":
        sms_error = f"SMS provider is '{provider}' (logged on server)."

    smtp_configured = bool(
        getattr(settings, "EMAIL_HOST", "")
        and getattr(settings, "EMAIL_HOST_USER", "")
        and getattr(settings, "EMAIL_HOST_PASSWORD", "")
    )
    if email and smtp_configured:
        try:
            sent_count = send_mail(
                email_subject,
                email_body,
                settings.DEFAULT_FROM_EMAIL,
                [email],
                fail_silently=False,
            )
            email_dispatched = sent_count > 0
        except Exception as exc:
            email_error = str(exc)
            logger.error("Email %s delivery failed for %s: %s", log_label, email, exc)
            if getattr(settings, "DEBUG", False):
                print(f"[SWASTHIK EMAIL ERROR] {exc}", flush=True)
    elif email:
        email_error = "SMTP email is not configured in server/.env (EMAIL_HOST / EMAIL_HOST_USER / EMAIL_HOST_PASSWORD)."

    if getattr(settings, "DEBUG", False):
        print(
            f"\n[SWASTHIK {log_label.upper()} - DEV] Phone: {phone} | Email: {email} | "
            f"Message: {sms_body}\n",
            flush=True,
        )
    else:
        logger.info("%s notice processed for phone=%s", log_label, mask_phone(phone))

    return {
        "masked_phone": mask_phone(phone),
        "official_email": email,
        "sms_dispatched": sms_dispatched,
        "sms_error": sms_error,
        "email_dispatched": email_dispatched,
        "email_error": email_error,
    }


def send_invitation_notice(user, raw_token: str, purpose: str) -> None:
    """Deliver account activation credentials & link via configured SMS, SMTP email, and dev log."""
    activation_url = f"{settings.FRONTEND_BASE_URL}/activate?token={raw_token}"
    hospital_code = getattr(user, "_sms_hospital_code", None)
    if not hospital_code and hasattr(user, "hospital_admin_profile"):
        hospital_code = getattr(user.hospital_admin_profile.hospital, "hospital_code", None)

    if hospital_code:
        sms_body = (
            f"Swasthik OPD: Your hospital is approved! "
            f"Hospital ID: {hospital_code} | Admin Login ID: {user.login_id}. "
            f"Activate account & set password: {activation_url}"
        )
        subject = f"Swasthik OPD — Hospital Approved ({hospital_code})"
    else:
        sms_body = (
            f"Swasthik OPD: Account approved! Login ID: {user.login_id}. "
            f"Activate account & set password: {activation_url}"
        )
        subject = "Swasthik OPD — Account Activation Credentials"

    email_lines = [
        f"Hello {user.full_name},",
        "",
        "Your Swasthik Government Hospital OPD account has been approved by the Super Admin.",
        "",
        f"Hospital ID: {hospital_code}" if hospital_code else "",
        f"Admin / User Login ID: {user.login_id}",
        f"Registered Mobile: {user.phone}",
        "",
        f"Activate your account and set your password here: {activation_url}",
        "",
        "Note: For security, phone OTP verification is required during activation.",
    ]
    delivery = dispatch_sms_and_email(
        phone=user.phone or "",
        email=user.email or "",
        sms_body=sms_body,
        email_subject=subject,
        email_body="\n".join(line for line in email_lines if line is not None),
        log_label=f"INVITATION ({purpose})",
    )
    user._sms_dispatched = delivery["sms_dispatched"]
    user._sms_error = delivery["sms_error"]
    user._email_dispatched = delivery["email_dispatched"]
    user._email_error = delivery["email_error"]


def send_hospital_rejection_notice(app, *, reason: str, notes: str = "") -> dict:
    """Send hospital application rejection reason to the hospital's registered mobile & email."""
    sms_body = (
        f"Swasthik OPD: Hospital application {app.application_number} ({app.hospital_name}) "
        f"was rejected. Reason: {reason}"
    )
    email_lines = [
        f"Hello {app.representative_name},",
        "",
        f"Your Swasthik OPD hospital verification application ({app.application_number}) for {app.hospital_name} was not approved.",
        "",
        f"Registration Number: {app.registration_number}",
        f"Rejection Reason: {reason}",
        f"Reviewer Notes: {notes}" if notes else "",
        "",
        "Please address the issue above and submit a new application with updated documentation.",
    ]
    return dispatch_sms_and_email(
        phone=app.official_phone or "",
        email=app.official_email or "",
        sms_body=sms_body,
        email_subject=f"Swasthik OPD — Hospital Application Rejected ({app.application_number})",
        email_body="\n".join(line for line in email_lines if line is not None),
        log_label="HOSPITAL REJECTION",
    )
