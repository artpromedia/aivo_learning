/**
 * The status-page-svc route log (P1 review, "Dead logs").
 *
 * status-page-svc builds Fastify with `logger: false` (src/index.ts), so `req.log`,
 * `request.log` and `app.log` are Fastify's no-op logger in every deployed
 * pod: a line written there is never seen. Route and job lines are written
 * here instead, through the @aivo/observability logger, which redacts keys
 * naming a token, secret or recipient address and reduces a thrown value to
 * its class, SQLSTATE and constraint (`sanitize`), so `{ err }` never
 * carries a query's parameters. Log ids, never an address: where an address
 * identifies the event, log `emailHash: emailLogHash(address)`.
 *
 * `scripts/ci/check-log-pii.mjs` refuses `req.log` / `request.log` /
 * `app.log` in a service built with `logger: false`.
 *
 * `logger` is swappable so tests can capture the lines.
 */
import { createLogger, type Logger } from "@aivo/observability";

export const statusPageRouteLog: { logger: Logger } = {
  logger: createLogger("status-page-svc.routes"),
};
