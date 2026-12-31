import type { CapacitorConfig } from '@capacitor/cli';

// The Android app ships the built web app (dist/) inside the APK, so it runs with no network.
const config: CapacitorConfig = {
  appId: 'com.solarorientor.app',
  appName: 'SolarOrientor',
  webDir: 'dist',
  android: { allowMixedContent: false },
};

export default config;
