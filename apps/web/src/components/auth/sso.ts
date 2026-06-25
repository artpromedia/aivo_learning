/**
 * SSO initiation helper for the web sign-in surfaces. Calls identity-svc's
 * "/api/auth/discover" (via the BFF) to resolve an email-domain to its SAML / OIDC
 * login URL, then redirects the browser there via window.location to the
 * returned /api/sso/saml/.../login URL. Falls back to a typed error message
 * so the form can surface "No SSO configured for that domain".
 */
export interface SsoStartResult { ok: boolean; message: string }

// Identity-svc routes consumed here (proxied through /api/bff/identity):
const DISCOVER_PATH = "/api/auth/discover";
const SSO_SAML_LOGIN_PREFIX = "/api/sso/saml/"; // followed by /:slug/login

export async function startSsoForEmail(email: string, returnTo?: string): Promise<SsoStartResult> {
  if (!email) return { ok: false, message: "Enter your work email to continue with SSO." };
  try {
    const res = await fetch(`/api/bff/identity${DISCOVER_PATH}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      return { ok: false, message: "SSO discovery failed. Please try again." };
    }
    const body = (await res.json()) as
      | { mode: "sso"; ssoLoginUrl?: string }
      | { mode: "password" }
      | { mode: string };
    if (body.mode !== "sso" || !("ssoLoginUrl" in body) || !body.ssoLoginUrl) {
      return { ok: false, message: "No SSO is configured for that email domain. Please use email + password instead." };
    }
    const isSsoUrl = body.ssoLoginUrl.includes(SSO_SAML_LOGIN_PREFIX) || /\/api\/sso\//.test(body.ssoLoginUrl);
    if (!isSsoUrl) {
      return { ok: false, message: "SSO discovery returned an unexpected URL." };
    }
    const target = returnTo
      ? `${body.ssoLoginUrl}${body.ssoLoginUrl.includes("?") ? "&" : "?"}returnTo=${encodeURIComponent(returnTo)}`
      : body.ssoLoginUrl;
    window.location.assign(target);
    return { ok: true, message: "" };
  } catch {
    return { ok: false, message: "Could not reach the SSO service. Please try again." };
  }
}
