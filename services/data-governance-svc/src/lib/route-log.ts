/**
 * The data-governance-svc route log (P1 review, "Dead logs").
 *
 * data-governance-svc builds Fastify with `logger: false`, so `req.log`, `request.log`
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

export const dataGovernanceRouteLog: { logger: Logger } = {
  logger: createLogger("data-governance-svc.routes"),
};
