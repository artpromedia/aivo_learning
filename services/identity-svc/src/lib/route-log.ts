/**
 * The identity-svc route log for lines that must reach the deployed log
 * stream (X19 review).
 *
 * identity-svc builds Fastify with `logger: false` (src/index.ts), so
 * `req.log` / `request.log` are Fastify's no-op logger in every deployed
 * pod: a line written there exists only in a test that builds Fastify with a
 * logger. Every route line is written here instead (the X19 lines first;
 * since the P1 review every former req.log / request.log / app.log line),
 * through the @aivo/observability logger, which also redacts any key that
 * names a token, secret or recipient address and reduces a thrown value to
 * its class, SQLSTATE and constraint (`sanitize`). scripts/ci/check-log-pii.mjs
 * refuses a new req.log / request.log / app.log in this service.
 *
 * Field names: a key containing "token" or "key" is redacted by that
 * logger, so a token row's id is logged as `resetRecordId` /
 * `verificationRecordId`. Prefer `errorCode(err)` to an Error object: since
 * the P1 review sanitize() strips a Drizzle query error's parameters, but
 * the code alone is all an operator needs.
 *
 * `logger` is swappable so tests can capture the lines.
 */
import { createLogger, type Logger } from "@aivo/observability";

export const identityRouteLog: { logger: Logger } = {
  logger: createLogger("identity-svc.routes"),
};

/** A log-safe description of a thrown value: its code or class name, never its message. */
export function errorCode(err: unknown): string {
  const safe = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_.-]{1,64}$/.test(v);
  const e = err as { code?: unknown; name?: unknown; cause?: { code?: unknown } } | null;
  // A Drizzle query error has no code of its own; the driver's SQLSTATE is on its cause.
  for (const v of [e?.code, e?.cause?.code, e?.name]) if (safe(v)) return v as string;
  return "unknown_error";
}
