"""Consultation & Prescription endpoints enforcing strict hospital/doctor/consent gate."""

from django.db import transaction
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from appointments.models import Appointment
from audit.models import AuditLog, record_audit_event
from common.permissions import IsDoctor, IsPatient
from documents.models import SecureDocument
from documents.views import validate_and_store_uploaded_document
from encounters.models import Encounter

from .models import ConsultationRecord, OCRDraft, Prescription


class PrescriptionItemSerializer(serializers.Serializer):
    medication_name = serializers.CharField(max_length=150)
    dosage = serializers.CharField(max_length=80)
    frequency = serializers.CharField(max_length=80)
    duration_days = serializers.IntegerField(min_value=1, max_value=365, default=5)
    instructions = serializers.CharField(required=False, allow_blank=True, default="")


class ConsultationWriteSerializer(serializers.Serializer):
    symptoms_summary = serializers.CharField(required=False, allow_blank=True, default="")
    clinical_notes = serializers.CharField(required=False, allow_blank=True, default="")
    diagnosis = serializers.CharField(required=False, allow_blank=True, default="")
    vitals = serializers.DictField(required=False, default=dict)
    follow_up_date = serializers.DateField(required=False, allow_null=True)
    is_finalized = serializers.BooleanField(default=True)
    prescriptions = PrescriptionItemSerializer(many=True, required=False, default=list)


