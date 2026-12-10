from rest_framework import serializers
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from .models import UserProfile
from tracker.services.identity import normalize_phone, normalize_email, normalize_username


class RegisterSerializer(serializers.ModelSerializer):
    phone_number = serializers.CharField(max_length=20, write_only=True)
    email = serializers.EmailField(required=False, allow_blank=True, default='')
    password = serializers.CharField(write_only=True, min_length=6)
    consent_accepted = serializers.BooleanField(required=False, default=True, write_only=True)
    consent_version = serializers.CharField(required=False, allow_blank=True, default='2026-12', write_only=True)

    class Meta:
        model = User
        fields = ['username', 'email', 'password', 'phone_number', 'consent_accepted', 'consent_version']

    def validate_consent_accepted(self, value):
        if value is False:
            raise serializers.ValidationError("You must accept the Terms of Service and Privacy Policy.")
        return value

    def validate_username(self, value):
        clean_user = normalize_username(value)
        if not clean_user or len(clean_user) < 3:
            raise serializers.ValidationError("Username must be at least 3 characters.")
        if not clean_user.replace('_', '').isalnum():
            raise serializers.ValidationError("Username can only contain letters, numbers, and underscores.")
        if User.objects.filter(username__iexact=clean_user).exists():
            raise serializers.ValidationError("This username is already taken.")
        return clean_user

    def validate_email(self, value):
        clean_email = normalize_email(value)
        if clean_email and User.objects.filter(email__iexact=clean_email).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return clean_email

    def validate_password(self, value):
        try:
            validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages[0] if exc.messages else "Weak password.")
        return value

    def validate_phone_number(self, value):
        clean = normalize_phone(value)
        if not clean or clean.startswith('g_') or len(clean) < 10 or len(clean) > 15:
            raise serializers.ValidationError("Please provide a valid 10-15 digit phone number.")
        if UserProfile.objects.filter(phone_number=clean).exists():
            raise serializers.ValidationError("An account with this phone number already exists.")
        return clean

    def create(self, validated_data):
        email = normalize_email(validated_data.get('email', ''))
        consent_accepted = validated_data.get('consent_accepted', True)
        consent_version = str(validated_data.get('consent_version') or '2026-12')[:20]
        with transaction.atomic():
            user = User.objects.create_user(
                username=normalize_username(validated_data['username']),
                email=email,
                password=validated_data['password']
            )

            UserProfile.objects.create(
                user=user,
                phone_number=validated_data['phone_number'],
                email_verified=bool(email),
                phone_verified=True,
                consent_at=timezone.now() if consent_accepted else None,
                consent_version=consent_version if consent_accepted else None,
            )
        return user