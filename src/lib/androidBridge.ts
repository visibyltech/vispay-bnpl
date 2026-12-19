/**
 * Android / Capacitor hardware back-button & native shell integration helper.
 * Works cleanly inside a standard browser, mobile PWA, and Capacitor Android APK
 * without importing native-only packages at bundle time.
 */
interface CapacitorAppPlugin {
  addListener?: (
    eventName: 'backButton',
    listenerFunc: (data: { canGoBack: boolean }) => void
  ) => Promise<{ remove: () => void }> | { remove: () => void };
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      App?: CapacitorAppPlugin;
    };
  };
}

export function isCapacitorNative(): boolean {
  const w = window as CapacitorWindow;
  return Boolean(w.Capacitor?.isNativePlatform?.());
}

export function registerAndroidBackHandler(onBack: () => boolean): () => void {
  const w = window as CapacitorWindow;
  const appPlugin = w.Capacitor?.Plugins?.App;
  let removeHandle: (() => void) | undefined;

  if (appPlugin?.addListener) {
    Promise.resolve(
      appPlugin.addListener('backButton', () => {
        const handled = onBack();
        if (!handled && window.history.length > 1) {
          window.history.back();
        }
      })
    )
      .then((listener) => {
        removeHandle = () => listener.remove();
      })
      .catch(() => {
        // Ignore if plugin unavailable in browser preview
      });
  }

  return () => {
    if (removeHandle) removeHandle();
  };
}
