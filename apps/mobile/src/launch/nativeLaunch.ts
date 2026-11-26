import * as SplashScreen from "expo-splash-screen";

// Start holding the compiled launch artwork during module evaluation. No font,
// provider or network round trip is needed to draw the matching React canvas.
const nativeHold = SplashScreen.preventAutoHideAsync().catch(() => false);
let released = false;
export function releaseNative() {
  if (released) return;
  released = true;
  void nativeHold.then(() => SplashScreen.hideAsync()).catch(() => { released = false; });
}
