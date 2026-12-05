import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";

/**
 * Open an external or web-handoff URL inside an in-app browser session
 * (SFSafariViewController on iOS, Custom Tabs on Android).
 *
 * On Android we resolve a Custom Tabs browser package explicitly so verified
 * App Links for app.aivolearning.com do not intercept the implicit ACTION_VIEW
 * intent and bounce back into this app.
 *
 * Calls `onLaunched` immediately after initiating the browser because iOS
 * resolves `openBrowserAsync` only when the user closes the sheet.
 */
export async function openExternal(
  url: string,
  options?: { onLaunched?: () => void },
): Promise<void> {
  let browserOptions: WebBrowser.WebBrowserOpenOptions | undefined;
  if (Platform.OS === "android" && typeof WebBrowser.getCustomTabsSupportingBrowsersAsync === "function") {
    try {
      const browsers = await WebBrowser.getCustomTabsSupportingBrowsersAsync();
      const browserPackage =
        browsers?.preferredBrowserPackage ||
        browsers?.defaultBrowserPackage ||
        browsers?.browserPackages?.[0];
      if (browserPackage) {
        browserOptions = { browserPackage };
      }
    } catch {
      // Fall back to default openBrowserAsync when package lookup fails.
    }
  }
  const browserPromise = browserOptions
    ? WebBrowser.openBrowserAsync(url, browserOptions)
    : WebBrowser.openBrowserAsync(url);
  options?.onLaunched?.();
  await browserPromise;
}
