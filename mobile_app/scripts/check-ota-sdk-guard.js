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
const isFingerprint = Boolean(rv && typeof rv === 'object' && rv.policy === 'fingerprint');
const isMatchingSdkString = typeof rv === 'string' && rv.startsWith(`${expoMajor}.`);

if (!isFingerprint && !isMatchingSdkString) {
  console.error(
    `BLOCKED: app.json expo.runtimeVersion must be "${expoMajor}.x.x" or {"policy": "fingerprint"} ` +
      `(found: ${JSON.stringify(rv)}). Never set a 1.3.x runtimeVersion on an SDK ${expoMajor} branch.`
  );
  process.exit(1);
}

const argIdx = process.argv.indexOf('--target-runtime');
const targetRuntime =
  (argIdx !== -1 && process.argv[argIdx + 1]) || process.env.TARGET_RUNTIME || '';

if (targetRuntime) {
  const tr = targetRuntime.trim();
  if (expoMajor >= 58 && /^1\.[0-4]\./.test(tr)) {
    console.error(
      `BLOCKED: Refusing to publish Expo SDK ${expoMajor} bundle to legacy SDK 57 runtime "${tr}".`
    );
    process.exit(1);
  }
  const appRvStr = typeof rv === 'string' ? rv : '';
  if (appRvStr && tr !== appRvStr) {
    console.error(
      `BLOCKED: Target runtime "${tr}" does not match app.json runtimeVersion "${appRvStr}" (full vs lite mismatch).`
    );
    process.exit(1);
  }
}

console.log(`SDK/OTA guard passed: Expo SDK ${expoMajor} with runtimeVersion=${JSON.stringify(rv)}.`);
