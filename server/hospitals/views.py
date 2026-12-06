"""Hospital registration, Super Admin verification, Hospital Admin management, and Departments."""

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import InvitationToken, User
from accounts.services import create_invitation_token
from audit.models import AuditLog, record_audit_event
from common.crypto import hash_phone, normalize_phone
from common.id_generator import (
    generate_application_number,
    generate_hospital_admin_code,
    generate_hospital_code,
)
from common.permissions import IsHospitalAdmin, IsSuperAdmin
from common.rate_limit import enforce_rate_limit, get_client_ip
from common.sms import mask_phone, send_hospital_rejection_notice
from doctors.models import Doctor, DoctorApplication
from documents.models import SecureDocument
from documents.views import validate_and_store_uploaded_document
from patients.models import Patient

from .models import Department, Hospital, HospitalAdmin, HospitalApplication
from .serializers import (
    DepartmentSerializer,
    HospitalApplicationCreateSerializer,
    HospitalApplicationReviewSerializer,
    HospitalSerializer,
    HospitalStatusActionSerializer,
)


def _serialize_application(app: HospitalApplication, include_docs: bool = False) -> dict:
    data = {
        "id": str(app.id),
        "application_number": app.application_number,
        "hospital_name": app.hospital_name,
        "hospital_type": app.hospital_type,
        "registration_number": app.registration_number,
        "address": app.address,
        "state": app.state,
        "district": app.district,
        "city": app.city,
        "official_phone": app.official_phone,
        "official_email": app.official_email,
        "representative_name": app.representative_name,
        "representative_designation": app.representative_designation,
        "verification_status": app.verification_status,
        "verification_notes": app.verification_notes,
        "rejection_reason": app.rejection_reason,
        "submitted_at": app.submitted_at.isoformat(),
        "reviewed_at": app.reviewed_at.isoformat() if app.reviewed_at else None,
        "reviewed_by": app.reviewed_by.login_id if app.reviewed_by else None,
        "hospital_code": app.hospital.hospital_code if app.hospital else None,
        "hospital_details": app.hospital_details,
        "applicant_details": app.applicant_details,
    }
    if include_docs:
        docs = SecureDocument.objects.filter(
            owner_type=SecureDocument.OwnerType.HOSPITAL_APPLICATION, owner_id=app.id
        )
        data["documents"] = [
            {
                "id": str(d.id),
                "doc_category": d.doc_category,
                "original_filename": d.original_filename,
                "content_type": d.content_type,
                "file_size": d.file_size,
                "download_url": f"/api/documents/{d.id}/download/",
                "created_at": d.created_at.isoformat(),
            }
            for d in docs
        ]
        logs = AuditLog.objects.filter(target_type="HospitalApplication", target_id=str(app.id))[:20]
        data["verification_history"] = [
            {
                "id": str(log.id),
                "action": log.action,
                "actor": log.actor_identifier,
                "outcome": log.outcome,
                "timestamp": log.timestamp.isoformat(),
                "metadata": log.metadata,
            }
            for log in logs
        ]
    return data


