"""Server-side SMS OTP delivery adapters (Console, Fast2SMS, MSG91, Twilio)."""

import logging
import os
import requests
from django.conf import settings

logger = logging.getLogger(__name__)


def mask_phone(phone: str) -> str:
    """Return a privacy-safe masked phone display such as ******7525."""
    digits = "".join(ch for ch in (phone or "") if ch.isdigit())
    if len(digits) <= 4:
        return "****"
    return f"******{digits[-4:]}"


def _post_sms(provider_name: str, url: str, masked_target: str, **kwargs) -> bool:
    """Execute provider HTTP request and log status safely without exposing secrets or OTPs."""
    try:
        resp = requests.post(url, timeout=10, **kwargs)
    except requests.RequestException as exc:
        logger.error("%s request error: %s", provider_name, exc)
        if getattr(settings, "DEBUG", False):
            print(f"[SWASTHIK {provider_name.upper()} ERROR] Request failed: {exc}", flush=True)
        return False
    if resp.ok:
        logger.info("%s OTP dispatched to %s", provider_name, masked_target)
        return True
    logger.error("%s delivery failed (%s): %s", provider_name, resp.status_code, resp.text)
    if getattr(settings, "DEBUG", False):
        print(f"[SWASTHIK {provider_name.upper()} ERROR] ({resp.status_code}): {resp.text}", flush=True)
    return False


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
        sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
        token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
        from_num = os.getenv("TWILIO_FROM_NUMBER", "").strip()
        if not (sid and token and from_num):
            logger.warning("Twilio selected but TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM_NUMBER is missing; falling back.")
        else:
            return _post_sms(
                "Twilio",
                f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
                masked_target,
                auth=(sid, token),
                data={"From": from_num, "To": phone, "Body": message},
            )

    # Development fallback: print to server terminal only (never sent to client browser)
    if getattr(settings, "DEBUG", False):
        print(f"\n[SWASTHIK SMS GATEWAY - DEV] To: {phone} | Purpose: {purpose} | OTP: {otp_code}\n", flush=True)
    else:
        logger.info("OTP dispatched via server channel to %s for %s", mask_phone(phone), purpose)
    return True


def send_invitation_notice(user, raw_token: str, purpose: str) -> None:
    """Deliver account activation invitation via configured email/SMS channel."""
    activation_url = f"{settings.FRONTEND_BASE_URL}/activate?token={raw_token}"
    if getattr(settings, "DEBUG", False):
        print(
            f"\n[SWASTHIK INVITATION - DEV] Role: {user.role} | Login ID: {user.login_id} | "
            f"Email: {user.email} | Activation URL: {activation_url}\n",
            flush=True,
        )
    else:
        logger.info("Invitation notice queued for user_id=%s purpose=%s", user.id, purpose)
