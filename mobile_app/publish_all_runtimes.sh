#!/bin/bash
set -euo pipefail

# Safe OTA publish script:
# - Never publishes one bundle to multiple runtimeVersions.
# - Verifies app.json uses {"policy": "fingerprint"}.
# - Blocks `eas update` if the native fingerprint changed since the last native build.
#
# Usage:
#   ./publish_all_runtimes.sh "fix: ..."        # Verify fingerprint & publish OTA to production
#   ./publish_all_runtimes.sh --record-build    # Record current native fingerprint after `eas build`

FINGERPRINT_FILE=".eas-fingerprint"
MESSAGE="${1:-ota update}"

node -e "
  const fs = require('fs');
  const app = JSON.parse(fs.readFileSync('app.json', 'utf8'));
  const rv = app?.expo?.runtimeVersion;
  if (!rv || typeof rv !== 'object' || rv.policy !== 'fingerprint') {
    console.error('ERROR: app.json expo.runtimeVersion must be {\"policy\": \"fingerprint\"}');
    process.exit(1);
  }
"

CURRENT_FP=$(npx --yes expo-updates fingerprint:generate --platform android 2>/dev/null | node -e "
  let data = '';
  process.stdin.on('data', c => data += c);
  process.stdin.on('end', () => {
    try {
      const parsed = JSON.parse(data);
      if (parsed.hash) { console.log(parsed.hash); process.exit(0); }
    } catch {}
    const m = data.match(/[a-f0-9]{32,64}/i);
    if (m) { console.log(m[0]); process.exit(0); }
    process.exit(1);
  });
" || true)

if [ -z "$CURRENT_FP" ]; then
  echo "ERROR: Could not compute Android native fingerprint via expo-updates."
  exit 1
fi

if [ "$MESSAGE" = "--record-build" ]; then
  echo "$CURRENT_FP" > "$FINGERPRINT_FILE"
  echo ">>> Recorded native fingerprint $CURRENT_FP in $FINGERPRINT_FILE"
  exit 0
fi

if [ -f "$FINGERPRINT_FILE" ]; then
  STORED_FP=$(tr -d '[:space:]' < "$FINGERPRINT_FILE")
  if [ "$CURRENT_FP" != "$STORED_FP" ]; then
    echo "BLOCKED: Native fingerprint changed ($STORED_FP -> $CURRENT_FP)."
    echo "Native dependencies, plugins, or app.json native config changed."
    echo "You MUST ship a new native build (eas build --profile production) instead of an OTA update."
    echo "After building, run: ./publish_all_runtimes.sh --record-build"
    exit 1
  fi
else
  echo "WARNING: $FINGERPRINT_FILE not found. Creating baseline ($CURRENT_FP) — ensure a matching native build exists."
  echo "$CURRENT_FP" > "$FINGERPRINT_FILE"
fi

echo ">>> Native fingerprint verified ($CURRENT_FP). Publishing OTA to production..."
npx --yes eas-cli update --branch production --environment production --message "$MESSAGE" --non-interactive
echo ">>> OTA update published safely!"
