import json
import logging
from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from tracker.logging_utils import JsonLogFormatter
from tracker.models import AppErrorLog, OTPVerification, UserProfile


class Batch5ObservabilityTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            username='admin_b5', email='adminb5@example.com', password='StrongPassword99!'
        )
        UserProfile.objects.create(user=self.admin, phone_number='917905398965', phone_verified=True)
        self.admin_token = Token.objects.create(user=self.admin)

        self.user = User.objects.create_user(
            username='norm_b5', email='normb5@example.com', password='StrongPassword99!'
        )
        UserProfile.objects.create(user=self.user, phone_number='919888111222', phone_verified=True)
        self.user_token = Token.objects.create(user=self.user)

        self.admin_client = APIClient()
        self.admin_client.credentials(HTTP_AUTHORIZATION=f'Token {self.admin_token.key}')

        self.user_client = APIClient()
        self.user_client.credentials(HTTP_AUTHORIZATION=f'Token {self.user_token.key}')

    def test_d2_ready_endpoint_and_request_id_header(self):
        res = self.client.get('/ready/', HTTP_X_REQUEST_ID='req-test-123')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.headers.get('X-Request-ID'), 'req-test-123')

        res_auto = self.client.get('/health/live/')
        self.assertEqual(res_auto.status_code, 200)
        self.assertTrue(bool(res_auto.headers.get('X-Request-ID')))

    def test_d2_json_log_formatter(self):
        formatter = JsonLogFormatter()
        record = logging.LogRecord('tracker.auth', logging.WARNING, __file__, 10, 'Test msg', (), None)
        parsed = json.loads(formatter.format(record))
        self.assertEqual(parsed['level'], 'WARNING')
        self.assertEqual(parsed['logger'], 'tracker.auth')
        self.assertEqual(parsed['message'], 'Test msg')

    def test_d4_admin_observability_and_user_controls(self):
        AppErrorLog.objects.create(user=self.user, error_message='Sample crash')
        OTPVerification.objects.create(identifier='norm_b5', otp_code='123456', action='login', attempts=3)

        # Non-admin denied
        self.assertEqual(self.user_client.get('/api/admin/users/').status_code, 403)
        self.assertEqual(self.user_client.post(f'/api/admin/users/{self.user.id}/toggle-active/').status_code, 403)

        res_list = self.admin_client.get('/api/admin/users/')
        self.assertEqual(res_list.status_code, 200)
        body = res_list.json()
        self.assertGreaterEqual(body['error_summary']['errors_24h'], 1)
        target_u = next(u for u in body['users'] if u['id'] == self.user.id)
        self.assertEqual(target_u['otp_failures'], 3)

        # Disable user & verify tokens revoked
        res_toggle = self.admin_client.post(f'/api/admin/users/{self.user.id}/toggle-active/')
        self.assertEqual(res_toggle.status_code, 200)
        self.assertFalse(res_toggle.json()['is_active'])
        self.assertFalse(Token.objects.filter(user=self.user).exists())

        # Re-enable, issue token, then revoke explicitly
        self.admin_client.post(f'/api/admin/users/{self.user.id}/toggle-active/')
        Token.objects.create(user=self.user)
        res_rev = self.admin_client.post(f'/api/admin/users/{self.user.id}/revoke-tokens/')
        self.assertEqual(res_rev.status_code, 200)
        self.assertEqual(res_rev.json()['revoked_count'], 1)
        self.assertFalse(Token.objects.filter(user=self.user).exists())
