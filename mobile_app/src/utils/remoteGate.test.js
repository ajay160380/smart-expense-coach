const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateRemoteGate } = require('./remoteGate');

test('min_supported_version_code=1 with versionCode=12 never blocks', () => {
  const res = evaluateRemoteGate(
    { min_supported_version_code: 1, maintenance_mode: false },
    12
  );
  assert.equal(res.forceUpdate, false);
  assert.equal(res.maintenanceMode, false);
});

test('min_supported_version_code=13 with versionCode=12 blocks with forceUpdate', () => {
  const res = evaluateRemoteGate(
    { min_supported_version_code: 13, min_supported_version: '1.5.0', maintenance_mode: false },
    12
  );
  assert.equal(res.forceUpdate, true);
  assert.equal(res.maintenanceMode, false);
});

test('missing or null remote config fields never block', () => {
  for (const payload of [null, undefined, {}, { latest_version_code: 12 }]) {
    const res = evaluateRemoteGate(payload, 12);
    assert.equal(res.forceUpdate, false);
    assert.equal(res.maintenanceMode, false);
  }
});
