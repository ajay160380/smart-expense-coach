import { Linking, Alert, Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { BASE_URL } from '../api/config';

// Current App Version dynamically read from installed app config
export const CURRENT_APP_VERSION = Constants?.expoConfig?.version || '1.4.2';
export const CURRENT_VERSION_CODE = Number(Constants?.expoConfig?.android?.versionCode || 12);

let _updateStatusCache = null;
const listeners = new Set();

export function subscribeToUpdateStatus(listener) {
  listeners.add(listener);
  if (_updateStatusCache !== null) {
    listener(_updateStatusCache);
  }
  return () => listeners.delete(listener);
}

function notifyListeners(status) {
  _updateStatusCache = status;
  listeners.forEach((listener) => {
    try {
      listener(status);
    } catch (e) {}
  });
}

/**
 * Checks backend API to see if a newer APK is available.
 */
export async function checkAppVersion(silent = true) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${BASE_URL}/api/app-version/`, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      if (!silent) Alert.alert('Check Failed', 'Could not check for updates.');
      return { hasUpdate: false };
    }

    const data = await response.json();
    const FALLBACK_APK_URL = 'https://github.com/ajay160380/smart-expense-coach/releases/latest/download/ExpenseTracker.apk';

    const latestCode = Number(data.latest_version_code || 0);
    const latestVersion = data.latest_version || CURRENT_APP_VERSION;
    const directUrl = data.direct_expo_url || FALLBACK_APK_URL;
    const apkUrl = directUrl || data.apk_url || FALLBACK_APK_URL;
    const releaseNotes = data.release_notes || 'New features and performance improvements.';

    // Has update if server version code is greater than current device's version code
    const hasUpdate = latestCode > CURRENT_VERSION_CODE;

    const result = {
      hasUpdate,
      latestVersion,
      latestCode,
      currentVersion: CURRENT_APP_VERSION,
      currentCode: CURRENT_VERSION_CODE,
      apkUrl,
      directUrl,
      releaseNotes,
    };

    notifyListeners(result);
    return result;
  } catch (error) {
    clearTimeout(timeoutId);
    console.log('App version check error:', error);
    if (!silent) Alert.alert('Connection Error', 'Could not reach update server.');
    return { hasUpdate: false };
  }
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Update check timed out')), ms)),
  ]);
}

/**
 * Unified manual update check for Profile & Menu screens (OTA first, then APK fallback).
 */
export async function runManualUpdateCheck() {
  try {
    if (!__DEV__ && Updates.isEnabled && Updates.checkForUpdateAsync) {
      const ota = await withTimeout(Updates.checkForUpdateAsync(), 8000);
      if (ota?.isAvailable) {
        await withTimeout(Updates.fetchUpdateAsync(), 25000);
        Alert.alert(
          'Update Ready! 🎉',
          'Latest update downloaded. Restart app now to apply?',
          [
            { text: 'Later', style: 'cancel' },
            { text: 'Restart Now', onPress: () => Updates.reloadAsync() },
          ]
        );
        return;
      }
    }
  } catch (otaErr) {
    console.log('Manual OTA check error:', otaErr);
  }

  const res = await checkAppVersion(false);
  if (res?.hasUpdate) {
    downloadAndInstallLatestApk(res.apkUrl);
  } else {
    Alert.alert(
      'App Up to Date! 🎉',
      `You are running the latest version (v${CURRENT_APP_VERSION}) with all live patches.`
    );
  }
}

/**
 * Initiates the 1-tap download and installation of the latest APK.
 */
export function downloadAndInstallLatestApk(apkUrl) {
  const targetUrl = apkUrl || 'https://github.com/ajay160380/smart-expense-coach/releases/latest/download/ExpenseTracker.apk';

  Alert.alert(
    'Download Latest APK 🚀',
    'Would you like to download and install the latest Expense Tracker APK now?',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Download Now',
        onPress: () => {
          Linking.openURL(targetUrl).catch((err) => {
            console.error('Failed to open APK URL:', err);
            Alert.alert('Download Error', 'Could not open download link in browser.');
          });
        },
      },
    ]
  );
}
