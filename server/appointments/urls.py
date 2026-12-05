from django.urls import path
from .views import (
    DoctorAppointmentQueueView,
    HospitalAppointmentListView,
    PatientAppointmentListBookView,
)

urlpatterns = [
    path("my/", PatientAppointmentListBookView.as_view(), name="patient-appointments"),
    path("doctor-queue/", DoctorAppointmentQueueView.as_view(), name="doctor-queue"),
    path("hospital/", HospitalAppointmentListView.as_view(), name="hospital-appointments"),
]
