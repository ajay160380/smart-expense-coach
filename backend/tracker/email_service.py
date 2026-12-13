"""
╔══════════════════════════════════════════════════════════════════════════════╗
║        EXPENSE TRACKER — TRANSACTIONAL EMAIL SERVICE (HTTP & SMTP)          ║
║        Works over HTTPS (Port 443) on Render free tier via Brevo/Resend API  ║
║        with seamless fallback to Django SMTP for local dev                   ║
╚══════════════════════════════════════════════════════════════════════════════╝
"""

import os
import requests
from django.conf import settings
from django.core.mail import send_mail

def send_transactional_email(to_email, subject, body, html_body=None, reply_to=None):
    """
    Sends transactional email over HTTPS (Port 443) via Brevo or Resend API to bypass
    Render's firewall on SMTP ports (25, 465, 587).
    Falls back to standard Django SMTP if HTTP APIs fail or are unconfigured.
    
    Returns:
        (success: bool, info: dict)
    """
    brevo_key = (getattr(settings, 'BREVO_API_KEY', '') or os.getenv('BREVO_API_KEY', '')).strip()
    resend_key = (getattr(settings, 'RESEND_API_KEY', '') or os.getenv('RESEND_API_KEY', '')).strip()
    recipients = [to_email] if isinstance(to_email, str) else list(to_email)
    last_error = None

    # 1. Try Brevo HTTP API (Port 443 HTTPS - Sends to ANY recipient without domain verification!)
    if brevo_key:
        from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'Expense Tracker <expensetracker.care@gmail.com>')
        brevo_sender = getattr(settings, 'BREVO_SENDER_EMAIL', '') or os.getenv('BREVO_SENDER_EMAIL', '')
        sender_email = brevo_sender or 'expensetracker.care@gmail.com'
        sender_name = 'Expense Tracker'
        if not brevo_sender and '<' in str(from_email) and '>' in str(from_email):
            sender_name = str(from_email).split('<')[0].strip() or 'Expense Tracker'

        try:
            payload = {
                'sender': {'name': sender_name, 'email': sender_email},
                'to': [{'email': r} for r in recipients],
                'subject': subject,
                'textContent': body,
            }
            if html_body:
                payload['htmlContent'] = html_body
            if reply_to:
                payload['replyTo'] = {'email': reply_to}

            resp = requests.post(
                'https://api.brevo.com/v3/smtp/email',
                headers={
                    'api-key': brevo_key,
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                json=payload,
                timeout=5,
            )
            if resp.status_code in (200, 201):
                from tracker.services.privacy import mask_email
                data = resp.json()
                masked = [mask_email(r) for r in recipients]
                print(f"✅ Email delivered via Brevo HTTP API (id: {data.get('messageId')}) to {masked}", flush=True)
                return True, {'provider': 'brevo', 'id': data.get('messageId')}
            else:
                error_detail = resp.text
                print(f"⚠️ Brevo HTTP API error ({resp.status_code}): {error_detail}", flush=True)
                last_error = f"Brevo ({resp.status_code}): {error_detail}"
        except Exception as e:
            print(f"⚠️ Brevo API exception: {e}", flush=True)
            last_error = f"Brevo exception: {e}"

    # 2. Try Resend HTTP API (Port 443 HTTPS - 100% allowed on Render Free Tier)
    if resend_key:
        from_email = getattr(settings, 'RESEND_FROM_EMAIL', 'Expense Tracker <onboarding@resend.dev>')
        try:
            payload = {
                'from': from_email,
                'to': recipients,
                'subject': subject,
                'text': body,
            }
            if html_body:
                payload['html'] = html_body
            if reply_to:
                payload['reply_to'] = reply_to
                
            resp = requests.post(
                'https://api.resend.com/emails',
                headers={
                    'Authorization': f'Bearer {resend_key}',
                    'Content-Type': 'application/json',
                },
                json=payload,
                timeout=5,
            )
            if resp.status_code in (200, 201):
                from tracker.services.privacy import mask_email
                data = resp.json()
                masked = [mask_email(r) for r in recipients]
                print(f"✅ Email delivered via Resend HTTP API (id: {data.get('id')}) to {masked}", flush=True)
                return True, {'provider': 'resend', 'id': data.get('id')}
            else:
                error_detail = resp.text
                try:
                    error_detail = resp.json().get('message', error_detail)
                except Exception:
                    pass
                print(f"⚠️ Resend HTTP API error ({resp.status_code}): {error_detail}", flush=True)
                last_error = f"Resend ({resp.status_code}): {error_detail}"
        except Exception as e:
            print(f"⚠️ Resend API request exception: {e}", flush=True)
            last_error = f"Resend exception: {e}"
    else:
        if not last_error:
            last_error = "RESEND_API_KEY not configured"

    # 3. Fallback to Django SMTP (works locally, but will hit port 587 firewall on Render free tier)
    try:
        from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'Expense Tracker <expensetracker.care@gmail.com>')
        smtp_recipients = list(recipients)

        send_mail(
            subject,
            body,
            from_email,
            smtp_recipients,
            html_message=html_body,
            fail_silently=False
        )
        from tracker.services.privacy import mask_email
        masked = [mask_email(r) for r in smtp_recipients]
        print(f"✅ Email delivered via SMTP to {masked}", flush=True)
        return True, {'provider': 'smtp'}
    except Exception as e:
        print(f"⚠️ SMTP send failed: {e}", flush=True)
        return False, {'error': str(e), 'resend_error': last_error}

