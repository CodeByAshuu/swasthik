from django.urls import path
from .views import EncounterConsentToggleView

urlpatterns = [
    path("<uuid:encounter_id>/", EncounterConsentToggleView.as_view(), name="encounter-consent-toggle"),
]
