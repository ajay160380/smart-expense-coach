# Release & Operations Guide (`smart-expense-coach`)

## 1. OTA Update vs. New Native Build

`mobile_app/app.json` uses `"runtimeVersion": { "policy": "fingerprint" }`.

### Ship an OTA Update (`eas update`) ONLY when:
- You changed JS/TS/JSX code, styles, or JS-only assets inside `mobile_app/src/` or `mobile_app/App.js`.
- No native dependencies, Expo config plugins, permissions, or native `app.json` fields changed.

Command:
```bash
cd mobile_app
./publish_all_runtimes.sh "fix: short description of JS fix"
```
This script verifies the Android native fingerprint against `.eas-fingerprint` and **blocks** `eas update` if the fingerprint changed.

### Ship a New Native Build (`eas build`) whenever ANY of these change:
- `mobile_app/package.json` native packages or Expo SDK version
- `mobile_app/app.json` plugins, permissions, icon/splash config, or Android/iOS native fields
- `eas.json` native build settings

Commands:
```bash
cd mobile_app
# Play Store release (AAB):
npx eas-cli build --platform android --profile production
# Internal QA / direct install (APK):
npx eas-cli build --platform android --profile preview
# After the production native build succeeds, record the new baseline fingerprint:
./publish_all_runtimes.sh --record-build
```

---

## 2. How OTA Rollback Works

1. **Automatic 2-Crash Boot Guard**:
   - `src/utils/updates.js` (`recordBootStartAndCheckRollback`) increments a boot counter on startup and clears it once the app reaches an interactive frame (`markBootHealthy`).
   - If the app crashes twice on startup before becoming healthy, `errorTracking.js` logs the failure with `runtimeVersion` and `updateId` tags and `expo-updates` falls back to the embedded / last-known-good bundle.
2. **Manual EAS Rollback**:
   ```bash
   cd mobile_app
   # List recent updates on production branch:
   npx eas-cli update:list --branch production
   # Republish a previous known-good update group:
   npx eas-cli update:republish --group <GOOD_UPDATE_GROUP_ID>
   ```
3. **Never call `Updates.reloadAsync()` in the background**:
   - `Updates.reloadAsync()` is restricted exclusively to `mobile_app/src/utils/updates.js` and only executes when `AppState.currentState === 'active'` on explicit user action.

---

## 3. Auth Identity Rules (`backend/tracker/services/identity.py`)

All web views, DRF API views, serializers, forms, and `PhoneAuthBackend` use `tracker/services/identity.py` as the single source of truth:

- **Phone (`normalize_phone`)**: Strips spaces, dashes, parentheses, and leading `+` or `0`. 10-digit Indian numbers are prefixed with `91` -> canonical `91XXXXXXXXXX`. Placeholders (`g_xxx` for Google accounts without a phone) are preserved untouched.
- **Email (`normalize_email`)**: Lowercased and stripped. Enforced case-insensitively unique at the DB level (`Lower('email')`).
- **Username (`normalize_username`)**: Stripped; enforced case-insensitively unique at the DB level (`Lower('username')`).
- **Lookup (`authenticate_identifier`)**: Single shared lookup for username, email, or phone across web login, `CustomAuthToken`, and `PhoneAuthBackend`. Handles `MultipleObjectsReturned` explicitly and logs exceptions.
- **Registration**: `User`, `UserProfile`, and `OTPVerification` consumption run inside `transaction.atomic()` and return stable JSON error codes (`PHONE_EXISTS`, `EMAIL_EXISTS`, `OTP_INVALID`, `OTP_EXPIRED`, `RATE_LIMITED` with `retry_after`).
- **Rate Limiting**: Uses `get_client_ip()` (`X-Forwarded-For` aware via `NUM_PROXIES`), backed by Redis (`REDIS_URL`) or Django DB cache—never `LocMemCache` or `@ratelimit(key='ip')`.
