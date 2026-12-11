import json
import os
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import RequestFactory, TestCase, override_settings
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from tracker.models import Expense, OTPVerification, UserProfile


def _mock_resp(status_code=200, payload=None):
    return SimpleNamespace(status_code=status_code, json=lambda: payload or {})


class FinalAuditEndToEndAndGoogleTests(TestCase):
    def setUp(self):
        cache.clear()

    def _api_login(self, identifier, password, ip='198.51.100.10'):
        return self.client.post(
            '/api/login/',
            data=json.dumps({'username': identifier, 'password': password}),
            content_type='application/json',
            HTTP_X_FORWARDED_FOR=ip,
        )

    def test_google_login_and_complete_profile_api_paths(self):
        # 1. Audience mismatch in id_token with no access_token -> 401
        with patch('requests.get', return_value=_mock_resp(200, {
            'aud': 'wrong-client-id.apps.googleusercontent.com',
            'email': 'bad@gmail.com',
            'email_verified': 'true',
        })):
            res_bad = self.client.post(
                '/api/auth/google/',
                data=json.dumps({'id_token': 'fake-jwt', 'mode': 'register'}),
                content_type='application/json',
            )
        self.assertEqual(res_bad.status_code, 401)

        # 2. Valid Google id_token for fresh user -> creates user with g_ placeholder & needs_phone=True
        with patch('requests.get', return_value=_mock_resp(200, {
            'aud': '600331588079-n2cpn41g5gev34u59v1v76pflsovhm93.apps.googleusercontent.com',
            'email': 'FreshGoogle@gmail.com',
            'email_verified': 'true',
            'name': 'Fresh Google',
        })):
            res_g = self.client.post(
                '/api/auth/google/',
                data=json.dumps({'id_token': 'valid-jwt', 'mode': 'register'}),
                content_type='application/json',
            )
        self.assertEqual(res_g.status_code, 200)
        g_data = res_g.json()
        self.assertTrue(g_data['needs_phone'])
        self.assertTrue(g_data['token'])

        # 3. Wrong OTP on complete-google-profile -> 400
        OTPVerification.objects.create(
            identifier='919876501234', otp_code='111222', action='link_phone', is_verified=False
        )
        res_wrong_otp = self.client.post(
            '/api/auth/complete-google-profile/',
            data=json.dumps({
                'token': g_data['token'],
                'phone_number': '9876501234',
                'otp': '000000',
                'consent_accepted': True,
            }),
            content_type='application/json',
        )
        self.assertEqual(res_wrong_otp.status_code, 400)

        # 4. Duplicate phone owned by another user -> 400 PHONE_ALREADY_EXISTS
        other_u = User.objects.create_user(username='other_g', email='other_g@example.com', password='StrongPassword99!')
        UserProfile.objects.create(user=other_u, phone_number='919000011111', phone_verified=True)
        res_dup = self.client.post(
            '/api/auth/complete-google-profile/',
            data=json.dumps({
                'token': g_data['token'],
                'phone_number': '9000011111',
                'otp': '111222',
                'consent_accepted': True,
            }),
            content_type='application/json',
        )
        self.assertEqual(res_dup.status_code, 400)
        self.assertEqual(res_dup.json().get('code'), 'PHONE_ALREADY_EXISTS')

        # 5. Valid OTP -> 200, canonical phone saved, phone_verified=True
        res_ok = self.client.post(
            '/api/auth/complete-google-profile/',
            data=json.dumps({
                'token': g_data['token'],
                'phone_number': '+91 98765 01234',
                'otp': '111222',
                'consent_accepted': True,
            }),
            content_type='application/json',
        )
        self.assertEqual(res_ok.status_code, 200)
        prof = UserProfile.objects.get(user__email__iexact='freshgoogle@gmail.com')
        self.assertEqual(prof.phone_number, '919876501234')
        self.assertTrue(prof.phone_verified)

        # 6. Second Google login now returns needs_phone=False
        with patch('requests.get', return_value=_mock_resp(200, {
            'aud': '600331588079-n2cpn41g5gev34u59v1v76pflsovhm93.apps.googleusercontent.com',
            'email': 'freshgoogle@gmail.com',
            'email_verified': 'true',
        })):
            res_g2 = self.client.post(
                '/api/auth/google/',
                data=json.dumps({'id_token': 'valid-jwt-2', 'mode': 'login'}),
                content_type='application/json',
            )
        self.assertEqual(res_g2.status_code, 200)
        self.assertFalse(res_g2.json()['needs_phone'])

    def test_fresh_user_end_to_end_lifecycle(self):
        # 1. Register with OTP + consent
        OTPVerification.objects.create(
            identifier='919811122233', otp_code='445566', action='register', is_verified=False
        )
        res_reg = self.client.post(
            '/api/register/',
            data=json.dumps({
                'username': 'FreshUser01',
                'phone_number': '9811122233',
                'email': 'FreshUser01@Example.com',
                'password': 'StrongPassword99!',
                'otp': '445566',
                'consent_accepted': True,
                'consent_version': '2026-12',
            }),
            content_type='application/json',
        )
        self.assertEqual(res_reg.status_code, 201)

        # 2. Login with username, phone (all formats), and email
        token = None
        for ident in ['FreshUser01', 'freshuser01', '9811122233', '919811122233', '+919811122233', 'FRESHUSER01@EXAMPLE.COM']:
            r = self._api_login(ident, 'StrongPassword99!')
            self.assertEqual(r.status_code, 200, f'Login failed for {ident}: {r.content}')
            token = r.json()['token']

        # 3. Forgot password -> verify OTP -> reset via OTP
        OTPVerification.objects.create(
            identifier='919811122233', otp_code='778899', action='reset', is_verified=True
        )
        res_reset = self.client.post(
            '/api/auth/reset-password/',
            data=json.dumps({
                'identifier': '9811122233',
                'otp': '778899',
                'new_password': 'ResetPassword88!',
            }),
            content_type='application/json',
        )
        self.assertEqual(res_reset.status_code, 200)
        self.assertEqual(self._api_login('freshuser01', 'StrongPassword99!').status_code, 401)
        res_new_login = self._api_login('freshuser01', 'ResetPassword88!')
        self.assertEqual(res_new_login.status_code, 200)
        token = res_new_login.json()['token']

        # 4. Change password (authenticated)
        api_c = APIClient()
        api_c.credentials(HTTP_AUTHORIZATION=f'Token {token}')
        res_cp = api_c.post(
            '/api/auth/change-password/',
            data=json.dumps({'old_password': 'ResetPassword88!', 'new_password': 'FinalPassword77!'}),
            content_type='application/json',
        )
        self.assertEqual(res_cp.status_code, 200)
        self.assertEqual(self._api_login('9811122233', 'FinalPassword77!').status_code, 200)

        # 5. Delete account with current password
        res_del = api_c.post(
            '/api/auth/delete-account/',
            data=json.dumps({'password': 'FinalPassword77!'}),
            content_type='application/json',
        )
        self.assertEqual(res_del.status_code, 200)
        self.assertFalse(User.objects.filter(username__iexact='FreshUser01').exists())
        self.assertIn(self._api_login('freshuser01', 'FinalPassword77!').status_code, (400, 401, 404))

    def test_old_legacy_user_end_to_end_lifecycle(self):
        # Simulate pre-Phase7 legacy user with DRF Token, no consent_at, existing Expense
        old_user = User.objects.create_user(
            username='legacy_u1', email='legacy_u1@example.com', password='LegacyPassword99!'
        )
        UserProfile.objects.create(
            user=old_user,
            phone_number='919722233344',
            phone_verified=True,
            email_verified=True,
        )
        legacy_tok = Token.objects.create(user=old_user)
        Expense.objects.create(user=old_user, amount=250, category='food', description='Legacy chai')

        api_c = APIClient()
        api_c.credentials(HTTP_AUTHORIZATION=f'Token {legacy_tok.key}')
        self.assertEqual(api_c.get('/api/profile/').status_code, 200)

        # 1. Login via username, phone formats, email
        for ident in ['legacy_u1', '9722233344', '919722233344', '+919722233344', 'LEGACY_U1@EXAMPLE.COM']:
            self.assertEqual(self._api_login(ident, 'LegacyPassword99!').status_code, 200)

        # 2. Google login with existing old user's email -> logs in without needs_phone
        with patch('requests.get', return_value=_mock_resp(200, {
            'aud': '600331588079-n2cpn41g5gev34u59v1v76pflsovhm93.apps.googleusercontent.com',
            'email': 'legacy_u1@example.com',
            'email_verified': 'true',
        })):
            res_g = self.client.post(
                '/api/auth/google/',
                data=json.dumps({'id_token': 'legacy-jwt', 'mode': 'login'}),
                content_type='application/json',
            )
        self.assertEqual(res_g.status_code, 200)
        self.assertFalse(res_g.json()['is_new'])
        self.assertFalse(res_g.json()['needs_phone'])

        # 3. Forgot password + reset
        OTPVerification.objects.create(
            identifier='legacy_u1@example.com', otp_code='654321', action='reset', is_verified=True
        )
        res_reset = self.client.post(
            '/api/auth/reset-password/',
            data=json.dumps({
                'identifier': 'legacy_u1@example.com',
                'otp': '654321',
                'new_password': 'LegacyReset88!',
            }),
            content_type='application/json',
        )
        self.assertEqual(res_reset.status_code, 200)
        res_after_reset = self._api_login('legacy_u1', 'LegacyReset88!')
        self.assertEqual(res_after_reset.status_code, 200)
        # Old token was revoked on password reset; authenticate with fresh token
        api_c.credentials(HTTP_AUTHORIZATION=f"Token {res_after_reset.json()['token']}")

        # 4. Change password
        res_cp = api_c.post(
            '/api/auth/change-password/',
            data=json.dumps({'old_password': 'LegacyReset88!', 'new_password': 'LegacyChanged77!'}),
            content_type='application/json',
        )
        self.assertEqual(res_cp.status_code, 200)

        # 5. Delete account via OTP
        OTPVerification.objects.create(
            identifier='919722233344', otp_code='223344', action='delete_account', is_verified=False
        )
        res_del = api_c.post(
            '/api/auth/delete-account/',
            data=json.dumps({'otp': '223344'}),
            content_type='application/json',
        )
        self.assertEqual(res_del.status_code, 200)
        self.assertFalse(User.objects.filter(pk=old_user.pk).exists())
        self.assertFalse(Expense.all_objects.filter(user_id=old_user.pk).exists())

    def test_otp_bypass_fails_in_production_and_requires_all_guards(self):
        from tracker.views._monolith import _verify_otp_record

        rec = OTPVerification.objects.create(
            identifier='919800011122', otp_code='739182', action='register', is_verified=False
        )
        rf = RequestFactory()
        local_req = rf.post('/', HTTP_HOST='localhost:8000')
        prod_req = rf.post('/', HTTP_HOST='expense-coach-prxm.onrender.com')

        # 1. Fails in production-like settings (DEBUG=False) even if ALLOW_TEST_OTP=true on localhost
        with override_settings(DEBUG=False, IS_TESTING=False):
            with patch.dict(os.environ, {'ALLOW_TEST_OTP': 'true'}, clear=False):
                self.assertFalse(_verify_otp_record(rec, '123456', 'register', request=local_req))
                self.assertFalse(_verify_otp_record(rec, '999999', 'register', request=local_req))

        # 2. Fails when DEBUG=True without ALLOW_TEST_OTP=true
        with override_settings(DEBUG=True, IS_TESTING=False):
            with patch.dict(os.environ, {'ALLOW_TEST_OTP': 'false'}, clear=False):
                self.assertFalse(_verify_otp_record(rec, '123456', 'register', request=local_req))

        # 3. Fails when DEBUG=True + ALLOW_TEST_OTP=true but non-local host
        with override_settings(DEBUG=True, IS_TESTING=False):
            with patch.dict(os.environ, {'ALLOW_TEST_OTP': 'true'}, clear=False):
                self.assertFalse(_verify_otp_record(rec, '123456', 'register', request=prod_req))
                # Works only when all three guards hold (DEBUG=True + ALLOW_TEST_OTP=true + localhost)
                self.assertTrue(_verify_otp_record(rec, '123456', 'register', request=local_req))

    def test_settings_refuses_to_start_if_debug_true_and_render_set(self):
        backend_dir = str(Path(__file__).resolve().parent.parent)
        env = os.environ.copy()
        env.update({
            'DEBUG': 'True',
            'RENDER': 'true',
            'DJANGO_SECRET_KEY': 'test-only-key',
        })
        proc = subprocess.run(
            [sys.executable, '-c', 'import expense_project.settings'],
            cwd=backend_dir,
            env=env,
            capture_output=True,
            text=True,
            timeout=15,
        )
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn('DEBUG=True is forbidden when running on Render', proc.stderr)
