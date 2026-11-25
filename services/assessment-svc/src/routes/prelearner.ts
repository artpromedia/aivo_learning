import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { verifyJWT } from "@aivo/security";
import { PrelearnerError } from "@aivo/prelearner/domain";
import { emitAssessmentAudit } from "../lib/audit.js";
import { GuardianConsentNotEffectiveError } from "../services/baseline-run-state.js";
import { registerPreparationReadyAudience } from "../services/prelearner-ready-event.js";
import {
  DraftConflict,
  draftOperation,
  runCommand,
} from "../services/prelearner-store.js";
import {
  object,
  preparationPorts,
  type Actor,
  type PreparationPorts,
} from "../services/prelearner-authority.js";
import { assessmentRouteLog } from "../lib/route-log.js";

const MUTATING_PRELEARNER_OPS = new Set([
  "request",
  "modify",
  "consent",
  "decline",
  "submit",
  "reopen",
  "followUp",
  "start",
]);

function extractAuditTarget(args: unknown[]): { learnerId: string; resourceId: string | null } {
  const first = args[0];
  if (object(first)) {
    const learnerId = typeof first.learnerId === "string" ? first.learnerId : "unknown";
    const resourceId =
      typeof first.requestId === "string"
        ? first.requestId
        : typeof first.cycleId === "string"
          ? first.cycleId
          : null;
    return { learnerId, resourceId };
  }
  return { learnerId: typeof first === "string" ? first : "unknown", resourceId: null };
}

async function claims(req: FastifyRequest): Promise<Actor | null> {
  const header = req.headers.authorization;
  if (!header) return null;
  if (!header.startsWith("Bearer "))
    throw new PrelearnerError("unauthenticated", "Sign in to continue.");
  try {
    const user = await verifyJWT(header.slice(7));
    if (!user.sub || !user.tenantId || !user.role) throw Error();
    return { sub: user.sub, tenantId: user.tenantId, role: user.role };
  } catch {
    throw new PrelearnerError("unauthenticated", "Sign in to continue.");
  }
}
async function execute(
  reply: FastifyReply,
  capability: string,
  fn: () => Promise<unknown>,
) {
  reply.header("Cache-Control", "private, no-store");
  try {
    const result = await fn();
    return result === undefined ? reply.code(204).send() : reply.send(result);
  } catch (e) {
    if (e instanceof DraftConflict)
      return reply.code(409).send({ code: "conflict", current: e.current });
    if (e instanceof GuardianConsentNotEffectiveError)
      return reply
        .code(403)
        .send({ code: "forbidden", message: "Collection is paused." });
    if (e instanceof PrelearnerError) {
      const statuses = {
        unauthenticated: 401,
        forbidden: 403,
        invalid: 400,
        conflict: 409,
        unavailable: 501,
        offline: 503,
      };
      return reply
        .code(statuses[e.code])
        .send({ code: e.code, message: e.message, capability });
    }
    assessmentRouteLog.logger.error(
      { capability, errorType: e instanceof Error ? e.name : "unknown" },
      "prelearner_operation_unavailable",
    );
    return reply
      .code(503)
      .send({
        code: "unavailable",
        message: "Preparation is temporarily unavailable.",
        capability,
      });
  }
}
export function registerPrelearnerRoutes(
  app: FastifyInstance,
  ports: PreparationPorts = preparationPorts,
) {
  registerPreparationReadyAudience(app, ports);
  const db = (app as any).db;
  app.post(
    "/api/prelearner/command",
    { bodyLimit: 160_000 },
    async (req, reply) => {
      const body = req.body;
      return execute(
        reply,
        object(body) && typeof body.op === "string" ? body.op : "command",
        async () => {
          if (
            !object(body) ||
            typeof body.op !== "string" ||
            !Array.isArray(body.args) ||
            body.args.length > 5
          )
            throw new PrelearnerError("invalid", "Invalid request.");
          const actor = await claims(req);
          if (!actor && body.op !== "inspectLink")
            throw new PrelearnerError(
              "unauthenticated",
              "Sign in to continue.",
            );
          const { op, args } = body;
          const result = await db.transaction((tx: any) =>
            runCommand(tx, actor, op, args, ports),
          );
          if (actor && MUTATING_PRELEARNER_OPS.has(op)) {
            (req as any).auth = actor;
            const target = extractAuditTarget(args);
            await emitAssessmentAudit({
              db,
              request: req,
              eventType: "PRELEARNER_COMMAND_EXECUTED",
              tenantId: actor.tenantId,
              learnerId: target.learnerId,
              resourceId: target.resourceId,
              resourceType: "prelearner",
              details: { op },
            });
          }
          return result;
        },
      );
    },
  );
  app.route({
    method: ["GET", "PUT"],
    url: "/api/prelearner/requests/:requestId/draft",
    bodyLimit: 260_000,
    handler: async (req, reply) =>
      execute(reply, "draft", async () => {
        const actor = await claims(req);
        if (!actor)
          throw new PrelearnerError("unauthenticated", "Sign in to continue.");
        const input = req.method === "PUT" ? req.body : undefined;
        const revision = Number(
          object(input) && object(input.scope)
            ? input.scope.revision
            : (req.query as { revision?: unknown }).revision,
        );
        if (!Number.isSafeInteger(revision) || revision < 1)
          throw new PrelearnerError(
            "invalid",
            "A valid request revision is required.",
          );
        const requestId = (req.params as { requestId: string }).requestId;
        const result = await db.transaction((tx: any) =>
          draftOperation(
            tx,
            actor,
            requestId,
            revision,
            input,
            ports,
            req.query,
          ),
        );
        if (req.method === "PUT") {
          (req as any).auth = actor;
          const learnerId =
            object(input) && object(input.scope) && typeof input.scope.learnerId === "string"
              ? input.scope.learnerId
              : "unknown";
          await emitAssessmentAudit({
            db,
            request: req,
            eventType: "PRELEARNER_DRAFT_SAVED",
            tenantId: actor.tenantId,
            learnerId,
            resourceId: requestId,
            resourceType: "prelearner_draft",
            details: { revision },
          });
        }
        return result;
      }),
  });
}
