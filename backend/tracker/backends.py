from django.contrib.auth.backends import ModelBackend
from tracker.services.identity import authenticate_identifier


class PhoneAuthBackend(ModelBackend):
    """
    Unified Authentication Backend:
    Allows users to log in using their Username, Email address, or Phone number.
    """
    def authenticate(self, request, username=None, password=None, **kwargs):
        if username is None:
            username = kwargs.get('phone_number') or kwargs.get('email')

        if not username:
            return None

        user, _ = authenticate_identifier(username, password, request=request)
        if user and self.user_can_authenticate(user):
            return user
        return None
