/**
 * Web SSO initiation helper — calls identity-svc /api/auth/discover via the BFF and
 * window.location.assign()s the returned SAML/OIDC login URL. Replaces the demo
 * signInWithRole path the SSO buttons used to fall back to.
 *
 * Tests assert the discovery contract (which the audit cares about). The
 * actual window.location redirect is exercised at integration level — node
 * env here means we stub a no-op window so the helper's redirect call is safe.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

beforeEach(() => {
  vi.restoreAllMocks();
  // Node env: shim a minimal window for the helper's redirect call.
  (globalThis as unknown as { window?: unknown }).window = { location: { assign: vi.fn(), href: "http://localhost/" } } as unknown as Window;
});
afterEach(() => {
  vi.restoreAllMocks();
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe("startSsoForEmail", () => {
  it("rejects an empty email up-front (no fetch)", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { startSsoForEmail } = await import("@/components/auth/sso");
    const r = await startSsoForEmail("");
    expect(r.ok).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it("calls /api/auth/discover (via BFF) and follows ssoLoginUrl on a match", async () => {
    const assign = vi.fn();
    (globalThis as unknown as { window: { location: { assign: typeof assign } } }).window = { location: { assign } };
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ mode: "sso", ssoLoginUrl: "/api/sso/saml/acme/login", requireSso: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const { startSsoForEmail } = await import("@/components/auth/sso");
    const r = await startSsoForEmail("admin@acme.edu");
    expect(r.ok).toBe(true);
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/bff/identity/api/auth/discover",
      expect.objectContaining({ method: "POST" }),
    );
    expect(assign).toHaveBeenCalledWith("/api/sso/saml/acme/login");
  });
  it("returns an error when discovery returns mode: password (no SSO for this domain)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ mode: "password" }), { status: 200 }),
    ));
    const { startSsoForEmail } = await import("@/components/auth/sso");
    const r = await startSsoForEmail("user@gmail.com");
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/no SSO/i);
  });
  it("returns an error on a network failure (does not silently redirect)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));
    const { startSsoForEmail } = await import("@/components/auth/sso");
    const r = await startSsoForEmail("admin@acme.edu");
    expect(r.ok).toBe(false);
  });
  it("appends returnTo to the SSO login URL when supplied", async () => {
    const assign = vi.fn();
    (globalThis as unknown as { window: { location: { assign: typeof assign } } }).window = { location: { assign } };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ mode: "sso", ssoLoginUrl: "/api/sso/saml/acme/login" }), { status: 200 }),
    ));
    const { startSsoForEmail } = await import("@/components/auth/sso");
    await startSsoForEmail("admin@acme.edu", "/parent/home");
    expect(assign).toHaveBeenCalledWith("/api/sso/saml/acme/login?returnTo=%2Fparent%2Fhome");
  });
});
