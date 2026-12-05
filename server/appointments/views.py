"""OPD Appointment booking (Patient) and OPD queue (Doctor & Hospital Admin)."""

from datetime import timedelta
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.models import AuditLog, record_audit_event
from common.id_generator import generate_application_number
from common.permissions import IsActiveAuthenticated, IsDoctor, IsHospitalAdmin, IsPatient
from consent.models import Consent
from doctors.models import Doctor
from encounters.models import Encounter
from hospitals.models import Hospital

from .models import Appointment


class BookAppointmentSerializer(serializers.Serializer):
    doctor_id = serializers.UUIDField()
    scheduled_date = serializers.DateField()
    scheduled_slot = serializers.TimeField()
    chief_complaint = serializers.CharField(required=False, allow_blank=True, default="")
    grant_consent = serializers.BooleanField(default=True)


def _serialize_appointment(appt: Appointment) -> dict:
    enc = getattr(appt, "encounter", None)
    consent = getattr(enc, "consent", None) if enc else None
    return {
        "id": str(appt.id),
        "appointment_number": appt.appointment_number,
        "scheduled_date": appt.scheduled_date.isoformat(),
        "scheduled_slot": appt.scheduled_slot.strftime("%H:%M"),
        "chief_complaint": appt.chief_complaint,
        "status": appt.status,
        "hospital": {
            "id": str(appt.hospital_id),
            "hospital_code": appt.hospital.hospital_code,
            "hospital_name": appt.hospital.hospital_name,
        },
        "department": appt.department.name if appt.department else None,
        "doctor": {
            "id": str(appt.doctor_id),
            "doctor_code": appt.doctor.doctor_code,
            "full_name": appt.doctor.user.full_name,
            "specialization": appt.doctor.specialization,
        },
        "patient": {
            "id": str(appt.patient_id),
            "patient_code": appt.patient.patient_code,
            "full_name": appt.patient.user.full_name,
            "gender": appt.patient.gender,
        },
        "encounter_id": str(enc.id) if enc else None,
        "encounter_status": enc.status if enc else None,
        "consent_state": consent.state if consent else None,
        "created_at": appt.created_at.isoformat(),
    }


class PatientAppointmentListBookView(APIView):
    permission_classes = [IsPatient]

    def get(self, request):
        patient = request.user.patient_profile
        appts = (
            Appointment.objects.select_related(
                "hospital", "department", "doctor__user", "patient__user", "encounter__consent"
            )
            .filter(patient=patient)
            .order_by("-scheduled_date", "-scheduled_slot")
        )
        return Response({"appointments": [_serialize_appointment(a) for a in appts]})

    def post(self, request):
        patient = request.user.patient_profile
        serializer = BookAppointmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        doctor = (
            Doctor.objects.select_related("hospital", "department", "user")
            .filter(
                id=data["doctor_id"],
                verification_status=Doctor.VerificationStatus.APPROVED,
                hospital__verification_status=Hospital.VerificationStatus.VERIFIED,
                is_available=True,
            )
            .first()
        )
        if not doctor:
            return Response(
                {"detail": "Selected doctor or hospital is unavailable or unverified."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            appt = Appointment.objects.create(
                appointment_number=generate_application_number("OPD"),
                patient=patient,
                hospital=doctor.hospital,
                department=doctor.department,
                doctor=doctor,
                scheduled_date=data["scheduled_date"],
                scheduled_slot=data["scheduled_slot"],
                chief_complaint=data.get("chief_complaint", ""),
                status=Appointment.Status.BOOKED,
            )
            enc = Encounter.objects.create(
                appointment=appt,
                patient=patient,
                hospital=doctor.hospital,
                doctor=doctor,
                status=Encounter.Status.CREATED,
            )
            grant = data.get("grant_consent", True)
            Consent.objects.create(
                encounter=enc,
                patient=patient,
                language=request.user.preferred_language or "en",
                state=Consent.State.ACTIVE if grant else Consent.State.NOT_GIVEN,
                granted_at=timezone.now() if grant else None,
                expires_at=(timezone.now() + timedelta(days=7)) if grant else None,
            )
            record_audit_event(
                action="OPD_APPOINTMENT_BOOKED",
                target_type="Appointment",
                target_id=str(appt.id),
                actor_user=request.user,
                hospital=doctor.hospital,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
                metadata={"appointment_number": appt.appointment_number, "consent": "ACTIVE" if grant else "NOT_GIVEN"},
            )
        return Response(_serialize_appointment(appt), status=status.HTTP_201_CREATED)


class DoctorAppointmentQueueView(APIView):
    permission_classes = [IsDoctor]

    def get(self, request):
        doctor = request.user.doctor_profile
        appts = (
            Appointment.objects.select_related(
                "hospital", "department", "doctor__user", "patient__user", "encounter__consent"
            )
            .filter(doctor=doctor, hospital=doctor.hospital)
            .order_by("scheduled_date", "scheduled_slot")
        )
        return Response({"appointments": [_serialize_appointment(a) for a in appts]})


class HospitalAppointmentListView(APIView):
    """Hospital Admin views operational appointment summary strictly within their assigned hospital."""

    permission_classes = [IsHospitalAdmin]

    def get(self, request):
        hospital = request.user.hospital_admin_profile.hospital
        appts = (
            Appointment.objects.select_related(
                "hospital", "department", "doctor__user", "patient__user", "encounter__consent"
            )
            .filter(hospital=hospital)
            .order_by("-scheduled_date", "-scheduled_slot")[:100]
        )
        return Response({"appointments": [_serialize_appointment(a) for a in appts]})
