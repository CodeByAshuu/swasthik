from django.urls import path
from .views import (
    DoctorMeView,
    DoctorMyScheduleView,
    HospitalDoctorApplicationDetailView,
    HospitalDoctorApplicationListCreateView,
    HospitalDoctorApplicationReviewView,
    HospitalDoctorListView,
    HospitalDoctorManageView,
    HospitalDoctorScheduleCreateView,
    PublicDoctorDirectoryView,
)

urlpatterns = [
    path("public/", PublicDoctorDirectoryView.as_view(), name="doctor-public-directory"),
    path("applications/", HospitalDoctorApplicationListCreateView.as_view(), name="doctor-application-list"),
    path("applications/<uuid:pk>/", HospitalDoctorApplicationDetailView.as_view(), name="doctor-application-detail"),
    path("applications/<uuid:pk>/review/", HospitalDoctorApplicationReviewView.as_view(), name="doctor-application-review"),
    path("hospital-doctors/", HospitalDoctorListView.as_view(), name="hospital-doctor-list"),
    path("hospital-doctors/<uuid:pk>/manage/", HospitalDoctorManageView.as_view(), name="hospital-doctor-manage"),
    path("hospital-doctors/<uuid:pk>/schedules/", HospitalDoctorScheduleCreateView.as_view(), name="hospital-doctor-schedule"),
    path("me/", DoctorMeView.as_view(), name="doctor-me"),
    path("me/schedules/", DoctorMyScheduleView.as_view(), name="doctor-my-schedules"),
]
