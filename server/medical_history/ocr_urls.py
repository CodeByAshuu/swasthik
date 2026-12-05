from django.urls import path

from .ocr_views import (
    OCRDocumentDetailView,
    OCRDocumentFileView,
    OCRDraftCreateView,
    OCRDraftDetailView,
    OCRDraftVerifyView,
    OCRParseView,
)

urlpatterns = [
    path("parse", OCRParseView.as_view(), name="ocr-parse"),
    path("documents/<uuid:document_id>", OCRDocumentDetailView.as_view(), name="ocr-document-detail"),
    path("documents/<uuid:document_id>/file", OCRDocumentFileView.as_view(), name="ocr-document-file"),
    path("drafts", OCRDraftCreateView.as_view(), name="ocr-draft-create"),
    path("drafts/<uuid:draft_id>", OCRDraftDetailView.as_view(), name="ocr-draft-detail"),
    path("drafts/<uuid:draft_id>/verify", OCRDraftVerifyView.as_view(), name="ocr-draft-verify"),
]
