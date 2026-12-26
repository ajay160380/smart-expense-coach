import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { BASE_URL } from '../api/config';
import { getToken } from './auth';

const ShareNative = Platform.OS === 'android' ? NativeModules.ShareIntentModule : null;

/** Read an Android ACTION_SEND share payload passed at cold-start (consumed once). */
export async function getInitialShare() {
  if (!ShareNative || typeof ShareNative.getInitialShare !== 'function') {
    return null;
  }
  try {
    return await ShareNative.getInitialShare();
  } catch {
    return null;
  }
}

/** Subscribe to warm-start Android ACTION_SEND share payloads. */
export function subscribeToShareIntents(onShare) {
  if (Platform.OS !== 'android') return () => {};
  const sub = DeviceEventEmitter.addListener('ShareIntentReceived', (payload) => {
    if (payload && typeof onShare === 'function') {
      onShare(payload);
    }
  });
  return () => {
    try {
      sub?.remove?.();
    } catch {}
  };
}

/**
 * Send a shared UPI/payment screenshot or payment text to /api/voice-expense/
 * so the backend OCR/Vision/NLU pipeline auto-detects amount, merchant, and category
 * and saves the expense automatically.
 */
export async function processSharedPayment(sharePayload) {
  if (!sharePayload) {
    return { ok: false, message: 'Nothing was shared.' };
  }

  const token = await getToken();
  if (!token) {
    return { ok: false, needsAuth: true, message: 'Please log in first to save this payment.' };
  }

  try {
    if (sharePayload.type === 'image' && sharePayload.uri) {
      const uploadOpts = {
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType?.MULTIPART ?? 1,
        fieldName: 'image',
        mimeType: sharePayload.mimeType || 'image/jpeg',
        headers: {
          Authorization: `Token ${token}`,
          Accept: 'application/json',
        },
      };
      if (sharePayload.text) {
        uploadOpts.parameters = { text: String(sharePayload.text).slice(0, 500) };
      }

      const resp = await FileSystem.uploadAsync(`${BASE_URL}/api/voice-expense/`, sharePayload.uri, uploadOpts);
      let data = {};
      try {
        data = JSON.parse(resp.body || '{}');
      } catch {}

      if (resp.status === 200 && data.status === 'success') {
        DeviceEventEmitter.emit('EXPENSE_UPDATED', data);
        DeviceEventEmitter.emit('EXPENSE_ADDED', data);
        return { ok: true, message: data.message || 'Payment detected and added to your expenses.' };
      }
      return { ok: false, message: data.message || 'Could not detect payment details from this image.' };
    }

    if (sharePayload.type === 'text' && sharePayload.text) {
      const resp = await fetch(`${BASE_URL}/api/voice-expense/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Token ${token}`,
          Accept: 'application/json',
        },
        body: JSON.stringify({ text: String(sharePayload.text).slice(0, 1000) }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.status === 'success') {
        DeviceEventEmitter.emit('EXPENSE_UPDATED', data);
        DeviceEventEmitter.emit('EXPENSE_ADDED', data);
        return { ok: true, message: data.message || 'Payment detected and added to your expenses.' };
      }
      return { ok: false, message: data.message || 'Could not detect payment details from this text.' };
    }

    return { ok: false, message: 'Unsupported shared content.' };
  } catch (err) {
    return { ok: false, message: err?.message || 'Network error while saving shared payment.' };
  }
}
