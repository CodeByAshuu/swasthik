"""Root URL routing for Swasthik Government Hospital OPD Portal."""

from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


def health_check(_request):
    return JsonResponse({"status": "ok", "service": "swasthik-opd-api"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health_check, name="health-check"),
    path("api/auth/", include("accounts.urls")),
    path("api/hospitals/", include("hospitals.urls")),
    path("api/doctors/", include("doctors.urls")),
    path("api/documents/", include("documents.urls")),
    path("api/audit/", include("audit.urls")),
    path("api/appointments/", include("appointments.urls")),
    path("api/consent/", include("consent.urls")),
    path("api/medical-history/", include("medical_history.urls")),
    path("api/ocr/", include("medical_history.ocr_urls")),
]
