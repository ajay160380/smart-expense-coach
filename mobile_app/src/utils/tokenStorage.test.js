const test = require('node:test');
const assert = require('node:assert/strict');
const { TOKEN_KEY, saveTokenSecurely, migrateAndReadToken } = require('./tokenStorage');

function makeStore(initial = {}, { failSet = false, failVerify = false } = {}) {
  const data = { ...initial };
  return {
    data,
    async getItemAsync(k) {
      if (failVerify && data[k]) return 'corrupted';
      return data[k] ?? null;
    },
    async setItemAsync(k, v) {
      if (failSet) throw new Error('Keychain locked');
      data[k] = v;
    },
    async deleteItemAsync(k) {
      delete data[k];
    },
    async getItem(k) {
      return data[k] ?? null;
    },
    async setItem(k, v) {
      data[k] = v;
    },
    async removeItem(k) {
      delete data[k];
    },
  };
}

test('old token in AsyncStorage only stays logged in and migrates once to SecureStore', async () => {
  const secureStore = makeStore();
  const asyncStorage = makeStore({ [TOKEN_KEY]: 'legacy-tok-123' });

  const token1 = await migrateAndReadToken({ secureStore, asyncStorage, platformOS: 'android' });
  assert.equal(token1, 'legacy-tok-123');
  assert.equal(secureStore.data[TOKEN_KEY], 'legacy-tok-123');
  assert.equal(asyncStorage.data[TOKEN_KEY], undefined);

  // Idempotent on second read
  const token2 = await migrateAndReadToken({ secureStore, asyncStorage, platformOS: 'android' });
  assert.equal(token2, 'legacy-tok-123');
});

test('if SecureStore write or verify fails, keeps AsyncStorage copy and stays logged in', async () => {
  const secureStore = makeStore({}, { failSet: true });
  const asyncStorage = makeStore({ [TOKEN_KEY]: 'legacy-tok-456' });

  const token = await migrateAndReadToken({ secureStore, asyncStorage, platformOS: 'android' });
  assert.equal(token, 'legacy-tok-456');
  assert.equal(asyncStorage.data[TOKEN_KEY], 'legacy-tok-456');
  assert.equal(secureStore.data[TOKEN_KEY], undefined);
});

test('if SecureStore verify read-back mismatches, keeps AsyncStorage copy and stays logged in', async () => {
  const secureStore = makeStore({}, { failVerify: true });
  const asyncStorage = makeStore({ [TOKEN_KEY]: 'legacy-tok-789' });

  const token = await migrateAndReadToken({ secureStore, asyncStorage, platformOS: 'android' });
  assert.equal(token, 'legacy-tok-789');
  assert.equal(asyncStorage.data[TOKEN_KEY], 'legacy-tok-789');
});

test('existing SecureStore token stays logged in and cleans up redundant AsyncStorage copy', async () => {
  const secureStore = makeStore({ [TOKEN_KEY]: 'sec-tok-999' });
  const asyncStorage = makeStore({ [TOKEN_KEY]: 'sec-tok-999' });

  const token = await migrateAndReadToken({ secureStore, asyncStorage, platformOS: 'ios' });
  assert.equal(token, 'sec-tok-999');
  assert.equal(asyncStorage.data[TOKEN_KEY], undefined);
});

test('saveTokenSecurely stores token only in SecureStore and not AsyncStorage', async () => {
  const secureStore = makeStore();
  const asyncStorage = makeStore({ [TOKEN_KEY]: 'old' });

  await saveTokenSecurely('new-tok-111', { secureStore, asyncStorage, platformOS: 'android' });
  assert.equal(secureStore.data[TOKEN_KEY], 'new-tok-111');
  assert.equal(asyncStorage.data[TOKEN_KEY], undefined);
});
