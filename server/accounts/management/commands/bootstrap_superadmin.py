"""Management command to securely bootstrap the initial Super Admin account."""

import getpass
import os
import pyotp
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from accounts.models import User
from audit.models import AuditLog, record_audit_event
from common.crypto import encrypt_text
from common.id_generator import generate_superadmin_code


class Command(BaseCommand):
    help = "Bootstrap the initial Super Admin account safely (no public registration)."

    def add_arguments(self, parser):
        parser.add_argument("--name", default=os.getenv("SWASTHIK_SUPERADMIN_NAME", "Platform Super Admin"))
        parser.add_argument("--email", default=os.getenv("SWASTHIK_SUPERADMIN_EMAIL", "superadmin@swasthik.gov.in"))
        parser.add_argument("--phone", default=os.getenv("SWASTHIK_SUPERADMIN_PHONE", "+919000000001"))
        parser.add_argument(
            "--password",
            nargs="?",
            const="",
            default=os.getenv("SWASTHIK_SUPERADMIN_PASSWORD", ""),
        )
        parser.add_argument(
            "--update",
            action="store_true",
            help="Update existing Super Admin phone/email/name (and password if provided).",
        )
        parser.add_argument(
            "--create-new",
            action="store_true",
            help="Create an additional Super Admin account (e.g. SUP-000002) even if one already exists.",
        )
        parser.add_argument(
            "--login-id",
            default="",
            help="Target specific Super Admin login_id when using --update.",
        )

    def handle(self, *args, **options):
        existing_qs = User.objects.filter(role=User.Role.SUPER_ADMIN)
        existing = (
            existing_qs.filter(login_id=options["login_id"]).first()
            if options["login_id"]
            else existing_qs.first()
        )
        if existing and not options["create_new"]:
            if not options["update"]:
                self.stdout.write(
                    self.style.WARNING(
                        f"Super Admin already exists: {existing.login_id} (phone: {existing.phone}). "
                        "Use --update to modify or --create-new to add another Super Admin."
                    )
                )
                return
            existing.full_name = options["name"]
            existing.email = options["email"]
            existing.phone = options["phone"]
            if options["password"]:
                if len(options["password"]) < 8:
                    raise CommandError("Password must be at least 8 characters.")
                existing.set_password(options["password"])
            existing.save()
            self.stdout.write(self.style.SUCCESS(f"Updated Super Admin {existing.login_id} (phone: {existing.phone})"))
            return

        if options["update"] and options["login_id"] and not existing:
            raise CommandError(f"Super Admin '{options['login_id']}' not found.")

        password = options["password"]
        if not password:
            password = getpass.getpass("Enter Super Admin password (min 8 chars): ")
            confirm = getpass.getpass("Confirm Super Admin password: ")
            if password != confirm:
                raise CommandError("Passwords do not match.")

        if not password or len(password) < 8:
            raise CommandError("A strong password (at least 8 characters) is required.")

        with transaction.atomic():
            login_id = generate_superadmin_code()
            totp_secret = pyotp.random_base32()
            user = User.objects.create_superuser(
                login_id=login_id,
                password=password,
                full_name=options["name"],
                email=options["email"],
                phone=options["phone"],
                mfa_enabled=True,
                mfa_secret_encrypted=encrypt_text(totp_secret),
            )
            record_audit_event(
                action="SUPER_ADMIN_BOOTSTRAPPED",
                target_type="User",
                target_id=str(user.id),
                actor_user=user,
                actor_identifier=user.login_id,
                outcome=AuditLog.Outcome.ALLOW,
                metadata={"login_id": user.login_id},
            )

        self.stdout.write(self.style.SUCCESS(f"Created Super Admin: {user.login_id}"))
        self.stdout.write(f"Email: {user.email}")
        self.stdout.write(f"MFA TOTP Secret (save securely): {totp_secret}")
