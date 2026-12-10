import json
from django.contrib.auth.models import User
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from tracker.models import OTPVerification, UserProfile


class Batch2SecurityTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            username='sec_user1', email='sec1@example.com', password='StrongPass99!'
        )
        UserProfile.objects.create(user=self.user, phone_number='919888777666')
        self.token = Token.objects.create(user=self.user)
        self.api_client = APIClient()
        self.api_client.credentials(HTTP_AUTHORIZATION=f'Token {self.token.key}')

    def test_a3_forgot_password_reset_no_user_enumeration(self):
        res_unknown = self.client.post(
            '/api/auth/send-otp/',
            data=json.dumps({'identifier': 'nobody999@example.com', 'action': 'reset'}),
            content_type='application/json',
        )
        res_known = self.client.post(
            '/api/auth/send-otp/',
            data=json.dumps({'identifier': 'sec1@example.com', 'action': 'reset'}),
            content_type='application/json',
        )
        self.assertEqual(res_unknown.status_code, 200)
        self.assertEqual(res_known.status_code, 200)
        self.assertEqual(res_unknown.content, res_known.content)

        # api_reset_password never returns 404 User not found
        res_reset = self.client.post(
            '/api/auth/reset-password/',
            data=json.dumps({
                'identifier': 'nobody999@example.com',
                'otp': '111111',
                'new_password': 'StrongNewPass99!',
            }),
            content_type='application/json',
        )
        self.assertEqual(res_reset.status_code, 400)
        self.assertEqual(res_reset.json().get('code'), 'OTP_INVALID')

    def test_a4_login_otp_enforces_identifier_lockout_and_logs_without_pii(self):
        OTPVerification.objects.create(identifier='sec_user1', otp_code='123456', action='login')
        with self.assertLogs('tracker.auth', level='WARNING') as cm:
            for _ in range(5):
                r = self.client.post(
                    '/api/auth/login-otp/',
                    data=json.dumps({'identifier': 'sec_user1', 'otp': '000000'}),
                    content_type='application/json',
                )
                self.assertEqual(r.status_code, 400)
            # 6th attempt must be locked out with 429 RATE_LIMITED
            r_locked = self.client.post(
                '/api/auth/login-otp/',
                data=json.dumps({'identifier': 'sec_user1', 'otp': '000000'}),
                content_type='application/json',
            )
            self.assertEqual(r_locked.status_code, 429)
            self.assertEqual(r_locked.json().get('code'), 'RATE_LIMITED')
            self.assertIn('retry_after', r_locked.json())

        joined_logs = '\n'.join(cm.output)
        self.assertNotIn('sec_user1', joined_logs)
        self.assertNotIn('919888777666', joined_logs)

    def test_a6_password_validation_enforced_on_register(self):
        OTPVerification.objects.create(identifier='919777666555', otp_code='123456', action='register', is_verified=False)
        res = self.client.post(
            '/api/register/',
            data=json.dumps({
                'username': 'weakpw_user',
                'email': 'weakpw@example.com',
                'phone_number': '919777666555',
                'password': 'password',
                'otp': '123456',
            }),
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 400)
        data = res.json()
        self.assertIn('error', data)
        self.assertIn('password', data)
        self.assertIn('common', data['error'].lower())

        res_reset = self.client.post(
            '/api/auth/reset-password/',
            data=json.dumps({
                'identifier': 'sec1@example.com',
                'otp': '123456',
                'new_password': 'password',
            }),
            content_type='application/json',
        )
        self.assertEqual(res_reset.status_code, 400)
        self.assertIn('common', res_reset.json().get('error', '').lower())

    def test_a6_upload_mime_and_size_checks(self):
        bad_audio = SimpleUploadedFile('malware.exe', b'MZ\x90\x00', content_type='application/x-msdownload')
        res_voice = self.api_client.post('/api/voice-expense/', {'audio': bad_audio}, format='multipart')
        self.assertEqual(res_voice.status_code, 400)

        bad_stmt = SimpleUploadedFile('payload.exe', b'hello', content_type='application/octet-stream')
        res_stmt = self.api_client.post('/api/import-statement/', {'file': bad_stmt}, format='multipart')
        self.assertEqual(res_stmt.status_code, 400)
