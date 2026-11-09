import test from "node:test";
import assert from "node:assert/strict";

import { setSurfaceCookie } from "../src/lib/surface-cookie.js";

/**
 * The surface cookie is post-login ROUTING sugar. Its signing helper throws
 * in production when SURFACE_COOKIE_SECRET/JWT_SECRET are unset — that throw
 * must never escape setSurfaceCookie, because the call sits at the tail of
 * every successful password/MFA/SSO completion and an unprovisioned routing
 * secret was 500-ing all admin logins at the finish line.
 */
test("setSurfaceCookie never throws when the signing secret is unprovisioned in production", async () => {
  const savedNodeEnv = process.env.NODE_ENV;
  const savedSurface = process.env.SURFACE_COOKIE_SECRET;
  const savedJwt = process.env.JWT_SECRET;
  process.env.NODE_ENV = "production";
  delete process.env.SURFACE_COOKIE_SECRET;
  delete process.env.JWT_SECRET;

  const cookies: string[] = [];
  const reply = {
    setCookie: (name: string) => {
      cookies.push(name);
    },
  } as never;

  try {
    await setSurfaceCookie(reply, "SUPPORT"); // must resolve, not reject
    assert.deepEqual(cookies, [], "no cookie may be set when signing fails");
  } finally {
    process.env.NODE_ENV = savedNodeEnv;
    if (savedSurface === undefined) delete process.env.SURFACE_COOKIE_SECRET;
    else process.env.SURFACE_COOKIE_SECRET = savedSurface;
    if (savedJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = savedJwt;
  }
});

test("setSurfaceCookie sets the cookie when a secret is provisioned", async () => {
  const savedSurface = process.env.SURFACE_COOKIE_SECRET;
  process.env.SURFACE_COOKIE_SECRET = "unit-test-surface-secret";

  const cookies: Array<{ name: string; value: string }> = [];
  const reply = {
    setCookie: (name: string, value: string) => {
      cookies.push({ name, value });
    },
  } as never;

  try {
    await setSurfaceCookie(reply, "SUPPORT");
    assert.equal(cookies.length, 1);
    assert.ok(cookies[0].value.length > 0);
  } finally {
    if (savedSurface === undefined) delete process.env.SURFACE_COOKIE_SECRET;
    else process.env.SURFACE_COOKIE_SECRET = savedSurface;
  }
});
