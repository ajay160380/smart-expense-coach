import json
import os
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch, MagicMock

from django.contrib.auth.models import User
from django.core.cache import cache
from django.db import connections
from django.test import Client, TestCase, TransactionTestCase
from django.utils import timezone

from tracker.models import OTPVerification, UserProfile
from tracker.views import _hash_otp


class ComprehensiveAuthFlowTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client()

    def _create_otp(self, identifier: str, action: str = "register", raw_otp: str = "482910", expired: bool = False):
        rec = OTPVerification.objects.create(
            identifier=identifier,
            otp_code=_hash_otp(identifier, action, raw_otp),
            action=action,
            is_verified=False,
        )
        if expired:
            OTPVerification.objects.filter(pk=rec.pk).update(
                created_at=timezone.now() - timedelta(minutes=20)
            )
        return rec

    def test_register_web_then_login_api_all_formats(self):
        self._create_otp("919876543210", action="register", raw_otp="112233")
        web_res = self.client.post(
            "/register/",
            data={
                "username": "WebUser_One",
                "email": "WebUser.One@Example.COM",
                "phone_number": "+91 98765-43210",
                "password1": "StrongPass987!",
                "password2": "StrongPass987!",
                "otp": "112233",
            },
            HTTP_X_FORWARDED_FOR="203.0.113.10",
        )
        self.assertEqual(web_res.status_code, 302)
        user = User.objects.get(username="WebUser_One")
        self.assertEqual(user.email, "webuser.one@example.com")
        self.assertEqual(user.profile.phone_number, "919876543210")

        # Login via API in ALL formats (+91, 91, 10-digit, uppercase email, mixed-case username)
        formats = [
            "+91 98765 43210",
            "919876543210",
            "9876543210",
            "WEBUSER.ONE@EXAMPLE.COM",
            "webuser_one",
        ]
        for idx, ident in enumerate(formats):
            resp = self.client.post(
                "/api/login/",
                data=json.dumps({"username": ident, "password": "StrongPass987!"}),
                content_type="application/json",
                HTTP_X_FORWARDED_FOR=f"203.0.113.{20 + idx}",
            )
            self.assertEqual(resp.status_code, 200, f"Failed login for format={ident!r}: {resp.content}")
            self.assertIn("token", resp.json())

    def test_register_api_then_login_web(self):
        self._create_otp("919123456789", action="register", raw_otp="654321")
        api_res = self.client.post(
            "/api/register/",
            data=json.dumps({
                "username": "ApiUser_Two",
                "email": "ApiUser.Two@Example.COM",
                "phone_number": "9123456789",
                "password": "StrongPass654!",
                "otp": "654321",
            }),
            content_type="application/json",
            HTTP_X_FORWARDED_FOR="198.51.100.11",
        )
        self.assertEqual(api_res.status_code, 201)

        # Login via web with 10-digit phone and uppercase email
        login_res = self.client.post(
            "/login/",
            data={"username": "+91 91234-56789", "password": "StrongPass654!"},
            HTTP_X_FORWARDED_FOR="198.51.100.12",
        )
        self.assertEqual(login_res.status_code, 302)
        self.client.logout()

        login_email_res = self.client.post(
            "/login/",
            data={"username": "APIUSER.TWO@EXAMPLE.COM", "password": "StrongPass654!"},
            HTTP_X_FORWARDED_FOR="198.51.100.13",
        )
        self.assertEqual(login_email_res.status_code, 302)

    def test_wrong_password_and_identifier_lockout(self):
        user = User.objects.create_user("lockuser", "lock@example.com", "RightPass123!")
        UserProfile.objects.create(user=user, phone_number="919000111222")

        for attempt in range(5):
            r = self.client.post(
                "/api/login/",
                data=json.dumps({"username": "9000111222", "password": "WrongPassword!"}),
                content_type="application/json",
                HTTP_X_FORWARDED_FOR=f"198.51.100.{30 + attempt}",
            )
            self.assertEqual(r.status_code, 401)

        # 6th attempt for same identifier (even from a new IP) must be locked out (429)
        r_locked = self.client.post(
            "/api/login/",
            data=json.dumps({"username": "+91 9000111222", "password": "RightPass123!"}),
            content_type="application/json",
            HTTP_X_FORWARDED_FOR="198.51.100.99",
        )
        self.assertEqual(r_locked.status_code, 429)
        data = r_locked.json()
        self.assertEqual(data.get("code"), "RATE_LIMITED")
        self.assertIn("retry_after", data)

    def test_duplicate_phone_and_email_rejected(self):
        u = User.objects.create_user("dupowner", "dup@example.com", "StrongPass123!")
        UserProfile.objects.create(user=u, phone_number="919777666555")

        self._create_otp("919777666555", action="register", raw_otp="111222")
        r_phone = self.client.post(
            "/api/register/",
            data=json.dumps({
                "username": "otheruser1",
                "email": "other1@example.com",
                "phone_number": "9777666555",
                "password": "StrongPass123!",
                "otp": "111222",
            }),
            content_type="application/json",
            HTTP_X_FORWARDED_FOR="203.0.113.41",
        )
        self.assertEqual(r_phone.status_code, 400)
        self.assertEqual(r_phone.json().get("code"), "PHONE_ALREADY_EXISTS")

        self._create_otp("919777666554", action="register", raw_otp="111222")
        r_email = self.client.post(
            "/api/register/",
            data=json.dumps({
                "username": "otheruser2",
                "email": "DUP@EXAMPLE.COM",
                "phone_number": "9777666554",
                "password": "StrongPass123!",
                "otp": "111222",
            }),
            content_type="application/json",
            HTTP_X_FORWARDED_FOR="203.0.113.42",
        )
        self.assertEqual(r_email.status_code, 400)
        self.assertEqual(r_email.json().get("code"), "EMAIL_ALREADY_EXISTS")

    def test_expired_and_wrong_otp_rejected(self):
        self._create_otp("919666555444", action="register", raw_otp="777888", expired=True)
        r_exp = self.client.post(
            "/api/auth/verify-otp/",
            data=json.dumps({"identifier": "9666555444", "otp": "777888", "action": "register"}),
            content_type="application/json",
            HTTP_X_FORWARDED_FOR="203.0.113.51",
        )
        self.assertEqual(r_exp.status_code, 400)
        self.assertEqual(r_exp.json().get("code"), "OTP_INVALID")

        self._create_otp("919666555333", action="register", raw_otp="777888", expired=False)
        r_wrong = self.client.post(
            "/api/auth/verify-otp/",
            data=json.dumps({"identifier": "9666555333", "otp": "000000", "action": "register"}),
            content_type="application/json",
            HTTP_X_FORWARDED_FOR="203.0.113.52",
        )
        self.assertEqual(r_wrong.status_code, 400)
        self.assertEqual(r_wrong.json().get("code"), "OTP_INVALID")

    def test_rate_limit_is_per_ip_not_global(self):
        # /api/register/ allows 5/min per real client IP via X-Forwarded-For
        for _ in range(5):
            r = self.client.post(
                "/api/register/",
                data=json.dumps({"username": "x"}),
                content_type="application/json",
                HTTP_X_FORWARDED_FOR="192.0.2.10",
            )
            self.assertNotEqual(r.status_code, 429)

        # 6th request from IP A is throttled
        r_blocked = self.client.post(
            "/api/register/",
            data=json.dumps({"username": "x"}),
            content_type="application/json",
            HTTP_X_FORWARDED_FOR="192.0.2.10",
        )
        self.assertEqual(r_blocked.status_code, 429)
        self.assertEqual(r_blocked.json().get("code"), "RATE_LIMITED")

        # Request from IP B must NOT be blocked
        r_ip_b = self.client.post(
            "/api/register/",
            data=json.dumps({"username": "x"}),
            content_type="application/json",
            HTTP_X_FORWARDED_FOR="192.0.2.11",
        )
        self.assertNotEqual(r_ip_b.status_code, 429)

    def test_google_login_existing_email(self):
        existing = User.objects.create_user("existing_g", "existing.g@gmail.com", "Pass123!")
        UserProfile.objects.create(user=existing, phone_number="919555444333", email_verified=True)

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "email": "Existing.G@gmail.com",
            "email_verified": "true",
            "name": "Existing User",
            "aud": "600331588079-n2cpn41g5gev34u59v1v76pflsovhm93.apps.googleusercontent.com",
        }

        with patch("requests.get", return_value=mock_resp):
            r = self.client.post(
                "/api/auth/google/",
                data=json.dumps({"id_token": "fake-valid-id-token"}),
                content_type="application/json",
                HTTP_X_FORWARDED_FOR="203.0.113.77",
            )

        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertEqual(body["user_id"], existing.pk)
        self.assertFalse(body["is_new"])
        self.assertFalse(body["needs_phone"])
        self.assertEqual(User.objects.filter(email__iexact="existing.g@gmail.com").count(), 1)

    def test_no_ratelimit_key_ip_in_codebase(self):
        tracker_dir = Path(__file__).resolve().parent
        offenders = []
        for py_file in tracker_dir.rglob("*.py"):
            if py_file.name == Path(__file__).name or "migrations" in py_file.parts:
                continue
            content = py_file.read_text(encoding="utf-8")
            for lineno, line in enumerate(content.splitlines(), 1):
                stripped = line.lstrip()
                if stripped.startswith("@ratelimit(") and "key='ip'" in stripped.replace('"', "'"):
                    offenders.append(f"{py_file.name}:{lineno}")
        self.assertEqual(offenders, [], f"Found forbidden @ratelimit(key='ip'): {offenders}")


