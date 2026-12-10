/**
 * Unified OTA & App Update manager.
 * Single in-flight lock, explicit timeouts, and active-foreground-only reloads.
 * No other module should call Updates.reloadAsync() directly.
 */
import { AppState } from 'react-native';
import * as Updates from 'expo-updates';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { checkAppVersion } from './versionCheck';

const BOOT_CRASH_COUNT_KEY = '@ota_boot_crash_count';
const BOOT_UPDATE_ID_KEY = '@ota_boot_update_id';

let inFlightCheck = null;
let inFlightFetch = null;
let updateDownloadedInSession = false;

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Update operation timed out')), ms)),
  ]);
}

export function getUpdateMetadata() {
  return {
    runtimeVersion:
      Updates.runtimeVersion ||
      Constants?.expoConfig?.runtimeVersion ||
      Constants?.expoConfig?.version ||
      'unknown',
    updateId: Updates.updateId || 'embedded',
    channel: Updates.channel || 'production',
    isEmbeddedLaunch: Boolean(Updates.isEmbeddedLaunch),
  };
}

export async function recordBootStartAndCheckRollback() {
  try {
    const currentId = Updates.updateId || 'embedded';
    const prevId = await AsyncStorage.getItem(BOOT_UPDATE_ID_KEY);
    let count = parseInt((await AsyncStorage.getItem(BOOT_CRASH_COUNT_KEY)) || '0', 10) || 0;

    if (prevId !== currentId) {
      await AsyncStorage.multiSet([
        [BOOT_UPDATE_ID_KEY, currentId],
        [BOOT_CRASH_COUNT_KEY, '1'],
      ]);
      return { consecutiveBootFailures: 1, rolledBack: false };
    }

    count += 1;
    await AsyncStorage.setItem(BOOT_CRASH_COUNT_KEY, String(count));
    if (count >= 2 && !Updates.isEmbeddedLaunch) {
      return { consecutiveBootFailures: count, shouldLogRollbackWarning: true };
    }
    return { consecutiveBootFailures: count, shouldLogRollbackWarning: false };
  } catch (e) {
    return { consecutiveBootFailures: 0, shouldLogRollbackWarning: false };
  }
}

export async function markBootHealthy() {
  try {
    await AsyncStorage.setItem(BOOT_CRASH_COUNT_KEY, '0');
  } catch (e) {}
}

export async function checkForUpdatesUnified() {
  if (inFlightCheck) return inFlightCheck;

  inFlightCheck = (async () => {
    try {
      const otaPromise =
        !__DEV__ && Updates.isEnabled && Updates.checkForUpdateAsync
          ? withTimeout(Updates.checkForUpdateAsync(), 6000).catch(() => null)
          : Promise.resolve(null);

      const apkPromise = withTimeout(checkAppVersion(true), 6000).catch(() => ({
        hasUpdate: false,
      }));

      const [otaRes, apkRes] = await Promise.all([otaPromise, apkPromise]);
      return {
        otaAvailable: Boolean(otaRes?.isAvailable),
        apkInfo: apkRes?.hasUpdate ? apkRes : null,
      };
    } catch (e) {
      return { otaAvailable: false, apkInfo: null, error: e };
    } finally {
      inFlightCheck = null;
    }
  })();

  return inFlightCheck;
}

export async function fetchPendingOtaUpdate() {
  if (inFlightFetch) return inFlightFetch;

  inFlightFetch = (async () => {
    if (__DEV__ || !Updates.isEnabled || !Updates.fetchUpdateAsync) {
      return false;
    }
    try {
      const res = await withTimeout(Updates.fetchUpdateAsync(), 25000);
      if (res?.isNew || res) {
        updateDownloadedInSession = true;
        return true;
      }
      return false;
    } catch (e) {
      return false;
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
}

export async function applyOtaUpdateSafely() {
  if (__DEV__ || !Updates.isEnabled || !Updates.reloadAsync) return false;
  if (AppState.currentState !== 'active') return false;
  if (!updateDownloadedInSession) {
    const fetched = await fetchPendingOtaUpdate();
    if (!fetched) return false;
  }
  try {
    await Updates.reloadAsync();
    return true;
  } catch (e) {
    return false;
  }
}

export async function reloadOnlyIfUpdatePending() {
  if (__DEV__ || !Updates.isEnabled || !Updates.reloadAsync) return false;
  if (!updateDownloadedInSession) return false;
  if (AppState.currentState !== 'active') return false;
  try {
    await Updates.reloadAsync();
    return true;
  } catch (e) {
    return false;
  }
}

export function useOtaUpdateReady() {
  const state = Updates.useUpdates ? Updates.useUpdates() : { isUpdatePending: false };
  return Boolean(!__DEV__ && Updates.isEnabled && state?.isUpdatePending);
}
