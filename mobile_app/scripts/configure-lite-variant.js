#!/usr/bin/env node
/**
 * Configures the "lite" EAS build variant (Play Protect / Play Store friendly)
 * by stripping NotificationListenerService (AutoCapture) and unnecessary sensitive
 * permissions (location, foreground_service_media_playback) when EXPO_APP_VARIANT=lite.
 * No-op for preview / production profiles.
 */
const fs = require('fs');
const path = require('path');

if (process.env.EXPO_APP_VARIANT !== 'lite') {
  console.log('EXPO_APP_VARIANT is not "lite"; skipping lite stripping.');
  process.exit(0);
}

const ROOT = path.resolve(__dirname, '..');
const manifestPath = path.join(ROOT, 'android/app/src/main/AndroidManifest.xml');
const stringsPath = path.join(ROOT, 'android/app/src/main/res/values/strings.xml');
const mainAppPath = path.join(ROOT, 'android/app/src/main/java/com/ajay160380/paisamitra/MainApplication.kt');
const appJsonPath = path.join(ROOT, 'app.json');
const autoCaptureDir = path.join(ROOT, 'android/app/src/main/java/com/ajay160380/paisamitra/autocapture');

// 1. Strip sensitive permissions & PaymentNotificationListener from AndroidManifest.xml
let manifest = fs.readFileSync(manifestPath, 'utf8');
manifest = manifest
  .replace(/\s*<uses-permission android:name="android\.permission\.ACCESS_COARSE_LOCATION"\s*\/>/g, '')
  .replace(/\s*<uses-permission android:name="android\.permission\.ACCESS_FINE_LOCATION"\s*\/>/g, '')
  .replace(/\s*<uses-permission android:name="android\.permission\.FOREGROUND_SERVICE_MEDIA_PLAYBACK"\s*\/>/g, '')
  .replace(/\s*<service[^>]*android:name="\.autocapture\.PaymentNotificationListener"[\s\S]*?<\/service>/g, '');
fs.writeFileSync(manifestPath, manifest);

// 1b. Give lite its own runtimeVersion so OTAs for full vs lite never cross
if (fs.existsSync(stringsPath)) {
  let stringsXml = fs.readFileSync(stringsPath, 'utf8');
  stringsXml = stringsXml.replace(
    /<string name="expo_runtime_version">[^<]*<\/string>/,
    '<string name="expo_runtime_version">58.0.0-lite</string>'
  );
  fs.writeFileSync(stringsPath, stringsXml);
}

// 2. Remove AutoCapturePackage() registration from MainApplication.kt
let mainApp = fs.readFileSync(mainAppPath, 'utf8');
mainApp = mainApp.replace(/\s*add\(com\.ajay160380\.paisamitra\.autocapture\.AutoCapturePackage\(\)\)/g, '');
fs.writeFileSync(mainAppPath, mainApp);

// 3. Remove autocapture native sources in lite build
if (fs.existsSync(autoCaptureDir)) {
  fs.rmSync(autoCaptureDir, { recursive: true, force: true });
}

// 4. Strip expo-location & FOREGROUND_SERVICE_MEDIA_PLAYBACK from app.json, set 58.0.0-lite runtimeVersion
const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
appJson.expo.runtimeVersion = '58.0.0-lite';
appJson.expo.extra = { ...(appJson.expo.extra || {}), appVariant: 'lite' };
if (Array.isArray(appJson?.expo?.android?.permissions)) {
  appJson.expo.android.permissions = appJson.expo.android.permissions.filter(
    (p) => p !== 'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK'
  );
}
if (Array.isArray(appJson?.expo?.plugins)) {
  appJson.expo.plugins = appJson.expo.plugins.filter((plugin) => {
    const name = Array.isArray(plugin) ? plugin[0] : plugin;
    return name !== 'expo-location';
  });
}
fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + '\n');

console.log('Configured "lite" Android build: AutoCapture & location/media-playback permissions removed.');