class ConcurrentRegistrationTests(TransactionTestCase):
    def setUp(self):
        cache.clear()

    def test_concurrent_registration_same_phone_only_one_succeeds(self):
        phone = "919444333222"
        OTPVerification.objects.create(
            identifier=phone,
            otp_code=_hash_otp(phone, "register", "556677"),
            action="register",
            is_verified=False,
        )

        barrier = threading.Barrier(2)
        results = []

        def worker(idx):
            connections.close_all()
            client = Client()
            try:
                barrier.wait(timeout=5)
                resp = client.post(
                    "/api/register/",
                    data=json.dumps({
                        "username": f"conc_user_{idx}",
                        "email": f"conc_{idx}@example.com",
                        "phone_number": phone,
                        "password": "StrongPass123!",
                        "otp": "556677",
                    }),
                    content_type="application/json",
                    HTTP_X_FORWARDED_FOR=f"203.0.113.{80 + idx}",
                )
                results.append(resp.status_code)
            except Exception as exc:
                results.append(str(exc))
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(worker, 1)
            f2 = pool.submit(worker, 2)
            f1.result()
            f2.result()

        created_count = results.count(201)
        self.assertEqual(created_count, 1, f"Expected exactly 1 registration to succeed, got results={results}")
        self.assertEqual(UserProfile.objects.filter(phone_number=phone).count(), 1)
