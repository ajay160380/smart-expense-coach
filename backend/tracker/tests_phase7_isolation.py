from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from tracker.models import (
    Expense,
    Note,
    SavingsGoal,
    SplitGroup,
    SplitMember,
    Subscription,
    UserProfile,
)


class CrossUserIsolationTests(TestCase):
    def setUp(self):
        self.user_a = User.objects.create_user(
            username='user_a_iso', email='a@example.com', password='Password123!'
        )
        UserProfile.objects.create(user=self.user_a, phone_number='919111111111')
        self.token_a = Token.objects.create(user=self.user_a)

        self.user_b = User.objects.create_user(
            username='user_b_iso', email='b@example.com', password='Password123!'
        )
        UserProfile.objects.create(user=self.user_b, phone_number='919222222222')
        self.token_b = Token.objects.create(user=self.user_b)

        self.expense_a = Expense.objects.create(
            user=self.user_a, amount=500, category='food', description='User A lunch'
        )
        self.goal_a = SavingsGoal.objects.create(
            user=self.user_a, name='A Laptop', target_amount=50000, saved_amount=1000
        )
        self.sub_a = Subscription.objects.create(
            user=self.user_a, name='A Netflix', amount=499, category='entertainment', next_billing_date='2026-12-30'
        )
        self.note_a = Note.objects.create(
            user=self.user_a, text='Private content'
        )
        self.split_a = SplitGroup.objects.create(creator=self.user_a, name='A Goa Trip')
        self.member_a1 = SplitMember.objects.create(group=self.split_a, name='A')
        self.member_a2 = SplitMember.objects.create(group=self.split_a, name='Friend')

        self.client_b = APIClient()
        self.client_b.credentials(HTTP_AUTHORIZATION=f'Token {self.token_b.key}')

    def test_user_b_cannot_edit_or_delete_user_a_expense_api(self):
        res_edit = self.client_b.post(
            f'/api/edit-expense/{self.expense_a.id}/',
            {'amount': 9999, 'description': 'Hacked'},
            format='json',
        )
        self.assertIn(res_edit.status_code, (403, 404))
        self.expense_a.refresh_from_db()
        self.assertEqual(float(self.expense_a.amount), 500.0)

        res_del = self.client_b.post(f'/api/delete-expense/{self.expense_a.id}/')
        self.assertIn(res_del.status_code, (403, 404))
        self.expense_a.refresh_from_db()
        self.assertEqual(self.expense_a.description, 'User A lunch')
        self.assertEqual(float(self.expense_a.amount), 500.0)

    def test_user_b_cannot_read_or_modify_user_a_goals(self):
        res_list = self.client_b.get('/api/savings-goals/')
        self.assertEqual(res_list.status_code, 200)
        ids = [g['id'] for g in res_list.json().get('goals', [])]
        self.assertNotIn(self.goal_a.id, ids)

        res_upd = self.client_b.post(
            f'/api/savings-goals/{self.goal_a.id}/update/',
            {'add_amount': 1000},
            format='json',
        )
        self.assertIn(res_upd.status_code, (403, 404))
        self.goal_a.refresh_from_db()
        self.assertEqual(float(self.goal_a.saved_amount), 1000.0)

        res_del = self.client_b.post(f'/api/savings-goals/{self.goal_a.id}/delete/')
        self.assertIn(res_del.status_code, (403, 404))
        self.goal_a.refresh_from_db()
        self.assertEqual(self.goal_a.name, 'A Laptop')
        self.assertEqual(float(self.goal_a.saved_amount), 1000.0)

    def test_user_b_cannot_read_or_delete_user_a_subscriptions(self):
        res_list = self.client_b.get('/api/subscriptions/')
        self.assertEqual(res_list.status_code, 200)
        ids = [s['id'] for s in res_list.json().get('subscriptions', [])]
        self.assertNotIn(self.sub_a.id, ids)

        res_del = self.client_b.post(f'/api/subscriptions/{self.sub_a.id}/delete/')
        self.assertIn(res_del.status_code, (403, 404))
        self.sub_a.refresh_from_db()
        self.assertEqual(self.sub_a.name, 'A Netflix')
        self.assertEqual(float(self.sub_a.amount), 499.0)

    def test_user_b_cannot_read_or_delete_user_a_notes(self):
        res_list = self.client_b.get('/api/notes/')
        self.assertEqual(res_list.status_code, 200)
        ids = [n['id'] for n in res_list.json().get('notes', [])]
        self.assertNotIn(self.note_a.id, ids)

        res_del = self.client_b.delete(f'/api/notes/{self.note_a.id}/delete/')
        self.assertIn(res_del.status_code, (403, 404))
        self.note_a.refresh_from_db()
        self.assertEqual(self.note_a.text, 'Private content')

    def test_user_b_cannot_read_modify_or_delete_user_a_splits(self):
        res_list = self.client_b.get('/api/splits/')
        self.assertEqual(res_list.status_code, 200)
        ids = [g['id'] for g in res_list.json().get('groups', [])]
        self.assertNotIn(self.split_a.id, ids)

        res_sum = self.client_b.get(f'/api/splits/{self.split_a.id}/summary/')
        self.assertIn(res_sum.status_code, (403, 404))

        res_add = self.client_b.post(
            f'/api/splits/{self.split_a.id}/add-expense/',
            {'paid_by': self.member_a1.id, 'amount': 200, 'description': 'Sneak'},
            format='json',
        )
        self.assertIn(res_add.status_code, (403, 404))

        res_settle = self.client_b.post(f'/api/splits/{self.split_a.id}/settle/')
        self.assertIn(res_settle.status_code, (403, 404))

        res_del = self.client_b.post(f'/api/splits/{self.split_a.id}/delete/')
        self.assertIn(res_del.status_code, (403, 404))
        self.split_a.refresh_from_db()
        self.assertEqual(self.split_a.name, 'A Goa Trip')

    def test_user_b_cannot_see_user_a_data_in_export_analytics_dashboard_or_search(self):
        # Dashboard API
        res_dash = self.client_b.get('/api/dashboard-all/')
        self.assertEqual(res_dash.status_code, 200)
        self.assertNotIn('User A lunch', res_dash.content.decode('utf-8'))

        # Transactions search API
        res_hist = self.client_b.get('/api/transactions-history/?search=User+A+lunch')
        self.assertEqual(res_hist.status_code, 200)
        self.assertEqual(len(res_hist.json().get('transactions', [])), 0)

        # Analytics API
        res_ana = self.client_b.get('/api/analytics/')
        self.assertEqual(res_ana.status_code, 200)
        self.assertNotIn('User A lunch', res_ana.content.decode('utf-8'))
        self.assertEqual(float(res_ana.json().get('stats', {}).get('total_spent', 0) or 0), 0.0)

        # CSV export API
        res_csv = self.client_b.get('/api/export/csv/')
        self.assertEqual(res_csv.status_code, 200)
        self.assertNotIn('User A lunch', res_csv.content.decode('utf-8'))

        # JSON export web endpoint (session auth)
        self.client.force_login(self.user_b)
        res_json_exp = self.client.get('/export/?format=json')
        self.assertEqual(res_json_exp.status_code, 200)
        self.assertNotIn('User A lunch', res_json_exp.content.decode('utf-8'))
