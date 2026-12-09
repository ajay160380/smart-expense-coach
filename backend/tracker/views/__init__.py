"""
Modularized views package re-exporting all endpoints for backward compatibility.
Submodules: auth, expenses, dashboard, ai, notifications, bot_api, admin.
"""

import sys
import types

from . import _monolith
from ._monolith import *  # noqa: F401, F403
from ._monolith import (  # noqa: F401
    _hash_otp,
    _verify_otp_record,
    _get_client_ip,
    _groq_client,
    _is_apk_download_request,
)
from . import auth, expenses, dashboard, ai, notifications, bot_api, admin  # noqa: F401


class _ViewsProxyModule(types.ModuleType):
    def __setattr__(self, name, value):
        super().__setattr__(name, value)
        if hasattr(_monolith, name):
            setattr(_monolith, name, value)


sys.modules[__name__].__class__ = _ViewsProxyModule

