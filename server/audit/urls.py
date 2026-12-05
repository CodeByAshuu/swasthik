from django.urls import path
from .views import AuditChainVerifyView, AuditLogListView

urlpatterns = [
    path("", AuditLogListView.as_view(), name="audit-list"),
    path("verify-chain/", AuditChainVerifyView.as_view(), name="audit-verify-chain"),
]
