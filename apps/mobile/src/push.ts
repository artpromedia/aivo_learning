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

let registered = false;

/** Acquire + register a push token. Safe to call repeatedly; no-ops after success
 *  and on any missing-module / denied-permission / offline condition. */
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

    const tokenResp = await Notifications.getExpoPushTokenAsync();
    const token = tokenResp?.data;
    if (!token) return;

    // Best-effort registration with the backend. A missing route degrades to a
    // logged no-op (see docs/mobile-notifications.md for the server-side work).
    const res = await fetch(apiUrl("/api/push/register"), {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({ token, platform: "expo" }),
    });
    if (res.ok) registered = true;
  } catch {
    /* permission/token/network failure → push stays off; not fatal */
  }
}

/** Clear the local "registered" flag (call on sign-out). The server-side
 *  de-registration endpoint is part of the pending push backend work. */
export function resetPushRegistration(): void {
  registered = false;
}
