from django.urls import path
from .views import DocumentDownloadView

urlpatterns = [
    path("<uuid:doc_id>/download/", DocumentDownloadView.as_view(), name="document-download"),
]
