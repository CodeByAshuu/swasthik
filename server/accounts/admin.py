from django.contrib import admin
from .models import InvitationToken, OAuthAccount, OTPVerification, SequenceCounter, User


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("login_id", "full_name", "role", "account_status", "phone_verified", "email_verified")
    list_filter = ("role", "account_status", "mfa_enabled")
    search_fields = ("login_id", "full_name", "email")


admin.site.register(SequenceCounter)
admin.site.register(OTPVerification)
admin.site.register(InvitationToken)
admin.site.register(OAuthAccount)
