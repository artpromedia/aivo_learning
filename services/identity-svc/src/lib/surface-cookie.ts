/**
 * Identity-svc wrapper around the shared @aivo/security surface-cookie
 * helpers. The underlying HMAC logic is shared with the web edge middleware
 * (apps/web/src/middleware.ts) so both sides agree on the wire format.
 *
 * Exposed: setSurfaceCookie / clearSurfaceCookie convenience helpers that
 * speak fastify's reply cookie API. Re-exports the cookie name and the
 * pure sign/verify helpers for unit tests and other call-sites.
 */
import type { FastifyReply } from "fastify";
import { createLogger } from "@aivo/observability";
import { SURFACE_COOKIE_NAME, signSurfaceCookieValue } from "@aivo/security";

export {
  SURFACE_COOKIE_NAME,
  signSurfaceCookieValue,
  verifySurfaceCookieValue,
  getSurfaceSecret,
} from "@aivo/security";

const logger = createLogger("identity-svc:surface-cookie");

const TTL_SECONDS = 30 * 24 * 60 * 60;

export async function setSurfaceCookie(reply: FastifyReply, role: string): Promise<void> {
  // The surface cookie only routes a browser to the right host after login.
  // It must never be able to FAIL the login itself: signSurfaceCookieValue
  // throws in production when SURFACE_COOKIE_SECRET (or JWT_SECRET) is not
  // provisioned, and this call sits at the tail of every successful
  // password/MFA/SSO completion — an unprovisioned routing secret was
  // 500-ing authentication for every operator at the finish line. Sign
  // best-effort; on failure log loudly and skip the cookie so the session
  // still lands and surface routing falls back to defaults.
  let value: string;
  try {
    value = await signSurfaceCookieValue(role, TTL_SECONDS);
  } catch (err) {
    logger.error(
      { err: err instanceof Error ? err.message : String(err) },
      "surface cookie skipped — signing failed (is SURFACE_COOKIE_SECRET provisioned?)",
    );
    return;
  }
  reply.setCookie(SURFACE_COOKIE_NAME, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: TTL_SECONDS,
  });
}

export function clearSurfaceCookie(reply: FastifyReply): void {
  reply.clearCookie(SURFACE_COOKIE_NAME, { path: "/" });
}
