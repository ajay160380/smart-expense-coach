from rest_framework.views import exception_handler
from rest_framework.exceptions import Throttled
from rest_framework.response import Response

def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)

    if response is not None:
        if isinstance(exc, Throttled):
            wait = getattr(exc, 'wait', None)
            retry_after = max(1, int(wait)) if wait else 60
            wait_str = f" Try again in {retry_after} seconds."
            response.data = {
                'error': f'Rate limit exceeded.{wait_str}',
                'code': 'RATE_LIMITED',
                'detail': str(exc),
                'status_code': 429,
                'retry_after': retry_after,
            }
            response['Retry-After'] = str(retry_after)
        elif isinstance(response.data, dict) and 'detail' in response.data and 'error' not in response.data:
            response.data['error'] = response.data['detail']

    return response
