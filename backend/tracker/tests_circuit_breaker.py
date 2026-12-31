"""Unit tests for the CircuitBreaker utility."""

import time
from django.test import SimpleTestCase
from tracker.utils.circuit_breaker import CircuitBreaker


class CircuitBreakerTests(SimpleTestCase):
    def test_opens_after_threshold_and_recovers(self):
        cb = CircuitBreaker("test-svc", failure_threshold=3, recovery_timeout=0.05)
        self.assertEqual(cb.state, CircuitBreaker.CLOSED)
        self.assertTrue(cb.allow_request())

        cb.record_failure()
        cb.record_failure()
        self.assertEqual(cb.state, CircuitBreaker.CLOSED)

        cb.record_failure()
        self.assertEqual(cb.state, CircuitBreaker.OPEN)
        self.assertFalse(cb.allow_request())

        time.sleep(0.06)
        self.assertTrue(cb.allow_request())
        self.assertEqual(cb.state, CircuitBreaker.HALF_OPEN)

        cb.record_success()
        self.assertEqual(cb.state, CircuitBreaker.CLOSED)
        self.assertTrue(cb.allow_request())

    def test_half_open_failure_reopens(self):
        cb = CircuitBreaker("test-svc-2", failure_threshold=2, recovery_timeout=0.03)
        cb.record_failure()
        cb.record_failure()
        self.assertEqual(cb.state, CircuitBreaker.OPEN)

        time.sleep(0.04)
        self.assertTrue(cb.allow_request())
        cb.record_failure()
        self.assertEqual(cb.state, CircuitBreaker.OPEN)
        self.assertFalse(cb.allow_request())
