"""Cryptographic utilities for field encryption, secure tokens, and OTP hashing."""

import base64
import hashlib
import hmac
import secrets
from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings


def _get_fernet() -> Fernet:
    raw_key = getattr(settings, "SWASTHIK_FIELD_ENCRYPTION_KEY", "") or ""
    if raw_key:
        key_bytes = raw_key.encode("utf-8") if isinstance(raw_key, str) else raw_key
    else:
        digest = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
        key_bytes = base64.urlsafe_b64encode(digest)
    return Fernet(key_bytes)


def encrypt_bytes(data: bytes) -> bytes:
    """Encrypt arbitrary bytes at rest using Fernet (AES-128-CBC + HMAC-SHA256)."""
    return _get_fernet().encrypt(data)


def decrypt_bytes(token: bytes) -> bytes:
    """Decrypt bytes previously encrypted by encrypt_bytes."""
    try:
        return _get_fernet().decrypt(token)
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt protected data.") from exc


def encrypt_text(plaintext: str) -> str:
    """Encrypt UTF-8 text and return URL-safe ASCII token string."""
    if not plaintext:
        return ""
    return encrypt_bytes(plaintext.encode("utf-8")).decode("ascii")


def decrypt_text(ciphertext: str) -> str:
    """Decrypt string encrypted via encrypt_text."""
    if not ciphertext:
        return ""
    return decrypt_bytes(ciphertext.encode("ascii")).decode("utf-8")


def sha256_hex(value: str) -> str:
    """Return lowercase SHA-256 hex digest of a string."""
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def normalize_phone(phone: str) -> str:
    """Normalize Indian/E.164 phone numbers to +91XXXXXXXXXX or +<digits>."""
    cleaned = "".join(ch for ch in (phone or "") if ch.isdigit() or ch == "+")
    if not cleaned:
        return ""
    if cleaned.startswith("+"):
        return cleaned
    if len(cleaned) == 10:
        return f"+91{cleaned}"
    if len(cleaned) == 12 and cleaned.startswith("91"):
        return f"+{cleaned}"
    return f"+{cleaned}"


def hash_phone(phone: str) -> str:
    """Compute keyed SHA-256 digest for normalized phone lookups without exposing raw numbers in indexes."""
    norm = normalize_phone(phone)
    secret = getattr(settings, "SWASTHIK_OTP_HMAC_SECRET", settings.SECRET_KEY)
    return hmac.new(secret.encode("utf-8"), norm.encode("utf-8"), hashlib.sha256).hexdigest()


def hash_otp(identifier: str, purpose: str, otp_code: str) -> str:
    """Compute HMAC-SHA256 digest of an OTP scoped to identifier and purpose."""
    secret = getattr(settings, "SWASTHIK_OTP_HMAC_SECRET", settings.SECRET_KEY)
    msg = f"{identifier}:{purpose}:{otp_code}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def verify_otp_hash(identifier: str, purpose: str, otp_code: str, expected_hash: str) -> bool:
    """Constant-time verification of an OTP code against stored HMAC hash."""
    candidate = hash_otp(identifier, purpose, otp_code)
    return hmac.compare_digest(candidate, expected_hash)


def generate_numeric_otp(length: int = 6) -> str:
    """Generate a cryptographically random 6-digit OTP."""
    return "".join(secrets.choice("0123456789") for _ in range(length))


def generate_secure_token(nbytes: int = 32) -> str:
    """Generate a URL-safe random token for invitations or password resets."""
    return secrets.token_urlsafe(nbytes)
