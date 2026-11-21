/**
 * Homework Helper gate for homework-svc.
 *
 * homework-svc starts companion (classwork) and practice sessions, takes
 * answers, and reads uploads. Until now it checked WHO may act for a learner
 * and never WHETHER that learner's plan includes Homework Helper or has any
 * of its monthly allowance left. Every route that starts or continues that
 * help now goes through the shared gate in @aivo/entitlement-runtime, the
 * same one tutor-svc uses, so both services refuse, charge and fail alike:
 *
 *   create / resume a session   checked, then the meter is opened
 *   upload, extract             checked (read-only); recognition is never charged
 *   step, answer, focus-check   the active interval since the last action is charged
 *   complete                    the tail is charged and the meter closed
 *
 * If the meter cannot be reached the route answers a retryable 503 rather
 * than serving a limited learner unmetered. Completion is never blocked.
 *
 * Service-to-service callers (a verified service identity) are not gated:
 * the gate is about a family's plan, and the calling service has already
 * made that decision for the person it acts for.
 */

import type { FastifyReply, FastifyRequest } from "fastify";
import {
  createHomeworkHelperGate,
  permissiveHomeworkHelperGate,
  type HomeworkHelperGate,
  type HomeworkHelperGateResult,
  type HomeworkHelperUsageView,
} from "@aivo/entitlement-runtime";
import { createLogger } from "@aivo/observability";
import { readClaims } from "./learner-access.js";

export { permissiveHomeworkHelperGate };
export type { HomeworkHelperGate, HomeworkHelperUsageView };

const log = createLogger("homework-svc.homework-helper");

/**
 * The gate a service instance uses. With a database it is the real one. An
 * instance with no database cannot resolve a plan at all; it is refused in
 * production (server.ts) and its learner-access check already answers 503,
 * so the permissive gate there changes nothing a caller can reach.
 */
export function homeworkHelperGateFor(db: any | null | undefined): HomeworkHelperGate {
  if (!db) return permissiveHomeworkHelperGate;
  return createHomeworkHelperGate({
    onError: (message, fields) => log.error(message, fields),
  });
}

/** A verified service identity acting on a learner's behalf. */
export function isServiceCaller(request: FastifyRequest): boolean {
  return Boolean(readClaims(request).serviceName);
}

/**
 * Apply a gate result: on a refusal, send it (with `extra` merged in) and
 * return `null`; otherwise return the usage view (or `undefined` when the
 * learner is not metered) for the route to include in its response.
 */
export function applyHomeworkHelperGate(
  reply: FastifyReply,
  result: HomeworkHelperGateResult,
  extra: Record<string, unknown> = {},
): { usage: HomeworkHelperUsageView | undefined; exhausted: boolean } | null {
  if (result.kind === "refused") {
    reply.code(result.refusal.status).send({ ...result.refusal.body, ...extra });
    return null;
  }
  return { usage: result.usage ?? undefined, exhausted: result.exhausted === true };
}
