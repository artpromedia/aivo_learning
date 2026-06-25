/**
 * Mobile SSO initiation. Mirrors apps/web/src/components/auth/sso.ts: POSTs an
 * email to identity-svc's /api/auth/discover (via the BFF), then opens the
 * returned /api/sso/saml/.../login URL in the device browser via Linking. The
 * IdP completes the flow and returns the user to the configured ACS, exactly
 * like the web sign-in surface.
 */
import { Linking } from "react-native";
import { apiUrl } from "@/lib/api/wire/base";

export interface SsoStartResult { ok: boolean; message: string }

const DISCOVER_PATH = "/api/bff/identity/api/auth/discover";
const SSO_SAML_LOGIN_PREFIX = "/api/sso/saml/";

export async function startSsoForEmail(email: string, returnTo?: string): Promise<SsoStartResult> {
  if (!email) return { ok: false, message: "Enter your work email to continue with SSO." };
  let res: Response;
  try {
    res = await fetch(apiUrl(DISCOVER_PATH), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
  } catch {
    return { ok: false, message: "Could not reach the SSO service. Please try again." };
  }
  if (!res.ok) return { ok: false, message: "SSO discovery failed. Please try again." };
  const body = (await res.json().catch(() => null)) as
    | { mode: "sso"; ssoLoginUrl?: string }
    | { mode: "password" }
    | { mode: string }
    | null;
  if (!body || body.mode !== "sso" || !("ssoLoginUrl" in body) || !body.ssoLoginUrl) {
    return { ok: false, message: "No SSO is configured for that email domain. Please use email + password instead." };
  }
  const isSsoUrl = body.ssoLoginUrl.includes(SSO_SAML_LOGIN_PREFIX) || /\/api\/sso\//.test(body.ssoLoginUrl);
  if (!isSsoUrl) return { ok: false, message: "SSO discovery returned an unexpected URL." };
  const absoluteTarget = /^https?:\/\//.test(body.ssoLoginUrl) ? body.ssoLoginUrl : apiUrl(body.ssoLoginUrl);
  const target = returnTo
    ? `${absoluteTarget}${absoluteTarget.includes("?") ? "&" : "?"}returnTo=${encodeURIComponent(returnTo)}`
    : absoluteTarget;
  try {
    await Linking.openURL(target);
    return { ok: true, message: "" };
  } catch {
    return { ok: false, message: "Could not open the SSO sign-in page on this device." };
  }
}
