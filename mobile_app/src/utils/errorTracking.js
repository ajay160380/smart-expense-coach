/**
 * ═══════════════════════════════════════════════════════════════
 * EXPENSE TRACKER — CLIENT ERROR TRACKING SERVICE
 * Captures unhandled JS exceptions & React error boundaries,
 * tags with OTA runtimeVersion + updateId, and forwards to Sentry + backend.
 * ═══════════════════════════════════════════════════════════════
 */

import api from '../api/config';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { getUpdateMetadata, recordBootStartAndCheckRollback, markBootHealthy } from './updates';

let sentryClient = null;
let initialized = false;

function getSentry() {
  if (sentryClient !== null) return sentryClient;
  try {
    sentryClient = require('@sentry/react-native');
  } catch (e) {
    sentryClient = false;
  }
  return sentryClient;
}

export async function initErrorTracking() {
  if (initialized) return;
  initialized = true;

  const meta = getUpdateMetadata();
  const sentry = getSentry();
  if (sentry && process.env.EXPO_PUBLIC_SENTRY_DSN) {
    try {
      const appVersion = Constants?.expoConfig?.version || '1.4.2';
      const versionCode = Constants?.expoConfig?.android?.versionCode || 12;
      sentry.init({
        dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
        release: `${appVersion}+${versionCode}`,
        tracesSampleRate: 0.1,
        enableNative: true,
      });
      sentry.setTag('runtimeVersion', String(meta.runtimeVersion));
      sentry.setTag('updateId', String(meta.updateId));
      sentry.setTag('channel', String(meta.channel));
    } catch (e) {}
  }

  const bootStatus = await recordBootStartAndCheckRollback();
  if (bootStatus.shouldLogRollbackWarning) {
    captureException(new Error('Repeated boot failure detected after OTA update'), {
      bootStatus,
      ...meta,
    });
  }

  if (typeof global !== 'undefined' && global.ErrorUtils?.getGlobalHandler) {
    const defaultHandler = global.ErrorUtils.getGlobalHandler();
    global.ErrorUtils.setGlobalHandler((error, isFatal) => {
      captureException(error, { isFatal: Boolean(isFatal) });
      if (typeof defaultHandler === 'function') {
        defaultHandler(error, isFatal);
      }
    });
  }
}

export { markBootHealthy };

export function setErrorUser(userId) {
  const sentry = getSentry();
  if (sentry && sentry.setUser) {
    try {
      sentry.setUser(userId ? { id: String(userId) } : null);
    } catch {}
  }
}

export function addErrorBreadcrumb(category, message, data = {}) {
  const sentry = getSentry();
  if (sentry && sentry.addBreadcrumb) {
    try {
      sentry.addBreadcrumb({ category, message, data, level: 'info' });
    } catch {}
  }
}

export function captureException(error, context = {}) {
  try {
    const errorMessage = error?.message || String(error);
    const stackTrace = error?.stack || (typeof context === 'object' ? JSON.stringify(context) : '');
    const meta = getUpdateMetadata();

    if (__DEV__) {
      console.warn('[ErrorTracker] Exception captured:', errorMessage);
    }

    const sentry = getSentry();
    if (sentry && sentry.captureException) {
      try {
        sentry.withScope((scope) => {
          scope.setTag('runtimeVersion', String(meta.runtimeVersion));
          scope.setTag('updateId', String(meta.updateId));
          scope.setExtra('context', context);
          sentry.captureException(error instanceof Error ? error : new Error(errorMessage));
        });
      } catch (e) {}
    }

    // Report error to backend asynchronously with OTA metadata
    api.post('/api/analytics/log-error/', {
      error_message: errorMessage,
      stack_trace: stackTrace,
      device_info: {
        platform: Platform.OS,
        os_version: Platform.Version,
        runtimeVersion: meta.runtimeVersion,
        updateId: meta.updateId,
        channel: meta.channel,
        isEmbeddedLaunch: meta.isEmbeddedLaunch,
        context,
        timestamp: new Date().toISOString(),
      },
    }).catch(() => {});
  } catch (e) {
    // Fail silently so error reporting never crashes the app
  }
}
