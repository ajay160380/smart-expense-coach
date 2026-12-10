const TOKEN_KEY = 'userToken';

function withTimeout(promise, ms = 2500) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('SecureStore timeout')), ms)),
  ]);
}

/**
 * Save auth token to SecureStore on native platforms and verify read-back.
 * Only deletes any legacy AsyncStorage copy once SecureStore read-back succeeds.
 * Falls back to AsyncStorage if SecureStore is unavailable or fails.
 */
async function saveTokenSecurely(token, { secureStore, asyncStorage, platformOS }) {
  const tokenStr = String(token);
  if (platformOS !== 'web' && secureStore?.setItemAsync && secureStore?.getItemAsync) {
    try {
      await secureStore.setItemAsync(TOKEN_KEY, tokenStr);
      const readBack = await withTimeout(secureStore.getItemAsync(TOKEN_KEY));
      if (readBack === tokenStr) {
        await asyncStorage.removeItem(TOKEN_KEY).catch(() => {});
        return true;
      }
    } catch {
      // Fall back to AsyncStorage below if SecureStore write/verify fails
    }
  }
  await asyncStorage.setItem(TOKEN_KEY, tokenStr);
  return true;
}

/**
 * One-time, idempotent migration + read:
 * 1. Read from SecureStore first.
 * 2. If found in SecureStore, remove any stale AsyncStorage copy and return token.
 * 3. Otherwise read from AsyncStorage; if found, copy to SecureStore, verify read-back,
 *    and ONLY THEN delete the AsyncStorage copy. If anything fails, keep AsyncStorage copy
 *    and return the token so the user stays logged in.
 */
async function migrateAndReadToken({ secureStore, asyncStorage, platformOS }) {
  if (platformOS !== 'web' && secureStore?.getItemAsync) {
    let secToken = null;
    try {
      secToken = await withTimeout(secureStore.getItemAsync(TOKEN_KEY));
    } catch {
      secToken = null;
    }

    if (secToken) {
      await asyncStorage.removeItem(TOKEN_KEY).catch(() => {});
      return secToken;
    }

    const legacyToken = await asyncStorage.getItem(TOKEN_KEY);
    if (!legacyToken) return null;

    if (secureStore?.setItemAsync) {
      try {
        await secureStore.setItemAsync(TOKEN_KEY, legacyToken);
        const verified = await withTimeout(secureStore.getItemAsync(TOKEN_KEY));
        if (verified === legacyToken) {
          await asyncStorage.removeItem(TOKEN_KEY).catch(() => {});
        }
      } catch {
        // Keep legacy AsyncStorage copy so user stays logged in
      }
    }
    return legacyToken;
  }

  return (await asyncStorage.getItem(TOKEN_KEY)) || null;
}

module.exports = {
  TOKEN_KEY,
  saveTokenSecurely,
  migrateAndReadToken,
};