class HospitalApplicationSubmitView(APIView):
    """Public endpoint allowing a government hospital to apply for platform access."""

    permission_classes = [AllowAny]

    def post(self, request):
        ip = get_client_ip(request)
        enforce_rate_limit("hospital_apply", ip, max_requests=10, window_seconds=3600)

        serializer = HospitalApplicationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        reg_no = data["registration_number"].strip()
        if Hospital.objects.filter(registration_number__iexact=reg_no).exists():
            return Response(
                {"detail": "A verified hospital with this registration number already exists."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if HospitalApplication.objects.filter(
            registration_number__iexact=reg_no,
            verification_status__in=[
                HospitalApplication.VerificationStatus.PENDING_VERIFICATION,
                HospitalApplication.VerificationStatus.ADDITIONAL_DOCS_REQUESTED,
            ],
        ).exists():
            return Response(
                {"detail": "An active verification application with this registration number is already pending."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        reg_doc = request.FILES.get("registration_document")
        supporting_doc = request.FILES.get("supporting_document")
        additional_doc = request.FILES.get("additional_document")
        if not reg_doc:
            return Response(
                {"detail": "Official hospital registration/authorization document is required (PDF, JPEG, or PNG)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        extra_meta = {
            key: (data.pop(key, "") or "").strip()
            for key in (
                "issuing_authority",
                "registration_date",
                "pin_code",
                "bed_capacity",
                "opd_specialties",
                "representative_govt_id",
                "document_notes",
            )
        }

        with transaction.atomic():
            app = HospitalApplication.objects.create(
                application_number=generate_application_number("APP"),
                **data,
                applicant_details={
                    "representative_name": data["representative_name"],
                    "representative_designation": data["representative_designation"],
                    "representative_govt_id": extra_meta["representative_govt_id"],
                },
                hospital_details={
                    "hospital_name": data["hospital_name"],
                    "hospital_type": data["hospital_type"],
                    "registration_number": reg_no,
                    "issuing_authority": extra_meta["issuing_authority"],
                    "registration_date": extra_meta["registration_date"],
                    "pin_code": extra_meta["pin_code"],
                    "bed_capacity": extra_meta["bed_capacity"],
                    "opd_specialties": extra_meta["opd_specialties"],
                    "document_notes": extra_meta["document_notes"],
                    "state": data["state"],
                    "district": data["district"],
                    "city": data["city"],
                },
                verification_status=HospitalApplication.VerificationStatus.PENDING_VERIFICATION,
            )
            validate_and_store_uploaded_document(
                uploaded_file=reg_doc,
                owner_type=SecureDocument.OwnerType.HOSPITAL_APPLICATION,
                owner_id=app.id,
                doc_category=SecureDocument.DocCategory.HOSPITAL_REG,
            )
            if supporting_doc:
                validate_and_store_uploaded_document(
                    uploaded_file=supporting_doc,
                    owner_type=SecureDocument.OwnerType.HOSPITAL_APPLICATION,
                    owner_id=app.id,
                    doc_category=SecureDocument.DocCategory.HOSPITAL_SUPPORTING,
                )
            if additional_doc:
                validate_and_store_uploaded_document(
                    uploaded_file=additional_doc,
                    owner_type=SecureDocument.OwnerType.HOSPITAL_APPLICATION,
                    owner_id=app.id,
                    doc_category=SecureDocument.DocCategory.OTHER,
                )
            record_audit_event(
                action="HOSPITAL_APPLICATION_SUBMITTED",
                target_type="HospitalApplication",
                target_id=str(app.id),
                actor_identifier=data["official_email"],
                outcome=AuditLog.Outcome.INFO,
                request=request,
                metadata={"application_number": app.application_number, "registration_number": reg_no},
            )

        return Response(
            {
                "detail": "Hospital application submitted and queued for Super Admin verification.",
                "application": _serialize_application(app),
            },
            status=status.HTTP_201_CREATED,
        )


class PublicHospitalDirectoryView(APIView):
    """Public directory of VERIFIED hospitals and their active departments for patient booking."""

    permission_classes = [AllowAny]

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        state = (request.query_params.get("state") or "").strip()
        qs = Hospital.objects.filter(verification_status=Hospital.VerificationStatus.VERIFIED).prefetch_related(
            "departments"
        )
        if q:
            qs = qs.filter(
                Q(hospital_name__icontains=q)
                | Q(city__icontains=q)
                | Q(district__icontains=q)
                | Q(hospital_code__icontains=q)
            )
        if state:
            qs = qs.filter(state__iexact=state)

        items = [
            {
                "id": str(h.id),
                "hospital_code": h.hospital_code,
                "hospital_name": h.hospital_name,
                "hospital_type": h.hospital_type,
                "state": h.state,
                "district": h.district,
                "city": h.city,
                "address": h.address,
                "departments": [
                    {"id": str(d.id), "name": d.name, "code": d.code, "opd_room": d.opd_room}
                    for d in h.departments.filter(is_active=True)
                ],
            }
            for h in qs.order_by("hospital_name")[:100]
        ]
        return Response({"hospitals": items})


class SuperAdminOverviewView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        metrics = {
            "total_hospitals": Hospital.objects.count(),
            "verified_hospitals": Hospital.objects.filter(verification_status="VERIFIED").count(),
            "suspended_hospitals": Hospital.objects.filter(verification_status="SUSPENDED").count(),
            "pending_hospital_applications": HospitalApplication.objects.filter(
                verification_status__in=["PENDING_VERIFICATION", "ADDITIONAL_DOCS_REQUESTED"]
            ).count(),
            "rejected_hospital_applications": HospitalApplication.objects.filter(
                verification_status="REJECTED"
            ).count(),
            "active_hospital_admins": HospitalAdmin.objects.filter(status="ACTIVE").count(),
            "total_doctors": Doctor.objects.count(),
            "pending_doctor_verifications": DoctorApplication.objects.filter(
                verification_status__in=["PENDING_VERIFICATION", "UNDER_REVIEW"]
            ).count(),
            "active_doctors": Doctor.objects.filter(verification_status="APPROVED").count(),
            "total_patients": Patient.objects.count(),
        }
        recent_verifications = [
            {
                "id": str(log.id),
                "action": log.action,
                "actor": log.actor_identifier,
                "target_type": log.target_type,
                "target_id": log.target_id,
                "outcome": log.outcome,
                "timestamp": log.timestamp.isoformat(),
                "metadata": log.metadata,
            }
            for log in AuditLog.objects.filter(
                action__in=[
                    "HOSPITAL_APPLICATION_SUBMITTED",
                    "HOSPITAL_APPROVED_AND_ADMIN_PROVISIONED",
                    "HOSPITAL_APPLICATION_REJECTED",
                    "HOSPITAL_ADDITIONAL_DOCS_REQUESTED",
                    "HOSPITAL_SUSPENDED",
                    "HOSPITAL_REACTIVATED",
                    "DOCTOR_APPROVED_AND_PROVISIONED",
                ]
            )[:15]
        ]
        recent_security_events = [
            {
                "id": str(log.id),
                "action": log.action,
                "actor": log.actor_identifier,
                "outcome": log.outcome,
                "ip_address": log.ip_address,
                "timestamp": log.timestamp.isoformat(),
                "metadata": log.metadata,
            }
            for log in AuditLog.objects.filter(outcome=AuditLog.Outcome.DENY)[:15]
        ]
        return Response(
            {
                "metrics": metrics,
                "recent_verifications": recent_verifications,
                "recent_security_events": recent_security_events,
            }
        )


class SuperAdminHospitalApplicationListView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        qs = HospitalApplication.objects.select_related("hospital", "reviewed_by").all()
        status_filter = (request.query_params.get("status") or "").strip()
        q = (request.query_params.get("q") or "").strip()
        if status_filter:
            qs = qs.filter(verification_status=status_filter)
        if q:
            qs = qs.filter(
                Q(hospital_name__icontains=q)
                | Q(application_number__icontains=q)
                | Q(registration_number__icontains=q)
                | Q(city__icontains=q)
                | Q(state__icontains=q)
            )
        return Response({"applications": [_serialize_application(a, include_docs=False) for a in qs]})


class SuperAdminHospitalApplicationDetailView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request, pk):
        app = HospitalApplication.objects.select_related("hospital", "reviewed_by").filter(id=pk).first()
        if not app:
            return Response({"detail": "Application not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(_serialize_application(app, include_docs=True))


class SuperAdminHospitalApplicationReviewView(APIView):
    """Super Admin approves, rejects, or requests docs for a hospital application."""

    permission_classes = [IsSuperAdmin]

    def post(self, request, pk):
        serializer = HospitalApplicationReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        action = serializer.validated_data["action"]
        notes = serializer.validated_data.get("notes", "")
        rejection_reason = serializer.validated_data.get("rejection_reason", "")

        app = HospitalApplication.objects.filter(id=pk).first()
        if not app:
            return Response({"detail": "Application not found."}, status=status.HTTP_404_NOT_FOUND)
        if app.verification_status == HospitalApplication.VerificationStatus.VERIFIED:
            return Response({"detail": "Application is already verified."}, status=status.HTTP_400_BAD_REQUEST)

        now = timezone.now()
        if action == "REJECT":
            app.verification_status = HospitalApplication.VerificationStatus.REJECTED
            app.verification_notes = notes
            app.rejection_reason = rejection_reason
            app.reviewed_by = request.user
            app.reviewed_at = now
            app.save()
            delivery = send_hospital_rejection_notice(app, reason=rejection_reason, notes=notes)
            record_audit_event(
                action="HOSPITAL_APPLICATION_REJECTED",
                target_type="HospitalApplication",
                target_id=str(app.id),
                actor_user=request.user,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
                metadata={
                    "application_number": app.application_number,
                    "reason": rejection_reason,
                    "sms_dispatched": delivery["sms_dispatched"],
                    "email_dispatched": delivery["email_dispatched"],
                },
            )
            return Response(
                {
                    "detail": f"Application rejected. Rejection notice processed for {delivery['masked_phone']}.",
                    "notification": delivery,
                    "application": _serialize_application(app, True),
                }
            )

        if action == "REQUEST_DOCS":
            app.verification_status = HospitalApplication.VerificationStatus.ADDITIONAL_DOCS_REQUESTED
            app.verification_notes = notes
            app.reviewed_by = request.user
            app.reviewed_at = now
            app.save()
            record_audit_event(
                action="HOSPITAL_ADDITIONAL_DOCS_REQUESTED",
                target_type="HospitalApplication",
                target_id=str(app.id),
                actor_user=request.user,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
                metadata={"application_number": app.application_number, "notes": notes},
            )
            return Response(
                {"detail": "Additional documents requested.", "application": _serialize_application(app, True)}
            )

        # APPROVE: create verified Hospital, immutable HSP-XXXXXX ID, HospitalAdmin user + invitation
        norm_phone = normalize_phone(app.official_phone)
        if User.objects.filter(email__iexact=app.official_email).exists():
            return Response(
                {"detail": "Official email is already linked to another user account."},
                status=status.HTTP_409_CONFLICT,
            )
        if User.objects.filter(phone_hash=hash_phone(norm_phone)).exists():
            return Response(
                {"detail": "Official phone number is already linked to another user account."},
                status=status.HTTP_409_CONFLICT,
            )

        with transaction.atomic():
            hospital_code = generate_hospital_code()
            hospital = Hospital.objects.create(
                hospital_code=hospital_code,
                hospital_name=app.hospital_name,
                registration_number=app.registration_number,
                hospital_type=app.hospital_type,
                address=app.address,
                state=app.state,
                district=app.district,
                city=app.city,
                official_email=app.official_email,
                official_phone=norm_phone,
                verification_status=Hospital.VerificationStatus.VERIFIED,
                verified_by=request.user,
                verified_at=now,
            )
            # Create default General OPD department
            Department.objects.create(
                hospital=hospital,
                name="General Medicine OPD",
                code="GEN-OPD",
                opd_room="OPD-01",
            )

            admin_login_id = generate_hospital_admin_code(hospital_code)
            admin_user = User.objects.create_user(
                login_id=admin_login_id,
                password=None,
                full_name=app.representative_name,
                email=app.official_email,
                phone=norm_phone,
                role=User.Role.HOSPITAL_ADMIN,
                account_status=User.AccountStatus.PENDING_ACTIVATION,
                mfa_enabled=True,
                is_active=False,
            )
            ha = HospitalAdmin.objects.create(
                user=admin_user,
                hospital=hospital,
                designation=app.representative_designation,
                assigned_by=request.user,
                status=HospitalAdmin.Status.PENDING_ACTIVATION,
            )
            admin_user._sms_hospital_code = hospital_code
            _, raw_invite_token = create_invitation_token(
                user=admin_user,
                purpose=InvitationToken.Purpose.HOSPITAL_ADMIN_ACTIVATION,
                created_by=request.user,
            )

            app.verification_status = HospitalApplication.VerificationStatus.VERIFIED
            app.verification_notes = notes
            app.reviewed_by = request.user
            app.reviewed_at = now
            app.hospital = hospital
            app.save()

            record_audit_event(
                action="HOSPITAL_APPROVED_AND_ADMIN_PROVISIONED",
                target_type="Hospital",
                target_id=str(hospital.id),
                actor_user=request.user,
                hospital=hospital,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
                metadata={
                    "hospital_code": hospital_code,
                    "hospital_admin_login_id": admin_login_id,
                    "application_number": app.application_number,
                },
            )

        resp = {
            "detail": (
                f"Hospital verified ({hospital_code}) and Hospital Admin provisioned ({admin_login_id})."
            ),
            "hospital": HospitalSerializer(hospital).data,
            "hospital_admin": {
                "id": str(ha.id),
                "login_id": admin_login_id,
                "hospital_code": hospital_code,
                "status": ha.status,
                "official_email": admin_user.email,
                "masked_phone": mask_phone(norm_phone),
                "sms_dispatched": bool(getattr(admin_user, "_sms_dispatched", False)),
                "sms_error": getattr(admin_user, "_sms_error", ""),
                "email_dispatched": bool(getattr(admin_user, "_email_dispatched", False)),
                "email_error": getattr(admin_user, "_email_error", ""),
            },
            "application": _serialize_application(app, True),
        }
        if getattr(settings, "SWASTHIK_EXPOSE_DEV_SECRETS", False):
            resp["dev_invitation_token"] = raw_invite_token
            resp["dev_activation_url"] = f"{settings.FRONTEND_BASE_URL}/activate?token={raw_invite_token}"
        return Response(resp, status=status.HTTP_200_OK)


class SuperAdminHospitalListView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        hospitals = Hospital.objects.prefetch_related("departments", "hospital_admins__user", "doctors").all()
        items = []
        for h in hospitals.order_by("-created_at"):
            items.append(
                {
                    **HospitalSerializer(h).data,
                    "total_doctors": h.doctors.count(),
                    "active_doctors": h.doctors.filter(verification_status="APPROVED").count(),
                    "admins": [
                        {
                            "id": str(ha.id),
                            "user_id": str(ha.user_id),
                            "login_id": ha.user.login_id,
                            "full_name": ha.user.full_name,
                            "email": ha.user.email,
                            "status": ha.status,
                        }
                        for ha in h.hospital_admins.all()
                    ],
                }
            )
        return Response({"hospitals": items})


class SuperAdminHospitalStatusView(APIView):
    permission_classes = [IsSuperAdmin]

    def post(self, request, pk):
        serializer = HospitalStatusActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        hospital = Hospital.objects.filter(id=pk).first()
        if not hospital:
            return Response({"detail": "Hospital not found."}, status=status.HTTP_404_NOT_FOUND)

        action = serializer.validated_data["action"]
        with transaction.atomic():
            if action == "SUSPEND":
                hospital.verification_status = Hospital.VerificationStatus.SUSPENDED
                hospital.save(update_fields=["verification_status", "updated_at"])
                # Immediately revoke sessions for hospital admins and doctors of this hospital
                for ha in hospital.hospital_admins.select_related("user").all():
                    ha.user.revoke_all_sessions()
                for doc in hospital.doctors.select_related("user").all():
                    doc.user.revoke_all_sessions()
                audit_action = "HOSPITAL_SUSPENDED"
            else:
                hospital.verification_status = Hospital.VerificationStatus.VERIFIED
                hospital.save(update_fields=["verification_status", "updated_at"])
                audit_action = "HOSPITAL_REACTIVATED"

            record_audit_event(
                action=audit_action,
                target_type="Hospital",
                target_id=str(hospital.id),
                actor_user=request.user,
                hospital=hospital,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
                metadata={"reason": serializer.validated_data.get("reason", "")},
            )
        return Response({"detail": f"Hospital status updated to {hospital.verification_status}.", "hospital": HospitalSerializer(hospital).data})


class SuperAdminHospitalAdminStatusView(APIView):
    permission_classes = [IsSuperAdmin]

    def post(self, request, pk):
        serializer = HospitalStatusActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ha = HospitalAdmin.objects.select_related("user", "hospital").filter(id=pk).first()
        if not ha:
            return Response({"detail": "Hospital Admin not found."}, status=status.HTTP_404_NOT_FOUND)

        action = serializer.validated_data["action"]
        with transaction.atomic():
            if action == "SUSPEND":
                ha.status = HospitalAdmin.Status.SUSPENDED
                ha.user.account_status = User.AccountStatus.SUSPENDED
                ha.user.is_active = False
                ha.user.token_version += 1
                ha.user.save(update_fields=["account_status", "is_active", "token_version", "updated_at"])
                ha.save(update_fields=["status"])
                audit_action = "HOSPITAL_ADMIN_SUSPENDED"
            else:
                ha.status = HospitalAdmin.Status.ACTIVE
                ha.user.account_status = User.AccountStatus.ACTIVE
                ha.user.is_active = True
                ha.user.save(update_fields=["account_status", "is_active", "updated_at"])
                ha.save(update_fields=["status"])
                audit_action = "HOSPITAL_ADMIN_REACTIVATED"

            record_audit_event(
                action=audit_action,
                target_type="HospitalAdmin",
                target_id=str(ha.id),
                actor_user=request.user,
                hospital=ha.hospital,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
            )
        return Response({"detail": f"Hospital Admin status updated to {ha.status}."})


class SuperAdminResendHospitalAdminInviteView(APIView):
    """Super Admin generates a fresh activation link and resends Hospital ID + Login ID via SMS/Email."""

    permission_classes = [IsSuperAdmin]

    def post(self, request, pk):
        ha = HospitalAdmin.objects.select_related("user", "hospital").filter(id=pk).first()
        if not ha:
            return Response({"detail": "Hospital Admin not found."}, status=status.HTTP_404_NOT_FOUND)
        if ha.status != HospitalAdmin.Status.PENDING_ACTIVATION:
            return Response(
                {"detail": "Credentials can only be re-sent while Hospital Admin is PENDING_ACTIVATION."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        admin_user = ha.user
        hospital_code = ha.hospital.hospital_code
        admin_user._sms_hospital_code = hospital_code
        _, raw_invite_token = create_invitation_token(
            user=admin_user,
            purpose=InvitationToken.Purpose.HOSPITAL_ADMIN_ACTIVATION,
            created_by=request.user,
        )
        record_audit_event(
            action="HOSPITAL_ADMIN_INVITE_RESENT",
            target_type="HospitalAdmin",
            target_id=str(ha.id),
            actor_user=request.user,
            hospital=ha.hospital,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
            metadata={"hospital_code": hospital_code, "login_id": admin_user.login_id},
        )
        resp = {
            "detail": f"Activation credentials re-issued for {admin_user.login_id}.",
            "hospital_admin": {
                "id": str(ha.id),
                "login_id": admin_user.login_id,
                "hospital_code": hospital_code,
                "status": ha.status,
                "official_email": admin_user.email,
                "masked_phone": mask_phone(admin_user.phone or ""),
                "sms_dispatched": bool(getattr(admin_user, "_sms_dispatched", False)),
                "sms_error": getattr(admin_user, "_sms_error", ""),
                "email_dispatched": bool(getattr(admin_user, "_email_dispatched", False)),
                "email_error": getattr(admin_user, "_email_error", ""),
            },
        }
        if getattr(settings, "SWASTHIK_EXPOSE_DEV_SECRETS", False):
            resp["dev_invitation_token"] = raw_invite_token
            resp["dev_activation_url"] = f"{settings.FRONTEND_BASE_URL}/activate?token={raw_invite_token}"
        return Response(resp, status=status.HTTP_200_OK)


class HospitalAdminMyHospitalView(APIView):
    """Hospital Admin view of ONLY their assigned verified hospital."""

    permission_classes = [IsHospitalAdmin]

    def get(self, request):
        hospital = request.user.hospital_admin_profile.hospital
        data = HospitalSerializer(hospital).data
        data["stats"] = {
            "total_doctors": hospital.doctors.count(),
            "active_doctors": hospital.doctors.filter(verification_status="APPROVED").count(),
            "suspended_doctors": hospital.doctors.filter(verification_status="SUSPENDED").count(),
            "pending_doctor_applications": hospital.doctor_applications.filter(
                verification_status__in=["PENDING_VERIFICATION", "UNDER_REVIEW"]
            ).count(),
            "total_departments": hospital.departments.filter(is_active=True).count(),
            "total_appointments": hospital.appointments.count(),
        }
        return Response(data)

    def patch(self, request):
        hospital = request.user.hospital_admin_profile.hospital
        allowed = {"address", "official_phone", "official_email"}
        for field in allowed:
            if field in request.data:
                setattr(hospital, field, request.data[field])
        hospital.save()
        record_audit_event(
            action="HOSPITAL_PROFILE_UPDATED",
            target_type="Hospital",
            target_id=str(hospital.id),
            actor_user=request.user,
            hospital=hospital,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
        )
        return Response(HospitalSerializer(hospital).data)


class HospitalAdminDepartmentListCreateView(APIView):
    permission_classes = [IsHospitalAdmin]

    def get(self, request):
        hospital = request.user.hospital_admin_profile.hospital
        depts = Department.objects.filter(hospital=hospital).order_by("name")
        return Response({"departments": DepartmentSerializer(depts, many=True).data})

    def post(self, request):
        hospital = request.user.hospital_admin_profile.hospital
        serializer = DepartmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        dept = Department.objects.create(hospital=hospital, **serializer.validated_data)
        record_audit_event(
            action="DEPARTMENT_CREATED",
            target_type="Department",
            target_id=str(dept.id),
            actor_user=request.user,
            hospital=hospital,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
            metadata={"name": dept.name, "code": dept.code},
        )
        return Response(DepartmentSerializer(dept).data, status=status.HTTP_201_CREATED)


class HospitalAdminDepartmentDetailView(APIView):
    permission_classes = [IsHospitalAdmin]

    def patch(self, request, dept_id):
        hospital = request.user.hospital_admin_profile.hospital
        dept = Department.objects.filter(id=dept_id, hospital=hospital).first()
        if not dept:
            return Response({"detail": "Department not found in your hospital."}, status=status.HTTP_404_NOT_FOUND)
        serializer = DepartmentSerializer(dept, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)
