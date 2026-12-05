"""Custom JWT authentication checking account status, token version, and MFA verification."""

from django.contrib.auth import get_user_model
from rest_framework import exceptions
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken


class SwasthikJWTAuthentication(JWTAuthentication):
    """Enforces active account status, token_version revocation, and full-session scope."""

    def get_user(self, validated_token):
        User = get_user_model()
        user_id = validated_token.get("user_id")
        if not user_id:
            raise InvalidToken("Token missing user identifier.")

        token_type = validated_token.get("swasthik_scope", "FULL_ACCESS")
        if token_type != "FULL_ACCESS":
            raise exceptions.AuthenticationFailed("Incomplete authentication session.")

        try:
            user = User.objects.get(id=user_id)
        except User.DoesNotExist as exc:
            raise exceptions.AuthenticationFailed("Invalid authentication credentials.") from exc

        if not user.is_active or user.account_status != User.AccountStatus.ACTIVE:
            raise exceptions.AuthenticationFailed("Account is not active.")

        token_version = validated_token.get("token_version")
        if token_version != user.token_version:
            raise exceptions.AuthenticationFailed("Session has been revoked. Please sign in again.")

        return user
