import json
import os
import tempfile
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import RequestFactory, TestCase, override_settings
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from tracker.models import AppAnalyticsEvent, Expense, OTPVerification, UserProfile
from tracker.services.privacy import (
    mask_email,
    mask_phone,
    redact_pii_for_ai,
    scrub_analytics_properties,
)


class Batch3PrivacyTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='priv_user', email='priv@example.com', password='StrongPassword99!'
        )
        self.profile = UserProfile.objects.create(user=self.user, phone_number='919123456789')
        self.token = Token.objects.create(user=self.user)
        self.api_client = APIClient()
        self.api_client.credentials(HTTP_AUTHORIZATION=f'Token {self.token.key}')

    def test_b3_existing_user_null_consent_allowed_and_can_accept(self):
        self.assertIsNone(self.profile.consent_at)
        res_get = self.api_client.get('/api/profile/')
        self.assertEqual(res_get.status_code, 200)
        self.assertIsNone(res_get.json().get('consent_at'))

        res_post = self.api_client.post(
            '/api/profile/',
            data=json.dumps({'consent_accepted': True, 'consent_version': '2026-12'}),
            content_type='application/json',
        )
        self.assertEqual(res_post.status_code, 200)
        self.profile.refresh_from_db()
        self.assertIsNotNone(self.profile.consent_at)
        self.assertEqual(self.profile.consent_version, '2026-12')

    def test_b3_register_records_consent_and_rejects_explicit_false(self):
        OTPVerification.objects.create(identifier='919876543210', otp_code='123456', action='register', is_verified=False)
        res_bad = self.client.post(
            '/api/register/',
            data=json.dumps({
                'username': 'new_priv_u',
                'email': 'newpriv@example.com',
                'phone_number': '919876543210',
                'password': 'StrongPassword99!',
                'otp': '123456',
                'consent_accepted': False,
            }),
            content_type='application/json',
        )
        self.assertEqual(res_bad.status_code, 400)

        res_ok = self.client.post(
            '/api/register/',
            data=json.dumps({
                'username': 'new_priv_u',
                'email': 'newpriv@example.com',
                'phone_number': '919876543210',
                'password': 'StrongPassword99!',
                'otp': '123456',
                'consent_accepted': True,
                'consent_version': '2026-12',
            }),
            content_type='application/json',
        )
        self.assertEqual(res_ok.status_code, 201)
        prof = UserProfile.objects.get(phone_number='919876543210')
        self.assertIsNotNone(prof.consent_at)
        self.assertEqual(prof.consent_version, '2026-12')

    def test_b1_web_delete_removes_profile_picture_and_user(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            with override_settings(MEDIA_ROOT=tmpdir):
                self.profile.profile_picture = SimpleUploadedFile('avatar.png', b'pngdata', content_type='image/png')
                self.profile.save()
                pic_path = self.profile.profile_picture.path
                self.assertTrue(os.path.exists(pic_path))

                Expense.objects.create(user=self.user, amount=100, category='food', description='Chai')
                res = self.api_client.post(
                    '/api/auth/delete-account/',
                    data=json.dumps({'password': 'StrongPassword99!'}),
                    content_type='application/json',
                )
                self.assertEqual(res.status_code, 200)
                self.assertFalse(User.objects.filter(id=self.user.id).exists())
                self.assertFalse(Expense.objects.filter(user_id=self.user.id).exists())
                self.assertFalse(os.path.exists(pic_path))

    def test_b5_privacy_masking_and_ai_redaction(self):
        self.assertEqual(mask_phone('919876543210'), '91******10')
        self.assertEqual(mask_email('ajay@example.com'), 'a***@example.com')

        redacted = redact_pii_for_ai(
            'Paid by priv_user (priv@example.com, 9876543210) for coffee',
            user=self.user,
        )
        self.assertNotIn('priv_user', redacted)
        self.assertNotIn('priv@example.com', redacted)
        self.assertNotIn('9876543210', redacted)

    def test_d3_analytics_drops_ip_and_scrubs_pii(self):
        res = self.api_client.post(
            '/api/analytics/track/',
            data=json.dumps({
                'event_name': 'login_failed',
                'properties': {
                    'method': 'password',
                    'email': 'secret@example.com',
                    'phone': '9876543210',
                    'note': 'Contact 9876543210 or secret@example.com',
                },
            }),
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 200)
        ev = AppAnalyticsEvent.objects.latest('id')
        self.assertIsNone(ev.ip_address)
        self.assertNotIn('email', ev.properties)
        self.assertNotIn('phone', ev.properties)
        self.assertNotIn('9876543210', ev.properties.get('note', ''))
        self.assertNotIn('secret@example.com', ev.properties.get('note', ''))

    def test_b2_export_json_endpoint(self):
        Expense.objects.create(user=self.user, amount=250, category='food', description='Dosa')
        res = self.api_client.get('/api/export/json/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res['Content-Type'], 'application/json')
        payload = json.loads(res.content.decode('utf-8'))
        self.assertEqual(payload['currency'], 'INR')
        self.assertEqual(len(payload['expenses']), 1)
        self.assertEqual(payload['expenses'][0]['description'], 'Dosa')
