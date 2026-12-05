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
 *
 * `requireCustomTabs` makes Android fail closed (throws "no_custom_tabs_browser")
 * when no Custom Tabs browser exists, instead of falling back to an implicit
 * intent that a verified App Link would route straight back into this app. Use
 * it for links into the app's own web origin, such as the syllabus handoff.
 */
export async function openExternal(
  url: string,
  options?: { onLaunched?: () => void; requireCustomTabs?: boolean },
): Promise<void> {
  let browserOptions: WebBrowser.WebBrowserOpenOptions | undefined;
  if (Platform.OS === "android" && options?.requireCustomTabs && typeof WebBrowser.getCustomTabsSupportingBrowsersAsync !== "function") {
    throw new Error("no_custom_tabs_browser");
  }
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
    if (!browserOptions && options?.requireCustomTabs) throw new Error("no_custom_tabs_browser");
  }
  const browserPromise = browserOptions
    ? WebBrowser.openBrowserAsync(url, browserOptions)
    : WebBrowser.openBrowserAsync(url);
  options?.onLaunched?.();
  await browserPromise;
}
