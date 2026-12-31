"""Lightweight thread-safe circuit breaker for external API dependencies."""

import threading
import time


class CircuitBreakerOpenError(RuntimeError):
    """Raised when a circuit breaker is open and fast-failing requests."""


class CircuitBreaker:
    """Thread-safe three-state circuit breaker (CLOSED -> OPEN -> HALF_OPEN)."""

    CLOSED = "closed"
    OPEN = "open"
    HALF_OPEN = "half_open"

    def __init__(self, name, failure_threshold=5, recovery_timeout=30.0):
        self.name = name
        self.failure_threshold = max(1, int(failure_threshold))
        self.recovery_timeout = float(recovery_timeout)
        self._lock = threading.Lock()
        self._state = self.CLOSED
        self._failures = 0
        self._opened_at = 0.0

    @property
    def state(self):
        with self._lock:
            if self._state == self.OPEN and (time.monotonic() - self._opened_at) >= self.recovery_timeout:
                self._state = self.HALF_OPEN
            return self._state

    def allow_request(self):
        with self._lock:
            if self._state == self.OPEN:
                if (time.monotonic() - self._opened_at) >= self.recovery_timeout:
                    self._state = self.HALF_OPEN
                    return True
                return False
            return True

    def record_success(self):
        with self._lock:
            self._failures = 0
            self._state = self.CLOSED

    def record_failure(self):
        with self._lock:
            self._failures += 1
            if self._failures >= self.failure_threshold or self._state == self.HALF_OPEN:
                self._state = self.OPEN
                self._opened_at = time.monotonic()

    def reset(self):
        with self._lock:
            self._failures = 0
            self._state = self.CLOSED
            self._opened_at = 0.0


groq_breaker = CircuitBreaker("groq", failure_threshold=5, recovery_timeout=30.0)
whatsapp_breaker = CircuitBreaker("whatsapp_bot", failure_threshold=5, recovery_timeout=20.0)
