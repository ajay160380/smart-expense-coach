import { useEffect, useState, useCallback } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import { BASE_URL } from '../api/config';

export const NETWORK_STATUS_EVENT = 'NETWORK_STATUS_CHANGED';

let _NetInfo = null;
try {
  _NetInfo = require('@react-native-community/netinfo');
} catch {
  _NetInfo = null;
}

let _isOffline = false;

export function reportNetworkStatus(isOffline) {
  const next = Boolean(isOffline);
  if (next !== _isOffline) {
    _isOffline = next;
    DeviceEventEmitter.emit(NETWORK_STATUS_EVENT, _isOffline);
  }
}

export function getIsOffline() {
  return _isOffline;
}

export async function probeConnectivity() {
  if (_NetInfo?.fetch) {
    try {
      const state = await _NetInfo.fetch();
      const offline = state.isConnected === false || state.isInternetReachable === false;
      reportNetworkStatus(offline);
      return !offline;
    } catch {}
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${BASE_URL}/health/live/`, {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timer);
    reportNetworkStatus(!res.ok && res.status >= 500);
    return true;
  } catch {
    clearTimeout(timer);
    reportNetworkStatus(true);
    return false;
  }
}

export function useNetworkStatus() {
  const [isOffline, setIsOffline] = useState(_isOffline);

  const retry = useCallback(() => {
    return probeConnectivity();
  }, []);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(NETWORK_STATUS_EVENT, (next) => {
      setIsOffline(Boolean(next));
    });

    let netInfoUnsub = null;
    if (_NetInfo?.addEventListener) {
      netInfoUnsub = _NetInfo.addEventListener((state) => {
        const offline = state.isConnected === false || state.isInternetReachable === false;
        reportNetworkStatus(offline);
      });
    } else {
      probeConnectivity();
    }

    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        probeConnectivity();
      }
    });

    return () => {
      sub.remove();
      if (netInfoUnsub) netInfoUnsub();
      appSub.remove();
    };
  }, []);

  return { isOffline, retry };
}
