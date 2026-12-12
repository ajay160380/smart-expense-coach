const appJson = require('./app.json');

module.exports = () => {
  const isLite = process.env.EXPO_APP_VARIANT === 'lite';
  const base = appJson.expo;
  if (!isLite) {
    return base;
  }
  return {
    ...base,
    runtimeVersion: '58.0.0-lite',
    extra: {
      ...(base.extra || {}),
      appVariant: 'lite',
    },
    android: {
      ...(base.android || {}),
      permissions: (base.android?.permissions || []).filter(
        (p) => p !== 'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK'
      ),
    },
    plugins: (base.plugins || []).filter((plugin) => {
      const name = Array.isArray(plugin) ? plugin[0] : plugin;
      return name !== 'expo-location';
    }),
  };
};