def _authorize_doctor_encounter(user, encounter_id, request):
    doctor = user.doctor_profile
    enc = (
        Encounter.objects.select_related("patient__user", "hospital", "doctor", "appointment", "consent")
        .filter(id=encounter_id)
        .first()
    )
    if not enc or str(enc.doctor_id) != str(doctor.id) or str(enc.hospital_id) != str(doctor.hospital_id):
        record_audit_event(
            action="UNAUTHORIZED_ENCOUNTER_ACCESS",
            target_type="Encounter",
            target_id=str(encounter_id),
            actor_user=user,
            hospital=doctor.hospital,
            outcome=AuditLog.Outcome.DENY,
            request=request,
            metadata={"reason": "not_assigned_or_cross_hospital"},
        )
        return None, Response({"detail": "Encounter not found or access denied."}, status=status.HTTP_403_FORBIDDEN)

    consent = getattr(enc, "consent", None)
    if not consent or not consent.is_active_now():
        record_audit_event(
            action="CONSENT_BLOCKED_ACCESS",
            target_type="Encounter",
            target_id=str(enc.id),
            actor_user=user,
            hospital=doctor.hospital,
            outcome=AuditLog.Outcome.DENY,
            request=request,
            metadata={"consent_state": consent.state if consent else "MISSING"},
        )
        return None, Response(
            {"detail": "Patient consent is not active for this encounter."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return enc, None


def _serialize_consultation(rec: ConsultationRecord) -> dict:
    return {
        "id": str(rec.id),
        "encounter_id": str(rec.encounter_id),
        "hospital_name": rec.hospital.hospital_name,
        "hospital_code": rec.hospital.hospital_code,
        "doctor_name": rec.doctor.user.full_name,
        "doctor_code": rec.doctor.doctor_code,
        "specialization": rec.doctor.specialization,
        "symptoms_summary": rec.symptoms_summary,
        "clinical_notes": rec.clinical_notes,
        "diagnosis": rec.diagnosis,
        "vitals": rec.vitals,
        "follow_up_date": rec.follow_up_date.isoformat() if rec.follow_up_date else None,
        "is_finalized": rec.is_finalized,
        "updated_at": rec.updated_at.isoformat(),
        "prescriptions": [
            {
                "id": str(p.id),
                "medication_name": p.medication_name,
                "dosage": p.dosage,
                "frequency": p.frequency,
                "duration_days": p.duration_days,
                "instructions": p.instructions,
            }
            for p in rec.prescriptions.all()
        ],
    }


class DoctorEncounterRecordView(APIView):
    permission_classes = [IsDoctor]

    def get(self, request, encounter_id):
        enc, err = _authorize_doctor_encounter(request.user, encounter_id, request)
        if err:
            return err

        record_audit_event(
            action="DOCTOR_VIEWED_ENCOUNTER_HISTORY",
            target_type="Encounter",
            target_id=str(enc.id),
            actor_user=request.user,
            hospital=enc.hospital,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
        )

        # Patient's prior consultations at same or consented records + documents
        past_consults = (
            ConsultationRecord.objects.select_related("hospital", "doctor__user")
            .prefetch_related("prescriptions")
            .filter(patient=enc.patient, is_finalized=True)
            .order_by("-created_at")[:10]
        )
        patient_docs = SecureDocument.objects.filter(
            owner_type=SecureDocument.OwnerType.PATIENT_RECORD, owner_id=enc.patient_id
        )
        current_rec = getattr(enc, "consultation", None)
        return Response(
            {
                "encounter": {
                    "id": str(enc.id),
                    "status": enc.status,
                    "appointment_number": enc.appointment.appointment_number,
                    "chief_complaint": enc.appointment.chief_complaint,
                    "consent_state": enc.consent.state,
                },
                "patient": {
                    "id": str(enc.patient_id),
                    "patient_code": enc.patient.patient_code,
                    "full_name": enc.patient.user.full_name,
                    "date_of_birth": enc.patient.date_of_birth.isoformat() if enc.patient.date_of_birth else None,
                    "gender": enc.patient.gender,
                    "blood_group": enc.patient.blood_group,
                },
                "current_consultation": _serialize_consultation(current_rec) if current_rec else None,
                "medical_history": [_serialize_consultation(c) for c in past_consults],
                "documents": [
                    {
                        "id": str(d.id),
                        "doc_category": d.doc_category,
                        "original_filename": d.original_filename,
                        "download_url": f"/api/documents/{d.id}/download/",
                        "created_at": d.created_at.isoformat(),
                    }
                    for d in patient_docs
                ],
                "ocr_drafts": [
                    {"id": str(draft.id), "status": draft.status, "updated_at": draft.updated_at.isoformat()}
                    for draft in OCRDraft.objects.filter(patient=enc.patient).order_by("-updated_at")
                ],
            }
        )

    def post(self, request, encounter_id):
        enc, err = _authorize_doctor_encounter(request.user, encounter_id, request)
        if err:
            return err

        serializer = ConsultationWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        with transaction.atomic():
            rec, _ = ConsultationRecord.objects.update_or_create(
                encounter=enc,
                defaults={
                    "patient": enc.patient,
                    "hospital": enc.hospital,
                    "doctor": enc.doctor,
                    "symptoms_summary": data.get("symptoms_summary", ""),
                    "clinical_notes": data.get("clinical_notes", ""),
                    "diagnosis": data.get("diagnosis", ""),
                    "vitals": data.get("vitals", {}),
                    "follow_up_date": data.get("follow_up_date"),
                    "is_finalized": data.get("is_finalized", True),
                },
            )
            rec.prescriptions.all().delete()
            for item in data.get("prescriptions", []):
                Prescription.objects.create(consultation=rec, **item)

            if data.get("is_finalized", True):
                enc.status = Encounter.Status.COMPLETED
                enc.appointment.status = Appointment.Status.COMPLETED
            else:
                enc.status = Encounter.Status.IN_CONSULTATION
                enc.appointment.status = Appointment.Status.IN_CONSULTATION
            enc.save(update_fields=["status", "updated_at"])
            enc.appointment.save(update_fields=["status", "updated_at"])

            record_audit_event(
                action="CONSULTATION_RECORD_SAVED",
                target_type="ConsultationRecord",
                target_id=str(rec.id),
                actor_user=request.user,
                hospital=enc.hospital,
                outcome=AuditLog.Outcome.ALLOW,
                request=request,
                metadata={"finalized": rec.is_finalized, "prescriptions_count": rec.prescriptions.count()},
            )
        return Response(_serialize_consultation(rec), status=status.HTTP_200_OK)


class PatientMedicalHistoryView(APIView):
    permission_classes = [IsPatient]

    def get(self, request):
        patient = request.user.patient_profile
        records = (
            ConsultationRecord.objects.select_related("hospital", "doctor__user")
            .prefetch_related("prescriptions")
            .filter(patient=patient)
            .order_by("-created_at")
        )
        docs = SecureDocument.objects.filter(
            owner_type=SecureDocument.OwnerType.PATIENT_RECORD, owner_id=patient.id
        ).order_by("-created_at")
        return Response(
            {
                "consultations": [_serialize_consultation(r) for r in records],
                "documents": [
                    {
                        "id": str(d.id),
                        "doc_category": d.doc_category,
                        "original_filename": d.original_filename,
                        "file_size": d.file_size,
                        "download_url": f"/api/documents/{d.id}/download/",
                        "created_at": d.created_at.isoformat(),
                    }
                    for d in docs
                ],
            }
        )


class PatientDocumentUploadView(APIView):
    permission_classes = [IsPatient]

    def post(self, request):
        patient = request.user.patient_profile
        uploaded = request.FILES.get("document")
        if not uploaded:
            return Response({"detail": "Document file is required."}, status=status.HTTP_400_BAD_REQUEST)
        category = request.data.get("doc_category", SecureDocument.DocCategory.LAB_REPORT)
        doc = validate_and_store_uploaded_document(
            uploaded_file=uploaded,
            owner_type=SecureDocument.OwnerType.PATIENT_RECORD,
            owner_id=patient.id,
            doc_category=category,
            uploaded_by=request.user,
        )
        record_audit_event(
            action="PATIENT_DOCUMENT_UPLOADED",
            target_type="SecureDocument",
            target_id=str(doc.id),
            actor_user=request.user,
            outcome=AuditLog.Outcome.ALLOW,
            request=request,
        )
        return Response(
            {
                "id": str(doc.id),
                "doc_category": doc.doc_category,
                "original_filename": doc.original_filename,
                "download_url": f"/api/documents/{doc.id}/download/",
            },
            status=status.HTTP_201_CREATED,
        )
