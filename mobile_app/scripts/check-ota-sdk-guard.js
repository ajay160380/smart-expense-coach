#!/usr/bin/env node
/**
 * Guard against publishing an Expo SDK 58 JS bundle to SDK 57 runtimes (e.g. 1.3.x).
 * Enforces runtimeVersion: { policy: "fingerprint" } in app.json and blocks
 * mismatched TARGET_RUNTIME / --target-runtime values.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

const expoSpec = String(pkgJson?.dependencies?.expo || '');
const expoMajorMatch = expoSpec.match(/(\d+)/);
const expoMajor = expoMajorMatch ? parseInt(expoMajorMatch[1], 10) : 0;

if (!expoMajor) {
  console.error(`ERROR: Could not determine Expo SDK major version from package.json ("${expoSpec}").`);
  process.exit(1);
}

const rv = appJson?.expo?.runtimeVersion;
if (!rv || typeof rv !== 'object' || rv.policy !== 'fingerprint') {
  console.error(
    `BLOCKED: app.json expo.runtimeVersion must be {"policy": "fingerprint"} (found: ${JSON.stringify(rv)}). ` +
      `Never set a fixed 1.3.x string on an SDK ${expoMajor} branch.`
  );
  process.exit(1);
}

const argIdx = process.argv.indexOf('--target-runtime');
const targetRuntime =
  (argIdx !== -1 && process.argv[argIdx + 1]) || process.env.TARGET_RUNTIME || '';

if (targetRuntime) {
  if (expoMajor >= 58 && /^1\.[0-4]\./.test(targetRuntime.trim())) {
    console.error(
      `BLOCKED: Refusing to publish Expo SDK ${expoMajor} bundle to legacy SDK 57 runtime "${targetRuntime}".`
    );
    process.exit(1);
  }
}

console.log(`SDK/OTA guard passed: Expo SDK ${expoMajor} with runtimeVersion.policy="fingerprint".`);
