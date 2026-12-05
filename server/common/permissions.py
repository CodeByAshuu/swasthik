"""Centralized RBAC and resource-scoped authorization permissions."""

from rest_framework.permissions import BasePermission


class IsActiveAuthenticated(BasePermission):
    """Requires an authenticated, ACTIVE user."""

    def has_permission(self, request, view):
        user = getattr(request, "user", None)
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and getattr(user, "account_status", None) == "ACTIVE"
        )


class IsSuperAdmin(IsActiveAuthenticated):
    """Allows access strictly to SUPER_ADMIN accounts."""

    def has_permission(self, request, view):
        return super().has_permission(request, view) and request.user.role == "SUPER_ADMIN"


class IsHospitalAdmin(IsActiveAuthenticated):
    """Allows access strictly to HOSPITAL_ADMIN accounts bound to an active verified hospital."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        if request.user.role != "HOSPITAL_ADMIN":
            return False
        profile = getattr(request.user, "hospital_admin_profile", None)
        return bool(
            profile
            and profile.status == "ACTIVE"
            and profile.hospital.verification_status == "VERIFIED"
        )


class IsDoctor(IsActiveAuthenticated):
    """Allows access strictly to verified, active DOCTOR accounts bound to a verified hospital."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        if request.user.role != "DOCTOR":
            return False
        doc = getattr(request.user, "doctor_profile", None)
        return bool(
            doc
            and doc.verification_status == "APPROVED"
            and doc.hospital.verification_status == "VERIFIED"
        )


class IsPatient(IsActiveAuthenticated):
    """Allows access strictly to active PATIENT accounts."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role == "PATIENT" and hasattr(request.user, "patient_profile")


def require_same_hospital_or_superadmin(user, hospital_id) -> bool:
    """Return True if user is SUPER_ADMIN or belongs to hospital_id as HospitalAdmin/Doctor."""
    if not user or not user.is_authenticated:
        return False
    if user.role == "SUPER_ADMIN":
        return True
    if user.role == "HOSPITAL_ADMIN":
        profile = getattr(user, "hospital_admin_profile", None)
        return bool(profile and str(profile.hospital_id) == str(hospital_id))
    if user.role == "DOCTOR":
        doc = getattr(user, "doctor_profile", None)
        return bool(doc and str(doc.hospital_id) == str(hospital_id))
    return False
