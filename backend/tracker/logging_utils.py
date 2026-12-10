import json
import logging
from datetime import datetime, timezone as dt_timezone


class JsonLogFormatter(logging.Formatter):
    """Structured single-line JSON log formatter for production observability."""

    def format(self, record):
        payload = {
            "ts": datetime.fromtimestamp(record.created, tz=dt_timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)
