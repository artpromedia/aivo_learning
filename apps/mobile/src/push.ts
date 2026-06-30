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
 * Notification taps deep-link through the same handler as email links
 * (App.tsx → parseDeepLink), so no separate tap-routing lives here.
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
  let Notifications: any;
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

/** De-register the device token (call on sign-out) and clear the local flag, so
 *  the next signed-in user re-registers and this device stops receiving pushes. */
export function resetPushRegistration(): void {
  const token = lastToken;
  registered = false;
  lastToken = null;
  if (!token) return;
  // Best-effort; failure is non-fatal (token also pruned server-side on invalid send).
  void fetch(apiUrl(`${DEVICES_PATH}/${encodeURIComponent(token)}`), {
    method: "DELETE",
    headers: { ...authHeaders() },
  }).catch(() => {});
}
