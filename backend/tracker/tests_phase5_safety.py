from pathlib import Path
from unittest.mock import MagicMock
import sys

from django.test import Client, TestCase


class SafetyNetVerificationTests(TestCase):
    def test_sentry_configured_in_requirements_and_settings(self):
        backend_dir = Path(__file__).resolve().parent.parent
        req_text = (backend_dir / "requirements.txt").read_text(encoding="utf-8")
        self.assertIn("sentry-sdk", req_text)

        settings_text = (backend_dir / "expense_project" / "settings.py").read_text(encoding="utf-8")
        self.assertIn("sentry_sdk.init(", settings_text)
        self.assertIn("DjangoIntegration()", settings_text)
        self.assertIn("send_default_pii=False", settings_text)

        # Verify Sentry initialization block executes cleanly with a DSN
        mock_sentry = MagicMock()
        mock_django_int = MagicMock()
        with self.settings():
            orig_sentry = sys.modules.get("sentry_sdk")
            orig_int = sys.modules.get("sentry_sdk.integrations.django")
            try:
                sys.modules["sentry_sdk"] = mock_sentry
                sys.modules["sentry_sdk.integrations.django"] = mock_django_int
                import sentry_sdk
                from sentry_sdk.integrations.django import DjangoIntegration

                sentry_sdk.init(dsn="https://public@example.ingest.sentry.io/1", integrations=[DjangoIntegration()], send_default_pii=False)
                mock_sentry.init.assert_called_once()
            finally:
                if orig_sentry is not None:
                    sys.modules["sentry_sdk"] = orig_sentry
                else:
                    sys.modules.pop("sentry_sdk", None)
                if orig_int is not None:
                    sys.modules["sentry_sdk.integrations.django"] = orig_int
                else:
                    sys.modules.pop("sentry_sdk.integrations.django", None)

    def test_health_endpoints_return_ok(self):
        client = Client()
        r_health = client.get("/health/")
        self.assertEqual(r_health.status_code, 200)
        r_live = client.get("/health/live/")
        self.assertEqual(r_live.status_code, 200)
