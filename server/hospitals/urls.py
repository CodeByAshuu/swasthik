from django.urls import path
from .views import (
    HospitalAdminDepartmentDetailView,
    HospitalAdminDepartmentListCreateView,
    HospitalAdminMyHospitalView,
    HospitalApplicationSubmitView,
    PublicHospitalDirectoryView,
    SuperAdminHospitalAdminStatusView,
    SuperAdminHospitalApplicationDetailView,
    SuperAdminHospitalApplicationListView,
    SuperAdminHospitalApplicationReviewView,
    SuperAdminHospitalListView,
    SuperAdminHospitalStatusView,
    SuperAdminOverviewView,
    SuperAdminResendHospitalAdminInviteView,
)

urlpatterns = [
    path("apply/", HospitalApplicationSubmitView.as_view(), name="hospital-apply"),
    path("public/", PublicHospitalDirectoryView.as_view(), name="hospital-public-directory"),
    path("superadmin/overview/", SuperAdminOverviewView.as_view(), name="superadmin-overview"),
    path("applications/", SuperAdminHospitalApplicationListView.as_view(), name="hospital-application-list"),
    path("applications/<uuid:pk>/", SuperAdminHospitalApplicationDetailView.as_view(), name="hospital-application-detail"),
    path("applications/<uuid:pk>/review/", SuperAdminHospitalApplicationReviewView.as_view(), name="hospital-application-review"),
    path("admins/<uuid:pk>/status/", SuperAdminHospitalAdminStatusView.as_view(), name="hospital-admin-status"),
    path("admins/<uuid:pk>/resend-invite/", SuperAdminResendHospitalAdminInviteView.as_view(), name="hospital-admin-resend-invite"),
    path("my-hospital/", HospitalAdminMyHospitalView.as_view(), name="hospital-admin-my-hospital"),
    path("my-hospital/departments/", HospitalAdminDepartmentListCreateView.as_view(), name="hospital-admin-departments"),
    path("my-hospital/departments/<uuid:dept_id>/", HospitalAdminDepartmentDetailView.as_view(), name="hospital-admin-department-detail"),
    path("", SuperAdminHospitalListView.as_view(), name="superadmin-hospital-list"),
    path("<uuid:pk>/status/", SuperAdminHospitalStatusView.as_view(), name="superadmin-hospital-status"),
]
