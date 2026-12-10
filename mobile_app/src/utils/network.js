import { useEffect, useState, useCallback } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://expense-coach-prxm.onrender.com';

export const NETWORK_STATUS_EVENT = 'NETWORK_STATUS_CHANGED';
const MIN_PROBE_INTERVAL_MS = 30000;
const FAILURE_THRESHOLD = 2;

let _NetInfo = null;
try {
  _NetInfo = require('@react-native-community/netinfo');
} catch {
  _NetInfo = null;
}

let _isOffline = false;
let _consecutiveFailures = 0;
let _lastProbeAt = 0;

function setOfflineState(next) {
  const boolNext = Boolean(next);
  if (boolNext !== _isOffline) {
    _isOffline = boolNext;
    DeviceEventEmitter.emit(NETWORK_STATUS_EVENT, _isOffline);
  }
}

export function reportNetworkSuccess() {
  _consecutiveFailures = 0;
  setOfflineState(false);
}

export function reportNetworkFailure() {
  _consecutiveFailures += 1;
  if (_consecutiveFailures >= FAILURE_THRESHOLD) {
    setOfflineState(true);
  }
}

export function getIsOffline() {
  return _isOffline;
}

export async function probeConnectivity({ force = false } = {}) {
  if (!force && AppState.currentState !== 'active') {
    return !_isOffline;
  }

  const now = Date.now();
  if (!force && now - _lastProbeAt < MIN_PROBE_INTERVAL_MS) {
    return !_isOffline;
  }
  _lastProbeAt = now;

  if (_NetInfo?.fetch) {
    try {
      const state = await _NetInfo.fetch();
      const offline = state.isConnected === false || state.isInternetReachable === false;
      if (offline) {
        setOfflineState(true);
      } else {
        reportNetworkSuccess();
      }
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
    if (res.ok) {
      reportNetworkSuccess();
      return true;
    }
    setOfflineState(true);
    return false;
  } catch {
    clearTimeout(timer);
    setOfflineState(true);
    return false;
  }
}

export function useNetworkStatus() {
  const [isOffline, setIsOffline] = useState(_isOffline);

  const retry = useCallback(() => {
    return probeConnectivity({ force: true });
  }, []);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(NETWORK_STATUS_EVENT, (next) => {
      setIsOffline(Boolean(next));
    });

    let netInfoUnsub = null;
    if (_NetInfo?.addEventListener) {
      netInfoUnsub = _NetInfo.addEventListener((state) => {
        const offline = state.isConnected === false || state.isInternetReachable === false;
        if (offline) {
          setOfflineState(true);
        } else {
          reportNetworkSuccess();
        }
      });
    } else if (AppState.currentState === 'active') {
      probeConnectivity();
    }

    const intervalId = setInterval(() => {
      if (AppState.currentState === 'active') {
        probeConnectivity();
      }
    }, MIN_PROBE_INTERVAL_MS);

    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        probeConnectivity();
      }
    });

    return () => {
      sub.remove();
      if (netInfoUnsub) netInfoUnsub();
      clearInterval(intervalId);
      appSub.remove();
    };
  }, []);

  return { isOffline, retry };
}
