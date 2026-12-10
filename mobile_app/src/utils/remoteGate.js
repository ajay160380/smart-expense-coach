/**
 * Pure remote-config evaluation helper shared by versionCheck.js and unit tests.
 * Compares android.versionCode against min_supported_version_code.
 */
function evaluateRemoteGate(data, currentVersionCode) {
  if (!data || typeof data !== 'object') {
    return {
      forceUpdate: false,
      maintenanceMode: false,
      maintenanceMessage: '',
      minSupportedVersion: null,
      minSupportedCode: null,
    };
  }

  const rawMinCode = data.min_supported_version_code;
  const minSupportedCode =
    rawMinCode === undefined || rawMinCode === null || rawMinCode === ''
      ? null
      : Number(rawMinCode);

  const currentCode = Number(currentVersionCode);
  const hasValidMin =
    minSupportedCode !== null && Number.isFinite(minSupportedCode) && minSupportedCode > 0;
  const hasValidCurrent = Number.isFinite(currentCode) && currentCode > 0;

  const forceUpdate = hasValidMin && hasValidCurrent ? currentCode < minSupportedCode : false;
  const maintenanceMode = data.maintenance_mode === true;
  const maintenanceMessage =
    typeof data.maintenance_message === 'string' ? data.maintenance_message : '';

  return {
    forceUpdate,
    maintenanceMode,
    maintenanceMessage,
    minSupportedVersion: data.min_supported_version || null,
    minSupportedCode,
  };
}

module.exports = { evaluateRemoteGate };
