import AsyncStorage from '@react-native-async-storage/async-storage';

const NOTIFICATIONS_KEY = '@app_notifications';
const DEDUP_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const recentNotifMap = new Map();

function buildNotifSignature(remoteMessage) {
  const title = (remoteMessage?.notification?.title || '').trim();
  const body = (remoteMessage?.notification?.body || '').trim();
  return `${title}::${body}`;
}

export const shouldPresentNotification = async (remoteMessage) => {
  try {
    const now = Date.now();
    const msgId = remoteMessage?.messageId;
    const sig = buildNotifSignature(remoteMessage);

    if (msgId && recentNotifMap.has(`id:${msgId}`) && now - recentNotifMap.get(`id:${msgId}`) < DEDUP_WINDOW_MS) {
      return false;
    }
    if (sig !== '::' && recentNotifMap.has(`sig:${sig}`) && now - recentNotifMap.get(`sig:${sig}`) < DEDUP_WINDOW_MS) {
      return false;
    }

    const existingStr = await AsyncStorage.getItem(NOTIFICATIONS_KEY);
    const existing = existingStr ? JSON.parse(existingStr) : [];
    const duplicate = existing.find((n) => {
      if (msgId && n.id === msgId) return true;
      const nSig = `${(n.title || '').trim()}::${(n.body || '').trim()}`;
      if (sig !== '::' && nSig === sig && n.date) {
        const age = now - new Date(n.date).getTime();
        if (!Number.isNaN(age) && age >= 0 && age < DEDUP_WINDOW_MS) return true;
      }
      return false;
    });

    if (duplicate) return false;

    if (msgId) recentNotifMap.set(`id:${msgId}`, now);
    if (sig !== '::') recentNotifMap.set(`sig:${sig}`, now);
    return true;
  } catch (e) {
    return true;
  }
};

export const saveNotification = async (remoteMessage) => {
  try {
    const title = remoteMessage.notification?.title || 'New Alert';
    const body = remoteMessage.notification?.body || '';
    const newNotification = {
      id: remoteMessage.messageId || Math.random().toString(),
      title,
      body,
      date: new Date().toISOString(),
      read: false,
    };

    const existingStr = await AsyncStorage.getItem(NOTIFICATIONS_KEY);
    const existing = existingStr ? JSON.parse(existingStr) : [];
    const now = Date.now();

    // Check both messageId and recent identical title+body to prevent duplicate notifications
    const isDup = existing.find((n) => {
      if (n.id === newNotification.id) return true;
      if (n.title === title && n.body === body && n.date) {
        const age = now - new Date(n.date).getTime();
        if (!Number.isNaN(age) && age >= 0 && age < DEDUP_WINDOW_MS) return true;
      }
      return false;
    });

    if (!isDup) {
      const updated = [newNotification, ...existing];
      await AsyncStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(updated.slice(0, 50))); // Keep last 50
    }
  } catch (e) {
    console.error('Error saving notification:', e);
  }
};

export const getNotifications = async () => {
  try {
    const existingStr = await AsyncStorage.getItem(NOTIFICATIONS_KEY);
    return existingStr ? JSON.parse(existingStr) : [];
  } catch (e) {
    return [];
  }
};

export const clearNotifications = async () => {
  try {
    await AsyncStorage.removeItem(NOTIFICATIONS_KEY);
  } catch (e) {
    console.error('Error clearing notifications', e);
  }
};
