import os
import multiprocessing

# ══════════════════════════════════════════════════════════════════════════════
# GUNICORN PRODUCTION CONFIGURATION — HIGH CONCURRENCY & ZERO LATENCY
# ══════════════════════════════════════════════════════════════════════════════

bind = f"0.0.0.0:{os.environ.get('PORT', '8000')}"

# Single worker + 4 threads keeps RSS safely within Render 512MB free-tier limit
workers = int(os.environ.get('WEB_CONCURRENCY', '1'))
threads = int(os.environ.get('GUNICORN_THREADS', '4'))
worker_class = "gthread"

# Connection reuse & HTTP keep-alive
keepalive = 65
timeout = 120
graceful_timeout = 30

# Memory management & leak prevention
max_requests = 2000
max_requests_jitter = 200

# Use in-memory tmp dir for heartbeat to avoid disk I/O bottlenecks
if os.path.exists('/dev/shm'):
    worker_tmp_dir = '/dev/shm'

# Logging
accesslog = "-"
errorlog = "-"
loglevel = "info"

