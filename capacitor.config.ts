/**
 * Capacitor configuration for packaging VisPay as a native Android APK.
 * See android-build/README.md for build and signing instructions.
 */
const config = {
  appId: 'com.visibyl.vispay',
  appName: 'VisPay',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#0A369D',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1800,
      launchAutoHide: true,
      backgroundColor: '#FFFFFF',
      androidScaleType: 'CENTER_INSIDE',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0A369D',
    },
    App: {
      disableBackButtonHandler: false,
    },
  },
};

export default config;
