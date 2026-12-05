"""Concurrency-safe unique ID generators using database transactions and row-level locking."""

import secrets
from django.db import IntegrityError, transaction
from django.apps import apps

PATIENT_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # Unambiguous Base32-like set


def _next_sequence(counter_name: str, start_at: int = 1) -> int:
    """Atomically increment and return the next integer value for counter_name."""
    SequenceCounter = apps.get_model("accounts", "SequenceCounter")
    with transaction.atomic():
        counter, created = SequenceCounter.objects.select_for_update().get_or_create(
            name=counter_name,
            defaults={"current_value": start_at - 1},
        )
        counter.current_value += 1
        counter.save(update_fields=["current_value"])
        return int(counter.current_value)


def generate_superadmin_code() -> str:
    seq = _next_sequence("superadmin_code", start_at=1)
    return f"SUP-{seq:06d}"


def generate_hospital_code() -> str:
    """Generate globally unique immutable Hospital ID like HSP-000789."""
    seq = _next_sequence("hospital_code", start_at=1)
    return f"HSP-{seq:06d}"


def generate_hospital_admin_code(hospital_code: str) -> str:
    """Generate unique Hospital Admin login ID tied to hospital numeric segment."""
    numeric_part = hospital_code.split("-")[-1]
    seq = _next_sequence(f"hospital_admin_{numeric_part}", start_at=1)
    return f"ADM-{numeric_part}-{seq:02d}"


def generate_doctor_code(hospital_code: str) -> str:
    """Generate unique Doctor ID like DOC-000789-0001."""
    numeric_part = hospital_code.split("-")[-1]
    seq = _next_sequence(f"doctor_{numeric_part}", start_at=1)
    return f"DOC-{numeric_part}-{seq:04d}"


def generate_application_number(prefix: str = "APP") -> str:
    """Generate collision-safe random application reference like APP-9K2M4P7Q."""
    suffix = "".join(secrets.choice(PATIENT_ALPHABET) for _ in range(8))
    return f"{prefix}-{suffix}"


def generate_patient_code() -> str:
    """Generate non-sequential, collision-safe Patient ID like PAT-8F42K91Q."""
    Patient = apps.get_model("patients", "Patient")
    User = apps.get_model("accounts", "User")
    for _ in range(25):
        suffix = "".join(secrets.choice(PATIENT_ALPHABET) for _ in range(8))
        candidate = f"PAT-{suffix}"
        if (
            not Patient.objects.filter(patient_code=candidate).exists()
            and not User.objects.filter(login_id=candidate).exists()
        ):
            return candidate
    raise IntegrityError("Unable to allocate unique patient code after retries.")
