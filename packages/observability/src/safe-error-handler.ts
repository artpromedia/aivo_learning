/**
 * Fastify error handler that never echoes a server error's message.
 *
 * A database driver error's message is the failed statement WITH its bound
 * parameters (IEP narrative text, learner ids, serialized run state), and
 * Fastify's default handler returns `message` for every status. For status
 * >= 500 this handler answers `{ error: "internal_error", ref }`, where `ref`
 * is the request id the observability plugin returns in `x-request-id`, and
 * logs the full error server-side. Client errors (validation, typed 4xx
 * refusals) keep their message.
 *
 * Register it before any route: Fastify binds a route to the error handler
 * in effect when the route is declared.
 */
import { STATUS_CODES } from "node:http";
import type { Logger } from "./index.js";
import { requestLogPath } from "./fastify-plugin.js";

export interface SafeErrorHandlerOptions {
  /**
   * Body for a 4xx error. Defaults to Fastify's own default shape
   * `{ statusCode, code?, error, message }` so existing clients see no change.
   */
  clientErrorBody?: (err: any, statusCode: number) => unknown;
  /**
   * Hook for typed refusals a service maps itself (for example a designed 503
   * body). Return true when it has sent the reply.
   */
  intercept?: (err: any, req: any, reply: any) => boolean;
}

export const INTERNAL_ERROR_BODY_ERROR = "internal_error";

function statusOf(err: any): number {
  const raw = Number(err?.statusCode ?? err?.status);
  return Number.isInteger(raw) && raw >= 400 && raw <= 599 ? raw : 500;
}

function defaultClientErrorBody(err: any, statusCode: number) {
  return {
    statusCode,
    ...(typeof err?.code === "string" ? { code: err.code } : {}),
    error: STATUS_CODES[statusCode] ?? "Error",
    message: typeof err?.message === "string" ? err.message : "",
  };
}

export function registerSafeErrorHandler(app: any, logger: Logger, options: SafeErrorHandlerOptions = {}): void {
  app.setErrorHandler((err: any, req: any, reply: any) => {
    if (options.intercept?.(err, req, reply)) return;
    const statusCode = statusOf(err);
    const ref: string = req?.requestId ?? req?.id ?? "";
    if (err?.headers && typeof err.headers === "object") reply.headers(err.headers);

    if (statusCode >= 500) {
      logger.error("request_error", {
        method: req?.method ?? "UNKNOWN",
        path: requestLogPath(req ?? {}),
        status_code: statusCode,
        request_id: ref,
        err_name: err?.name,
        err_code: err?.code,
        err_message: err?.message,
        err_cause: err?.cause?.message,
        cause_code: err?.cause?.code,
        stack: err?.stack,
      });
      return reply.status(statusCode).send({ error: INTERNAL_ERROR_BODY_ERROR, ref });
    }

    const body = (options.clientErrorBody ?? defaultClientErrorBody)(err, statusCode);
    return reply.status(statusCode).send(body);
  });
}
