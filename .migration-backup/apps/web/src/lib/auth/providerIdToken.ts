/**
 * Client-side provider ID-token acquisition for account linking (PR3-P1-06).
 *
 * Each provider yields a verifiable OIDC id_token the identity-svc link
 * endpoint validates server-side (issuer/audience/signature). Loading is
 * script-tag based (Google GIS, Apple JS) or dynamic-import (MSAL) so the
 * app bundle carries no provider SDK weight until a user actually links.
 * Every failure path returns a typed error — nothing fabricates a token.
 */
"use client";

export type LinkableProvider = "google" | "microsoft" | "apple";

export type IdTokenResult = { ok: true; idToken: string } | { ok: false; error: string };

function loadScript(src: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.getElementById(id)) return resolve();
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.id = id;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(el);
  });
}

async function googleIdToken(): Promise<IdTokenResult> {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  if (!clientId) return { ok: false, error: "Google sign-in is not configured (NEXT_PUBLIC_GOOGLE_CLIENT_ID)." };
  try {
    await loadScript("https://accounts.google.com/gsi/client", "gsi-client");
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const gis = (window as any).google?.accounts?.id;
  if (!gis) return { ok: false, error: "Google Identity Services did not initialize." };
  return new Promise<IdTokenResult>((resolve) => {
    let settled = false;
    const finish = (r: IdTokenResult) => {
      if (!settled) {
        settled = true;
        resolve(r);
      }
    };
    gis.initialize({
      client_id: clientId,
      callback: (resp: { credential?: string }) =>
        finish(resp.credential ? { ok: true, idToken: resp.credential } : { ok: false, error: "Google returned no credential." }),
    });
    gis.prompt((notification: { isNotDisplayed?: () => boolean; isSkippedMoment?: () => boolean }) => {
      if (notification?.isNotDisplayed?.() || notification?.isSkippedMoment?.()) {
        finish({ ok: false, error: "Google sign-in prompt was dismissed or blocked." });
      }
    });
    setTimeout(() => finish({ ok: false, error: "Google sign-in timed out." }), 60_000);
  });
}

async function appleIdToken(): Promise<IdTokenResult> {
  const clientId = process.env.NEXT_PUBLIC_APPLE_CLIENT_ID;
  if (!clientId) return { ok: false, error: "Apple sign-in is not configured (NEXT_PUBLIC_APPLE_CLIENT_ID)." };
  try {
    await loadScript(
      "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js",
      "appleid-auth",
    );
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const AppleID = (window as any).AppleID;
  if (!AppleID?.auth) return { ok: false, error: "Apple JS did not initialize." };
  try {
    AppleID.auth.init({
      clientId,
      scope: "name email",
      redirectURI: `${window.location.origin}/api/auth/apple/callback`,
      usePopup: true,
    });
    const res = await AppleID.auth.signIn();
    const idToken = res?.authorization?.id_token;
    return idToken ? { ok: true, idToken } : { ok: false, error: "Apple returned no identity token." };
  } catch (e) {
    return { ok: false, error: (e as Error)?.message ?? "Apple sign-in was cancelled." };
  }
}

async function microsoftIdToken(): Promise<IdTokenResult> {
  const clientId = process.env.NEXT_PUBLIC_MICROSOFT_CLIENT_ID;
  if (!clientId) return { ok: false, error: "Microsoft sign-in is not configured (NEXT_PUBLIC_MICROSOFT_CLIENT_ID)." };
  let msal: typeof import("@azure/msal-browser");
  try {
    msal = await import("@azure/msal-browser");
  } catch {
    return { ok: false, error: "Microsoft sign-in library is unavailable." };
  }
  try {
    const app = new msal.PublicClientApplication({
      auth: { clientId, authority: "https://login.microsoftonline.com/common" },
    });
    await app.initialize();
    const result = await app.loginPopup({ scopes: ["openid", "email", "profile"], prompt: "select_account" });
    return result.idToken ? { ok: true, idToken: result.idToken } : { ok: false, error: "Microsoft returned no identity token." };
  } catch (e) {
    return { ok: false, error: (e as Error)?.message ?? "Microsoft sign-in was cancelled." };
  }
}

export async function getProviderIdToken(provider: LinkableProvider): Promise<IdTokenResult> {
  if (provider === "google") return googleIdToken();
  if (provider === "apple") return appleIdToken();
  return microsoftIdToken();
}
