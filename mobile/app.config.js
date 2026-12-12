module.exports = ({config}) => {
  const androidKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  if (!androidKey) return config;
  return {
    ...config,
    plugins: [...(config.plugins ?? []), ['react-native-maps', {androidGoogleMapsApiKey: androidKey}]],
    extra: {...config.extra, motexaAndroidMaps: true},
  };
};

