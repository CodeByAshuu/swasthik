from django.urls import path
from .views import (
    DoctorEncounterRecordView,
    PatientDocumentUploadView,
    PatientMedicalHistoryView,
)

urlpatterns = [
    path("my-records/", PatientMedicalHistoryView.as_view(), name="patient-medical-history"),
    path("my-documents/upload/", PatientDocumentUploadView.as_view(), name="patient-document-upload"),
    path("encounters/<uuid:encounter_id>/", DoctorEncounterRecordView.as_view(), name="doctor-encounter-record"),
]
