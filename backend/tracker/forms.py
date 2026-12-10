from django import forms
from django.contrib.auth.forms import UserCreationForm
from django.contrib.auth.models import User
from django.db import transaction
from django.utils import timezone
from .models import Expense, Subscription, UserProfile
from tracker.services.identity import normalize_phone, normalize_email, normalize_username


class ExpenseForm(forms.ModelForm):
    class Meta:
        model = Expense
        fields = ['amount', 'category', 'date', 'description']


class SubscriptionForm(forms.ModelForm):
    class Meta:
        model = Subscription
        fields = ['name', 'amount', 'category', 'next_billing_date']


class CustomRegistrationForm(UserCreationForm):
    email = forms.EmailField(
        required=True,
        help_text="Valid email address"
    )
    phone_number = forms.CharField(
        max_length=20,
        required=True,
        help_text="Apna 10-digit WhatsApp number daalein"
    )

    class Meta(UserCreationForm.Meta):
        model = User
        fields = UserCreationForm.Meta.fields + ('email', 'phone_number')

    def clean_username(self):
        clean_user = normalize_username(self.cleaned_data.get('username'))
        if User.objects.filter(username__iexact=clean_user).exists():
            raise forms.ValidationError("This username is already taken.")
        return clean_user

    def clean_email(self):
        clean_email = normalize_email(self.cleaned_data.get('email'))
        if clean_email and User.objects.filter(email__iexact=clean_email).exists():
            raise forms.ValidationError("An account with this email already exists.")
        return clean_email

    def clean_phone_number(self):
        clean_phone = normalize_phone(self.cleaned_data.get('phone_number'))
        if not clean_phone or clean_phone.startswith('g_') or len(clean_phone) < 10 or len(clean_phone) > 15:
            raise forms.ValidationError("Please enter a valid phone number.")

        if UserProfile.objects.filter(phone_number=clean_phone).exists():
            raise forms.ValidationError(
                "This phone number is already registered. Please use a different number or login to your existing account."
            )
        return clean_phone

    def save(self, commit=True):
        user = super().save(commit=False)
        user.username = normalize_username(self.cleaned_data['username'])
        user.email = normalize_email(self.cleaned_data['email'])
        if commit:
            with transaction.atomic():
                user.save()
                UserProfile.objects.create(
                    user=user,
                    phone_number=self.cleaned_data['phone_number'],
                    consent_at=timezone.now(),
                    consent_version='2026-12',
                )
        return user