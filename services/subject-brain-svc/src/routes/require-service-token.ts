/**
 * Peer-service auth guard for subject-brain-svc.
 *
 * subject-brain is a service-to-service surface (tutor-svc, learning-svc
 * call it to build per-learner subject context). `server.ts` already
 * registers `registerEnterpriseAuthHook` on the whole app — that hook
 * resolves a presented `x-service-token` via `@aivo/security`'s
 * `resolveServiceIdentity` (timing-safe, multi-candidate secret comparison,
 * `x-internal-service` + `x-aivo-audience` verification) into a first-class
 * `request.enterpriseContext` with `actorRole: "service"`, exactly as
 * recommendation-svc's guard already documents and relies on
 * (services/recommendation-svc/src/routes/require-service-token.ts).
 *
 * This guard used to re-implement its OWN single-string `x-service-token`
 * comparison here, independent of that hook. That was a real defect, not
 * just duplication: `resolveServiceIdentity` REJECTS a presented token that
 * lacks `x-internal-service` (reason `service_name_missing`) — so the
 * global hook already 401s ("Invalid service credential") before this
 * preHandler ever runs, on ANY caller shaped to satisfy the (looser) local
 * check alone. The two gates disagreed about what a valid caller looks
 * like, which made "send the token" caller fixes silently insufficient.
 * Delegating to the already-resolved `enterpriseContext` removes the
 * disagreement — there is exactly one service-identity seam now, the
 * platform-standard one.
 *
 * This does NOT by itself fix the callers that send no `x-service-token` at
 * all (tutor-svc, learning-svc — see the workstream report for file:line);
 * it fixes subject-brain-svc's side so that a caller sending the correct
 * headers (`x-service-token` + `x-internal-service`, e.g. via
 * `@aivo/security`'s `callInternalService`/`internalServiceHeaders`) is
 * actually accepted, consistently, by both gates.
 */
import type { FastifyReply, FastifyRequest } from "fastify";

export async function requireServiceToken(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const ctx = req.enterpriseContext;
  if (ctx?.actorRole === "service") return;
  return reply.code(401).send({ error: "service identity required" });
}
