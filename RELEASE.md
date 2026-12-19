# Release & Operations Guide (`smart-expense-coach`)

## 1. OTA Update vs. New Native Build

`mobile_app/app.json` uses explicit SDK-scoped `"runtimeVersion": "58.1.0"` (matching `expo_runtime_version` in `mobile_app/android/app/src/main/res/values/strings.xml`), enforced by `scripts/check-ota-sdk-guard.js` and CI so an SDK 58 OTA can never reach SDK 57 (`1.3.x`) users.

### Ship an OTA Update (`eas update`) ONLY when:
- You changed JS/TS/JSX code, styles, or JS-only assets inside `mobile_app/src/` or `mobile_app/App.js`.
- No native dependencies, Expo config plugins, permissions, or native `app.json` fields changed.

Command:
```bash
cd mobile_app
./publish_all_runtimes.sh "fix: short description of JS fix"
```
This script verifies the Android native fingerprint against `.eas-fingerprint` and **blocks** `eas update` if the fingerprint changed.

### Mandatory Rule: Bump `runtimeVersion` & Ship a New Native Build (`eas build`) whenever ANY of these change:
- **Any change to native dependencies (`mobile_app/package.json`), Expo config plugins, `mobile_app/android/` files, or `app.json` native fields => MUST bump `runtimeVersion` (e.g., `"58.0.0"` -> `"58.0.1"`) in both `app.json` and `android/app/src/main/res/values/strings.xml`, and ship a new native build (never an OTA).**
- `eas.json` native build settings or Android permissions/icon/splash config

### Mandatory Pre-Release / Pre-OTA Emulator Cold-Start Gate
Before publishing **any** OTA or GitHub/Play release, the exact built APK (or dev/preview bundle for OTA) **must** be cold-started on an Android emulator and verified via `adb logcat` for zero `FATAL EXCEPTION`, `AndroidRuntime`, or `ReactNativeJS` startup errors:
```bash
adb uninstall com.ajay160380.paisamitra || true
adb install /tmp/ExpenseTracker.apk
adb logcat -c
adb shell am start -n com.ajay160380.paisamitra/.MainActivity
sleep 6
adb shell pidof com.ajay160380.paisamitra
adb logcat -d | grep -E "AndroidRuntime|FATAL EXCEPTION|ReactNativeJS.*(TypeError|Error)"
```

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

## 1A. Upgrading from SDK 57 (`1.3.x`) to SDK 58 Safely

> **Rule:** Never run `eas update` from an SDK 58 `main` checkout with `runtimeVersion: "1.3.2"` or `"1.3.1"`. `scripts/check-ota-sdk-guard.js` and CI block this automatically.

### Step 1: Build the SDK 58 Preview APK
```bash
cd mobile_app
npm ci
npm run lint && npm test
node scripts/check-ota-sdk-guard.js
npx eas-cli build --platform android --profile preview
```
Install the generated `.apk` on a test device and verify:
- Cold start (no black screen), Login/Register, Google Sign-In, Dashboard, Profile, and Offline Sync.

### Step 2: Build SDK 58 Production (Play Store `.aab`) & Record Fingerprint
```bash
cd mobile_app
npx eas-cli build --platform android --profile production
./publish_all_runtimes.sh --record-build
```
From this point forward, any JS-only fix for SDK 58 users ships via:
```bash
cd mobile_app
./publish_all_runtimes.sh "fix: ..."
```

### Step 3: Keep Existing SDK 57 (`1.3.2` / `1.3.1`) Users Supported Until They Update
If an urgent JS-only fix must reach legacy SDK 57 APKs before users upgrade to the SDK 58 build, **always** build the OTA in an isolated detached worktree using the SDK 57 `package.json` (`d0c9b5b0:mobile_app/package.json`), never from `main` SDK 58 `node_modules`:
```bash
git worktree add --detach /tmp/ota-sdk57 HEAD
git show d0c9b5b0:mobile_app/package.json > /tmp/ota-sdk57/mobile_app/package.json
cd /tmp/ota-sdk57/mobile_app
rm -f package-lock.json && npm install --legacy-peer-deps
# Set runtimeVersion to "1.3.2" (and/or "1.3.1") ONLY inside /tmp/ota-sdk57/mobile_app/app.json
npx eas-cli update --branch production --environment production --platform android --message "SDK57 hotfix"
cd - && git worktree remove --force /tmp/ota-sdk57
```
Once most users are on the SDK 58 build, set `min_supported_version_code` in backend remote config to retire `1.3.x` builds cleanly.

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

---

## 4. Pre-Release Verification (`Production Hardening CI`)

Before publishing any OTA or APK release from `main`:
1. Confirm GitHub Actions `Production Hardening CI` is green (`ruff` lint, Django test suite, 160-case WhatsApp NLU eval, and mobile smoke tests).
2. Run `cd mobile_app && node scripts/check-ota-sdk-guard.js --channel production --runtime 58.1.0` before any `eas update`.
3. Cold-start the exact built APK on an Android emulator and verify `adb logcat` has zero `FATAL` / `AndroidRuntime` crashes.
