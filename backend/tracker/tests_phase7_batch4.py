import json
from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from tracker.authentication import validate_and_touch_token
from tracker.models import Expense, OTPVerification, UserDeviceToken, UserProfile


class Batch4AccountManagementTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='b4_user', email='b4@example.com', password='StrongPassword99!'
        )
        self.profile = UserProfile.objects.create(
            user=self.user,
            phone_number='919111222333',
            phone_verified=True,
            email_verified=True,
        )
        self.legacy_token = Token.objects.create(user=self.user)
        self.client_api = APIClient()
        self.client_api.credentials(HTTP_AUTHORIZATION=f'Token {self.legacy_token.key}')

    def test_a2_existing_legacy_token_still_valid_alongside_device_tokens(self):
        u, tok = validate_and_touch_token(self.legacy_token.key)
        self.assertEqual(u, self.user)
        self.assertEqual(tok, self.legacy_token)

        # Login with device_name creates UserDeviceToken without breaking legacy token
        res_login = self.client.post(
            '/api/login/',
            data=json.dumps({
                'username': 'b4_user',
                'password': 'StrongPassword99!',
                'device_name': 'Pixel 8',
                'platform': 'android',
            }),
            content_type='application/json',
        )
        self.assertEqual(res_login.status_code, 200)
        dev_key = res_login.json()['token']
        self.assertNotEqual(dev_key, self.legacy_token.key)

        # Legacy token still works
        self.assertEqual(self.client_api.get('/api/profile/').status_code, 200)

        # List sessions shows both legacy and device token
        res_sess = self.client_api.get('/api/auth/sessions/')
        self.assertEqual(res_sess.status_code, 200)
        sessions = res_sess.json()['sessions']
        self.assertEqual(len(sessions), 2)

        # Revoke specific device session
        dev_obj = UserDeviceToken.objects.get(key=dev_key)
        res_rev = self.client_api.post(f'/api/auth/sessions/{dev_obj.id}/revoke/')
        self.assertEqual(res_rev.status_code, 200)
        self.assertFalse(UserDeviceToken.objects.filter(key=dev_key).exists())

        # Logout all revokes everything
        res_all = self.client_api.post('/api/auth/logout-all/')
        self.assertEqual(res_all.status_code, 200)
        self.assertFalse(Token.objects.filter(user=self.user).exists())

    def test_a2_change_password_and_change_phone(self):
        res_bad = self.client_api.post(
            '/api/auth/change-password/',
            data=json.dumps({'old_password': 'WrongPassword!', 'new_password': 'AnotherStrong99!'}),
            content_type='application/json',
        )
        self.assertEqual(res_bad.status_code, 400)

        res_ok = self.client_api.post(
            '/api/auth/change-password/',
            data=json.dumps({'old_password': 'StrongPassword99!', 'new_password': 'AnotherStrong99!'}),
            content_type='application/json',
        )
        self.assertEqual(res_ok.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('AnotherStrong99!'))

        OTPVerification.objects.create(
            identifier='919998887776', otp_code='123456', action='change_phone', is_verified=False
        )
        res_phone = self.client_api.post(
            '/api/auth/change-phone/',
            data=json.dumps({'phone_number': '9998887776', 'otp': '123456'}),
            content_type='application/json',
        )
        self.assertEqual(res_phone.status_code, 200)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.phone_number, '919998887776')
        self.assertTrue(self.profile.phone_verified)

    def test_a1_unverified_new_user_gated_on_sensitive_actions(self):
        unverified_user = User.objects.create_user(
            username='unver_u', email='', password='StrongPassword99!'
        )
        UserProfile.objects.create(
            user=unverified_user,
            phone_number='g_unverified123',
            phone_verified=False,
            email_verified=False,
        )
        tok = Token.objects.create(user=unverified_user)
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f'Token {tok.key}')

        res_exp = c.get('/api/export/json/')
        self.assertEqual(res_exp.status_code, 403)
        self.assertEqual(res_exp.json().get('code'), 'VERIFICATION_REQUIRED')

        res_pw = c.post(
            '/api/auth/change-password/',
            data=json.dumps({'old_password': 'StrongPassword99!', 'new_password': 'NewStrongPass99!'}),
            content_type='application/json',
        )
        self.assertEqual(res_pw.status_code, 403)
        self.assertEqual(res_pw.json().get('code'), 'VERIFICATION_REQUIRED')

    def test_b4_soft_delete_excludes_from_totals_exports_analytics_and_restores(self):
        Expense.objects.create(user=self.user, amount=300, category='food', description='Lunch')
        e2 = Expense.objects.create(user=self.user, amount=700, category='shopping', description='Shoes')

        # Soft-delete e2
        res_del = self.client_api.post(f'/api/delete-expense/{e2.id}/')
        self.assertEqual(res_del.status_code, 200)
        self.assertTrue(res_del.json().get('can_undo'))

        # Default manager & dashboard & analytics & export exclude e2 (only 300 remains)
        self.assertEqual(Expense.objects.filter(user=self.user).count(), 1)
        self.assertEqual(Expense.all_objects.filter(user=self.user).count(), 2)

        res_dash = self.client_api.get('/api/dashboard-all/')
        self.assertEqual(res_dash.status_code, 200)
        self.assertEqual(float(res_dash.json()['stats']['total_spent']), 300.0)

        res_ana = self.client_api.get('/api/analytics/')
        self.assertEqual(res_ana.status_code, 200)
        self.assertEqual(float(res_ana.json()['stats']['total_spent']), 300.0)

        res_json = self.client_api.get('/api/export/json/')
        self.assertEqual(res_json.status_code, 200)
        self.assertEqual(len(res_json.json()['expenses']), 1)

        # Restore e2 -> totals return to 1000
        res_res = self.client_api.post(f'/api/expenses/{e2.id}/restore/')
        self.assertEqual(res_res.status_code, 200)
        self.assertEqual(Expense.objects.filter(user=self.user).count(), 2)
        res_dash2 = self.client_api.get('/api/dashboard-all/')
        self.assertEqual(float(res_dash2.json()['stats']['total_spent']), 1000.0)

    def test_complete_google_profile_verifies_otp_and_saves_canonical_phone(self):
        google_user = User.objects.create_user(
            username='google_u1', email='google_u1@gmail.com', password='StrongPassword99!'
        )
        google_profile = UserProfile.objects.create(
            user=google_user,
            phone_number='g_placeholder_123',
            phone_verified=False,
            email_verified=True,
        )
        tok = Token.objects.create(user=google_user)
        OTPVerification.objects.create(
            identifier='917905398965', otp_code='634961', action='link_phone', is_verified=False
        )

        res = self.client.post(
            '/api/auth/complete-google-profile/',
            data=json.dumps({
                'token': tok.key,
                'phone_number': '7905398965',
                'otp': '634961',
                'consent_accepted': True,
            }),
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 200)
        google_profile.refresh_from_db()
        self.assertEqual(google_profile.phone_number, '917905398965')
        self.assertTrue(google_profile.phone_verified)
