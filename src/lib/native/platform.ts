interface NativeWindow {
  Capacitor?: { isNativePlatform?: () => boolean };
}

/** True inside the Android app, where Capacitor adds itself to every page before our code runs. */
export function isNative(): boolean {
  if (typeof window === "undefined") return false;
  return (window as NativeWindow).Capacitor?.isNativePlatform?.() === true;
}
