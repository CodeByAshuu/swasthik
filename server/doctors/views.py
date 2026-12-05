"""Doctor onboarding, Hospital Admin verification, schedules, and public/doctor views."""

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
from common.id_generator import generate_application_number, generate_doctor_code
from common.permissions import IsDoctor, IsHospitalAdmin
from documents.models import SecureDocument
from documents.views import validate_and_store_uploaded_document
from hospitals.models import Department, Hospital

from .models import Doctor, DoctorApplication, DoctorSchedule
from .serializers import (
    DoctorApplicationCreateSerializer,
    DoctorApplicationReviewSerializer,
    DoctorScheduleSerializer,
    DoctorStatusUpdateSerializer,
)


def _serialize_doctor_app(app: DoctorApplication, include_docs: bool = False) -> dict:
    data = {
        "id": str(app.id),
        "application_number": app.application_number,
        "hospital_id": str(app.hospital_id),
        "hospital_code": app.hospital.hospital_code,
        "hospital_name": app.hospital.hospital_name,
        "department_id": str(app.department_id) if app.department_id else None,
        "department_name": app.department.name if app.department else None,
        "full_name": app.full_name,
        "phone": app.phone,
        "email": app.email,
        "medical_registration_number": app.medical_registration_number,
        "registration_authority": app.registration_authority,
        "specialization": app.specialization,
        "qualification": app.qualification,
        "registry_verified": app.registry_verified,
        "verification_status": app.verification_status,
        "verification_notes": app.verification_notes,
        "rejection_reason": app.rejection_reason,
        "submitted_at": app.submitted_at.isoformat(),
        "reviewed_at": app.reviewed_at.isoformat() if app.reviewed_at else None,
        "doctor_code": app.doctor.doctor_code if hasattr(app, "doctor") and app.doctor else None,
    }
    if include_docs:
        docs = SecureDocument.objects.filter(
            owner_type=SecureDocument.OwnerType.DOCTOR_APPLICATION, owner_id=app.id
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
    return data


def _serialize_doctor(doc: Doctor) -> dict:
    return {
        "id": str(doc.id),
        "user_id": str(doc.user_id),
        "doctor_code": doc.doctor_code,
        "full_name": doc.user.full_name,
        "email": doc.user.email,
        "phone": doc.user.phone,
        "medical_registration_number": doc.medical_registration_number,
        "registration_authority": doc.registration_authority,
        "specialization": doc.specialization,
        "qualification": doc.qualification,
        "hospital_id": str(doc.hospital_id),
        "hospital_code": doc.hospital.hospital_code,
        "hospital_name": doc.hospital.hospital_name,
        "department_id": str(doc.department_id) if doc.department_id else None,
        "department_name": doc.department.name if doc.department else None,
        "verification_status": doc.verification_status,
        "account_status": doc.user.account_status,
        "is_available": doc.is_available,
        "verified_at": doc.verified_at.isoformat(),
        "schedules": DoctorScheduleSerializer(doc.schedules.all(), many=True).data,
    }


class HospitalDoctorApplicationListCreateView(APIView):
    """Hospital Admin registers & views doctor onboarding applications strictly within their hospital."""

    permission_classes = [IsHospitalAdmin]

    def get(self, request):
        hospital = request.user.hospital_admin_profile.hospital
        qs = DoctorApplication.objects.select_related("hospital", "department").filter(hospital=hospital)
        status_filter = (request.query_params.get("status") or "").strip()
        if status_filter:
            qs = qs.filter(verification_status=status_filter)
        return Response({"applications": [_serialize_doctor_app(a, include_docs=True) for a in qs]})

    def post(self, request):
        hospital = request.user.hospital_admin_profile.hospital
        if hospital.verification_status != Hospital.VerificationStatus.VERIFIED:
            return Response({"detail": "Hospital must be verified to register doctors."}, status=status.HTTP_403_FORBIDDEN)

        serializer = DoctorApplicationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        reg_no = data["medical_registration_number"].strip()
        norm_phone = normalize_phone(data["phone"])
        email = data["email"].strip().lower()

        if Doctor.objects.filter(medical_registration_number__iexact=reg_no).exists() or DoctorApplication.objects.filter(
            medical_registration_number__iexact=reg_no,
            verification_status__in=["PENDING_VERIFICATION", "UNDER_REVIEW", "APPROVED"],
        ).exists():
            return Response(
                {"detail": "This medical registration number is already registered or under review."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if User.objects.filter(phone_hash=hash_phone(norm_phone)).exists():
            return Response(
                {"detail": "This phone number is already linked to another user account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if User.objects.filter(email__iexact=email).exists():
            return Response(
                {"detail": "This email address is already linked to another user account."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        dept = None
        dept_id = data.pop("department_id", None)
        if dept_id:
            dept = Department.objects.filter(id=dept_id, hospital=hospital).first()
            if not dept:
                return Response(
                    {"detail": "Selected department does not belong to your hospital."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        id_proof = request.FILES.get("identity_proof")
        med_cert = request.FILES.get("medical_registration_certificate")
        qual_doc = request.FILES.get("qualification_document")
        if not id_proof or not med_cert:
            return Response(
                {"detail": "Both identity proof and medical registration certificate are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            app = DoctorApplication.objects.create(
                application_number=generate_application_number("DAPP"),
                hospital=hospital,
                department=dept,
                full_name=data["full_name"].strip(),
                phone=norm_phone,
                email=email,
                medical_registration_number=reg_no,
                registration_authority=data["registration_authority"].strip(),
                specialization=data["specialization"].strip(),
                qualification=data["qualification"].strip(),
                verification_status=DoctorApplication.VerificationStatus.PENDING_VERIFICATION,
                submitted_by=request.user,
            )
            validate_and_store_uploaded_document(
                uploaded_file=id_proof,
                owner_type=SecureDocument.OwnerType.DOCTOR_APPLICATION,
                owner_id=app.id,
                doc_category=SecureDocument.DocCategory.DOCTOR_ID_PROOF,
                hospital=hospital,
                uploaded_by=request.user,
            )
            validate_and_store_uploaded_document(
                uploaded_file=med_cert,
                owner_type=SecureDocument.OwnerType.DOCTOR_APPLICATION,
                owner_id=app.id,
                doc_category=SecureDocument.DocCategory.DOCTOR_MED_REG,
                hospital=hospital,
                uploaded_by=request.user,
            )
            if qual_doc:
                validate_and_store_uploaded_document(
                    uploaded_file=qual_doc,
                    owner_type=SecureDocument.OwnerType.DOCTOR_APPLICATION,
                    owner_id=app.id,
                    doc_category=SecureDocument.DocCategory.DOCTOR_QUALIFICATION,
                    hospital=hospital,
                    uploaded_by=request.user,
                )
            record_audit_event(
                action="DOCTOR_APPLICATION_SUBMITTED",
                target_type="DoctorApplication",
                target_id=str(app.id),
                actor_user=request.user,
                hospital=hospital,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
                metadata={"application_number": app.application_number, "reg_no": reg_no},
            )

        return Response(
            {
                "detail": "Doctor application submitted for credential verification.",
                "application": _serialize_doctor_app(app, include_docs=True),
            },
            status=status.HTTP_201_CREATED,
        )


class HospitalDoctorApplicationDetailView(APIView):
    permission_classes = [IsHospitalAdmin]

    def get(self, request, pk):
        hospital = request.user.hospital_admin_profile.hospital
        app = DoctorApplication.objects.filter(id=pk).first()
        if not app or str(app.hospital_id) != str(hospital.id):
            record_audit_event(
                action="CROSS_HOSPITAL_DOCTOR_APP_ACCESS_DENIED",
                target_type="DoctorApplication",
                target_id=str(pk),
                actor_user=request.user,
                hospital=hospital,
                outcome=AuditLog.Outcome.DENY,
                request=request,
            )
            return Response({"detail": "Doctor application not found in your hospital."}, status=status.HTTP_404_NOT_FOUND)
        return Response(_serialize_doctor_app(app, include_docs=True))


class HospitalDoctorApplicationReviewView(APIView):
    permission_classes = [IsHospitalAdmin]

    def post(self, request, pk):
        hospital = request.user.hospital_admin_profile.hospital
        app = DoctorApplication.objects.select_related("hospital", "department").filter(id=pk).first()
        if not app or str(app.hospital_id) != str(hospital.id):
            record_audit_event(
                action="CROSS_HOSPITAL_DOCTOR_REVIEW_DENIED",
                target_type="DoctorApplication",
                target_id=str(pk),
                actor_user=request.user,
                hospital=hospital,
                outcome=AuditLog.Outcome.DENY,
                request=request,
            )
            return Response({"detail": "Doctor application not found in your hospital."}, status=status.HTTP_404_NOT_FOUND)

        if app.verification_status == DoctorApplication.VerificationStatus.APPROVED:
            return Response({"detail": "Doctor application is already approved."}, status=status.HTTP_400_BAD_REQUEST)

        serializer = DoctorApplicationReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        action = serializer.validated_data["action"]
        notes = serializer.validated_data.get("notes", "")
        now = timezone.now()

        if action == "START_REVIEW":
            app.verification_status = DoctorApplication.VerificationStatus.UNDER_REVIEW
            app.verification_notes = notes
            app.reviewed_by = request.user
            app.reviewed_at = now
            app.save()
            return Response({"detail": "Application moved to UNDER_REVIEW.", "application": _serialize_doctor_app(app, True)})

        if action == "REJECT":
            app.verification_status = DoctorApplication.VerificationStatus.REJECTED
            app.verification_notes = notes
            app.rejection_reason = serializer.validated_data.get("rejection_reason", "")
            app.reviewed_by = request.user
            app.reviewed_at = now
            app.save()
            record_audit_event(
                action="DOCTOR_APPLICATION_REJECTED",
                target_type="DoctorApplication",
                target_id=str(app.id),
                actor_user=request.user,
                hospital=hospital,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
                metadata={"reason": app.rejection_reason},
            )
            return Response({"detail": "Doctor application rejected.", "application": _serialize_doctor_app(app, True)})

        # APPROVE: check docs exist, hospital active, no duplicate reg/phone/email
        docs_count = SecureDocument.objects.filter(
            owner_type=SecureDocument.OwnerType.DOCTOR_APPLICATION, owner_id=app.id
        ).count()
        if docs_count < 2:
            return Response(
                {"detail": "Cannot approve doctor without required identity and medical registration documents."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not serializer.validated_data.get("registry_verified", True):
            return Response(
                {"detail": "Medical council registry verification must be confirmed before approval."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if Doctor.objects.filter(medical_registration_number__iexact=app.medical_registration_number).exists():
            return Response({"detail": "Medical registration number already exists."}, status=status.HTTP_409_CONFLICT)

        norm_phone = normalize_phone(app.phone)
        if User.objects.filter(Q(email__iexact=app.email) | Q(phone_hash=hash_phone(norm_phone))).exists():
            return Response(
                {"detail": "Phone or email is already linked to an existing account."},
                status=status.HTTP_409_CONFLICT,
            )

        with transaction.atomic():
            doctor_code = generate_doctor_code(hospital.hospital_code)
            doc_user = User.objects.create_user(
                login_id=doctor_code,
                password=None,
                full_name=app.full_name,
                email=app.email,
                phone=norm_phone,
                role=User.Role.DOCTOR,
                account_status=User.AccountStatus.PENDING_ACTIVATION,
                is_active=False,
            )
            doctor = Doctor.objects.create(
                user=doc_user,
                doctor_code=doctor_code,
                medical_registration_number=app.medical_registration_number,
                registration_authority=app.registration_authority,
                specialization=app.specialization,
                qualification=app.qualification,
                hospital=hospital,
                department=app.department,
                application=app,
                verification_status=Doctor.VerificationStatus.PENDING_ACTIVATION,
                verified_by=request.user,
                verified_at=now,
            )
            _, raw_invite_token = create_invitation_token(
                user=doc_user,
                purpose=InvitationToken.Purpose.DOCTOR_ACTIVATION,
                created_by=request.user,
            )

            app.registry_verified = True
            app.verification_status = DoctorApplication.VerificationStatus.APPROVED
            app.verification_notes = notes
            app.reviewed_by = request.user
            app.reviewed_at = now
            app.save()

            record_audit_event(
                action="DOCTOR_APPROVED_AND_PROVISIONED",
                target_type="Doctor",
                target_id=str(doctor.id),
                actor_user=request.user,
                hospital=hospital,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
                metadata={"doctor_code": doctor_code, "application_number": app.application_number},
            )

        resp = {
            "detail": f"Doctor approved ({doctor_code}) and activation invitation generated.",
            "doctor": _serialize_doctor(doctor),
            "application": _serialize_doctor_app(app, True),
        }
        if getattr(settings, "SWASTHIK_EXPOSE_DEV_SECRETS", False):
            resp["dev_invitation_token"] = raw_invite_token
            resp["dev_activation_url"] = f"{settings.FRONTEND_BASE_URL}/activate?token={raw_invite_token}"
        return Response(resp, status=status.HTTP_200_OK)


class HospitalDoctorListView(APIView):
    permission_classes = [IsHospitalAdmin]

    def get(self, request):
        hospital = request.user.hospital_admin_profile.hospital
        docs = Doctor.objects.select_related("user", "hospital", "department").prefetch_related("schedules").filter(
            hospital=hospital
        )
        return Response({"doctors": [_serialize_doctor(d) for d in docs.order_by("-created_at")]})


class HospitalDoctorManageView(APIView):
    permission_classes = [IsHospitalAdmin]

    def post(self, request, pk):
        hospital = request.user.hospital_admin_profile.hospital
        doctor = Doctor.objects.select_related("user", "hospital").filter(id=pk).first()
        if not doctor or str(doctor.hospital_id) != str(hospital.id):
            return Response({"detail": "Doctor not found in your hospital."}, status=status.HTTP_404_NOT_FOUND)

        serializer = DoctorStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        action = serializer.validated_data["action"]

        with transaction.atomic():
            if action == "SUSPEND":
                doctor.verification_status = Doctor.VerificationStatus.SUSPENDED
                doctor.is_available = False
                doctor.user.account_status = User.AccountStatus.SUSPENDED
                doctor.user.is_active = False
                doctor.user.token_version += 1
                doctor.user.save(update_fields=["account_status", "is_active", "token_version", "updated_at"])
                doctor.save(update_fields=["verification_status", "is_available"])
                audit_action = "DOCTOR_SUSPENDED"
            elif action == "REACTIVATE":
                doctor.verification_status = Doctor.VerificationStatus.APPROVED
                doctor.is_available = True
                doctor.user.account_status = User.AccountStatus.ACTIVE
                doctor.user.is_active = True
                doctor.user.save(update_fields=["account_status", "is_active", "updated_at"])
                doctor.save(update_fields=["verification_status", "is_available"])
                audit_action = "DOCTOR_REACTIVATED"
            else:
                dept_id = serializer.validated_data.get("department_id")
                dept = Department.objects.filter(id=dept_id, hospital=hospital).first() if dept_id else None
                if dept_id and not dept:
                    return Response({"detail": "Department not in your hospital."}, status=status.HTTP_400_BAD_REQUEST)
                doctor.department = dept
                doctor.save(update_fields=["department"])
                audit_action = "DOCTOR_DEPARTMENT_ASSIGNED"

            record_audit_event(
                action=audit_action,
                target_type="Doctor",
                target_id=str(doctor.id),
                actor_user=request.user,
                hospital=hospital,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
            )
        return Response({"detail": "Doctor updated.", "doctor": _serialize_doctor(doctor)})


class HospitalDoctorScheduleCreateView(APIView):
    permission_classes = [IsHospitalAdmin]

    def post(self, request, pk):
        hospital = request.user.hospital_admin_profile.hospital
        doctor = Doctor.objects.filter(id=pk, hospital=hospital).first()
        if not doctor:
            return Response({"detail": "Doctor not found in your hospital."}, status=status.HTTP_404_NOT_FOUND)
        serializer = DoctorScheduleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        sched = DoctorSchedule.objects.create(doctor=doctor, **serializer.validated_data)
        return Response(DoctorScheduleSerializer(sched).data, status=status.HTTP_201_CREATED)


class DoctorMeView(APIView):
    permission_classes = [IsDoctor]

    def get(self, request):
        return Response(_serialize_doctor(request.user.doctor_profile))

    def patch(self, request):
        doc = request.user.doctor_profile
        if "is_available" in request.data:
            doc.is_available = bool(request.data["is_available"])
            doc.save(update_fields=["is_available"])
        return Response(_serialize_doctor(doc))


class DoctorMyScheduleView(APIView):
    permission_classes = [IsDoctor]

    def get(self, request):
        doc = request.user.doctor_profile
        return Response({"schedules": DoctorScheduleSerializer(doc.schedules.all(), many=True).data})

    def post(self, request):
        doc = request.user.doctor_profile
        serializer = DoctorScheduleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        sched = DoctorSchedule.objects.create(doctor=doc, **serializer.validated_data)
        return Response(DoctorScheduleSerializer(sched).data, status=status.HTTP_201_CREATED)


class PublicDoctorDirectoryView(APIView):
    """Public directory of APPROVED doctors at VERIFIED hospitals for Patient OPD search."""

    permission_classes = [AllowAny]

    def get(self, request):
        hospital_id = (request.query_params.get("hospital_id") or "").strip()
        specialization = (request.query_params.get("specialization") or "").strip()
        q = (request.query_params.get("q") or "").strip()

        qs = (
            Doctor.objects.select_related("user", "hospital", "department")
            .prefetch_related("schedules")
            .filter(
                verification_status=Doctor.VerificationStatus.APPROVED,
                hospital__verification_status=Hospital.VerificationStatus.VERIFIED,
                user__account_status=User.AccountStatus.ACTIVE,
            )
        )
        if hospital_id:
            qs = qs.filter(hospital_id=hospital_id)
        if specialization:
            qs = qs.filter(specialization__icontains=specialization)
        if q:
            qs = qs.filter(
                Q(user__full_name__icontains=q)
                | Q(specialization__icontains=q)
                | Q(hospital__hospital_name__icontains=q)
            )

        items = [
            {
                "id": str(d.id),
                "doctor_code": d.doctor_code,
                "full_name": d.user.full_name,
                "specialization": d.specialization,
                "qualification": d.qualification,
                "hospital_id": str(d.hospital_id),
                "hospital_code": d.hospital.hospital_code,
                "hospital_name": d.hospital.hospital_name,
                "department_id": str(d.department_id) if d.department_id else None,
                "department_name": d.department.name if d.department else None,
                "is_available": d.is_available,
                "schedules": DoctorScheduleSerializer(d.schedules.filter(is_active=True), many=True).data,
            }
            for d in qs.order_by("user__full_name")[:100]
        ]
        return Response({"doctors": items})
