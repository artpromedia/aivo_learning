/**
 * Push notifications (best-effort, degrade-safe).
 *
 * `expo-notifications` is an optional native module: it is loaded with a guarded
 * dynamic require so the app still runs (and bundles for web/dev) when the module
 * or native credentials aren't present. Email + in-app notifications remain the
 * authoritative channels (see docs/mobile-notifications.md); push is additive.
 *
 * On a real device build this:
 *   1. asks permission (lazily, after sign-in),
 *   2. obtains the Expo push token,
 *   3. registers it with the backend so the comms layer can target the device.
 *
 * Notification taps route through the same typed deep-link handler as email
 * links: attachNotificationTapHandler() below extracts the payload's `link`
 * (set by comms-svc pushToUser) and hands it to App.tsx → parseDeepLink →
 * resolveDeepRoute, covering foreground taps, background taps, and taps that
 * cold-start the app (getLastNotificationResponseAsync).
 */
import { apiUrl, authHeaders } from "@/lib/api/wire/base";

// comms-svc owns push: POST /api/comms/devices registers a native token, DELETE
// removes it, and /api/comms/push fans out. Mobile reaches comms through the
// generic BFF proxy (/api/bff/<svc>/<path>), which forwards the bearer token.
const DEVICES_PATH = "/api/bff/comms/api/comms/devices";

let registered = false;
let lastToken: string | null = null;

/** Acquire + register the native push token with comms-svc. Safe to call
 *  repeatedly; no-ops after success and on any missing-module / denied-permission
 *  / offline condition. */
export async function registerForPush(): Promise<void> {
  if (registered) return;
  // Guarded load — never let an absent native module crash startup.
  let Notifications: typeof import("expo-notifications");
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    Notifications = require("expo-notifications");
  } catch {
    return; // module not installed in this build → push disabled, app unaffected
  }
  try {
    const settings = await Notifications.getPermissionsAsync();
    let granted = settings.granted || settings.ios?.status === Notifications.IosAuthorizationStatus?.PROVISIONAL;
    if (!granted) {
      const req = await Notifications.requestPermissionsAsync();
      granted = req.granted;
    }
    if (!granted) return; // user declined — never block account actions on push

    // comms-svc expects a native FCM/APNs token (not an Expo push token).
    const devToken = await Notifications.getDevicePushTokenAsync();
    const token: string | undefined = devToken?.data;
    const platform: "ios" | "android" = devToken?.type === "ios" ? "ios" : "android";
    const kind: "apns" | "fcm" = platform === "ios" ? "apns" : "fcm";
    if (!token) return;

    const res = await fetch(apiUrl(DEVICES_PATH), {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({ token, kind, platform }),
    });
    if (res.ok) { registered = true; lastToken = token; }
  } catch {
    /* permission/token/network failure → push stays off; not fatal */
  }
}

/** The deep-linkable target carried in a push payload (comms-svc pushToUser
 *  sends web-app paths under `link`; `url` is tolerated for future senders). */
function linkFromResponse(response: unknown): string | null {
  const data =
    (response as { notification?: { request?: { content?: { data?: Record<string, unknown> } } } })
      ?.notification?.request?.content?.data ?? {};
  const link = (data as { link?: unknown; url?: unknown }).link ?? (data as { url?: unknown }).url;
  return typeof link === "string" && link.length > 0 ? link : null;
}

/**
 * Route notification taps into the app's deep-link handler. Covers:
 *   - taps while the app is foregrounded or backgrounded (response listener),
 *   - taps that cold-start the app (last-response query on attach).
 * Also installs the foreground presentation handler so a push arriving while
 * the app is open still shows a banner instead of vanishing.
 *
 * Degrades to a no-op (returned cleanup included) when expo-notifications
 * isn't in the build — exactly like registerForPush.
 */
export function attachNotificationTapHandler(
  onLink: (link: string) => void,
  onInitial: (link: string | null) => void = link => { if (link) onLink(link); },
  readInitial = true,
): () => void {
  let Notifications: typeof import("expo-notifications");
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    Notifications = require("expo-notifications");
  } catch {
    onInitial(null);
    return () => {};
  }
  try {
    Notifications.setNotificationHandler?.({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
    // Cold start: the tap that launched this process.
    let live = true;
    if (readInitial && Notifications.getLastNotificationResponseAsync) {
      void Notifications.getLastNotificationResponseAsync().then((resp: unknown) => {
        if (live) onInitial(linkFromResponse(resp));
      }).catch(() => { if (live) onInitial(null); });
    } else onInitial(null);
    const sub = Notifications.addNotificationResponseReceivedListener?.((resp: unknown) => {
      const link = linkFromResponse(resp);
      if (link) onLink(link);
    });
    return () => { live = false; sub?.remove?.(); };
  } catch {
    onInitial(null);
    return () => {};
  }
}

/** De-register the device token (call on sign-out) and clear the local flag, so
 *  the next signed-in user re-registers and this device stops receiving pushes. */
export function resetPushRegistration(timeoutMs = 2500): Promise<void> {
  const token = lastToken;
  registered = false;
  lastToken = null;
  if (!token) return Promise.resolve();
  // RT-20: headers are read NOW, while the signing-out account's token still
  // exists. Best-effort and bounded so sign-out never hangs; failure is
  // non-fatal (the token is also pruned server-side on an invalid send).
  const headers = { ...authHeaders() };
  const request = fetch(apiUrl(`${DEVICES_PATH}/${encodeURIComponent(token)}`), {
    method: "DELETE",
    headers,
  }).then(() => undefined, () => undefined);
  return Promise.race([request, new Promise<void>((resolve) => setTimeout(resolve, timeoutMs))]);
}
