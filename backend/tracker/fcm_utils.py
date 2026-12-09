import os
import json
import threading
from django.conf import settings

_firebase_init_lock = threading.Lock()


# Initialize Firebase app only once (thread-safe under gthread)
def initialize_firebase():
    import firebase_admin
    from firebase_admin import credentials
    if firebase_admin._apps:
        return
    with _firebase_init_lock:
        if not firebase_admin._apps:
            try:
                env_cred = (os.environ.get('FIREBASE_SERVICE_ACCOUNT_KEY') or '').strip()
                env_path = (os.environ.get('FIREBASE_CREDENTIALS_PATH') or '').strip()
                if env_cred:
                    if env_cred.startswith('{'):
                        cred_dict = json.loads(env_cred)
                        cred = credentials.Certificate(cred_dict)
                    else:
                        cred = credentials.Certificate(env_cred)
                    print("Firebase Admin initialized from Environment Variable.")
                elif env_path and os.path.exists(env_path):
                    cred = credentials.Certificate(env_path)
                    print("Firebase Admin initialized from FIREBASE_CREDENTIALS_PATH.")
                else:
                    cred_path = os.path.join(settings.BASE_DIR, 'firebase-service-account.json')
                    cred = credentials.Certificate(cred_path)
                    print("Firebase Admin initialized from local file.")

                firebase_admin.initialize_app(cred)
            except Exception as e:
                print("Warning: Could not initialize Firebase Admin.", e)

def get_android_config(title, body, channel_id='expense_tracker_alerts_v3'):
    from firebase_admin import messaging
    return messaging.AndroidConfig(
        priority='high',
        notification=messaging.AndroidNotification(
            title=title,
            body=body,
            sound='default',
            channel_id=channel_id,
            priority='max',
            default_sound=True,
            default_vibrate_timings=True,
            visibility='public',
        ),
    )

def get_apns_config(title, body):
    from firebase_admin import messaging
    return messaging.APNSConfig(
        headers={'apns-priority': '10'},
        payload=messaging.APNSPayload(
            aps=messaging.Aps(
                alert=messaging.ApsAlert(title=title, body=body),
                sound='default',
                badge=1,
            )
        ),
    )

def send_push_notification(fcm_token, title, body, data=None):
    """
    Send a push notification to a specific device token with high priority, sound, and popup channel.
    """
    from firebase_admin import messaging
    initialize_firebase()
    
    if not fcm_token:
        print("No FCM token provided")
        return False

    try:
        import hashlib
        from django.core.cache import cache
        dedup_raw = f"{fcm_token}|{title}|{body}"
        dedup_key = f"fcm_dedup_{hashlib.sha256(dedup_raw.encode('utf-8')).hexdigest()[:32]}"
        if cache.get(dedup_key):
            print('Skipping duplicate FCM push within 5m window:', title)
            return True
        cache.set(dedup_key, 1, timeout=300)
    except Exception:
        pass
        
    try:
        # Create the message
        message = messaging.Message(
            notification=messaging.Notification(
                title=title,
                body=body,
            ),
            data=data if data else {},
            token=fcm_token,
            android=get_android_config(title, body),
            apns=get_apns_config(title, body)
        )

        # Send the message
        response = messaging.send(message)
        print('Successfully sent message:', response)
        return True
        
    except Exception as e:
        print('Error sending message:', e)
        return False
