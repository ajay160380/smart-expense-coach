import os
from unittest.mock import patch

from django.test import TestCase


class RemoteConfigAppVersionTests(TestCase):
    def test_app_version_includes_remote_config_defaults(self):
        res = self.client.get('/api/app-version/')
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data['status'], 'success')
        self.assertIn('min_supported_version', data)
        self.assertIn('min_supported_version_code', data)
        self.assertIn('maintenance_mode', data)
        self.assertIn('maintenance_message', data)
        self.assertFalse(data['maintenance_mode'])

    def test_app_version_respects_maintenance_and_min_version_env(self):
        with patch.dict(
            os.environ,
            {
                'APP_MIN_SUPPORTED_VERSION': '1.4.0',
                'APP_MIN_SUPPORTED_VERSION_CODE': '11',
                'APP_MAINTENANCE_MODE': 'true',
                'APP_MAINTENANCE_MESSAGE': 'Upgrading DB',
            },
        ):
            res = self.client.get('/api/app-version/')
            self.assertEqual(res.status_code, 200)
            data = res.json()
            self.assertEqual(data['min_supported_version'], '1.4.0')
            self.assertEqual(data['min_supported_version_code'], 11)
            self.assertTrue(data['maintenance_mode'])
            self.assertEqual(data['maintenance_message'], 'Upgrading DB')

    def test_health_endpoints_never_throttled(self):
        for _ in range(35):
            r_live = self.client.get('/health/live/')
            self.assertEqual(r_live.status_code, 200)
            r_health = self.client.get('/health/')
            self.assertEqual(r_health.status_code, 200)
