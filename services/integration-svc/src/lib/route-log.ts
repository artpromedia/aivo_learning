/**
 * The integration-svc route log (P1 review, "Dead logs").
 *
 * integration-svc builds Fastify with `logger: false`, so `req.log`, `request.log`
 * and `app.log` are Fastify's no-op logger in every deployed pod: a line
 * written there is never seen. Route and job lines are written here instead,
 * through the @aivo/observability logger, which redacts keys naming a token,
 * secret or recipient address and reduces a thrown value to its class,
 * SQLSTATE and constraint (`sanitize`), so `{ err }` never carries a
 * query's parameters. Pass the caught value as `err` (not `err.message` or
 * `String(err)`, which keep a driver message that can quote the input), and
 * log ids, never an address, a token, a query string or text a user typed.
 *
 * `scripts/ci/check-log-pii.mjs` refuses `req.log` / `request.log` /
 * `app.log` in a service built with `logger: false`.
 *
 * `logger` is swappable so tests can capture the lines.
 */
import { createLogger, type Logger } from "@aivo/observability";

export const integrationRouteLog: { logger: Logger } = {
  logger: createLogger("integration-svc.routes"),
};

/**
 * A caller-supplied URL as it may be logged: scheme, host and path, never
 * the query string or fragment (a launch target or issuer can carry ids or
 * a token there). "invalid" when it does not parse.
 */
export function loggableUrl(value: unknown): string {
  if (typeof value !== "string") return "invalid";
  try {
    const u = new URL(value);
    return `${u.protocol}//${u.host}${u.pathname}`.slice(0, 300);
  } catch {
    return "invalid";
  }
}

/** A caller-supplied identifier (client id) as it may be logged: an id-shaped value, else "invalid". */
export function loggableId(value: unknown): string {
  return typeof value === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(value) ? value : "invalid";
}
