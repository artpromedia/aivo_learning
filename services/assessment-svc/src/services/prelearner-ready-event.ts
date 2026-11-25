import { createHash, createHmac } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { enqueueAdaptiveEvent } from "@aivo/db";
import { BASELINE_READINESS_DECISION_CODES } from "@aivo/events";
import { matchesInternalServiceToken } from "@aivo/security";
import {
  canStart,
  PrelearnerError,
  receiptMatches,
  type Board,
  type RequestRow,
  type Scope,
} from "@aivo/prelearner/domain";
import {
  accountActive,
  childFor,
  eligibleFor,
  object,
  uuid,
  type PreparationPorts,
} from "./prelearner-authority.js";
import {
  hasActiveGuardianConsent,
  loadBaselineReadiness,
} from "./baseline-readiness.js";
import { assessmentRouteLog } from "../lib/route-log.js";

const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export async function enqueuePreparationReadyCheck(
  tx: any,
  scope: Scope,
  mutationKey: string,
) {
  await enqueueAdaptiveEvent(tx, {
    tenantId: scope.tenantId,
    learnerId: scope.learnerId,
    eventType: "baseline.readiness_changed",
    aggregateType: "baseline_readiness",
    aggregateId: scope.cycleId,
    sourceService: "assessment-svc",
    payload: { canStart: true, preparationScope: scope },
    audience: "comms-svc",
    targetPath: "/api/comms/internal/baseline-readiness-event",
    idempotencyKey:
      "preparation-ready:" +
      digest(JSON.stringify([scope.cycleId, mutationKey])),
  });
}

type NoticeKind = "ready" | "needs_decision" | "evidence_confirmed";
interface Recipient {
  userId: string;
  kind: "coordinator" | "respondent" | "learner";
  link: string;
  guardianEmail: boolean;
}
interface Input {
  tenantId: string;
  learnerId: string;
  eventKey: string;
  kind: NoticeKind;
  scope?: Scope;
}
function valid(body: unknown): body is Input {
  if (
    !object(body) ||
    !uuid(body.tenantId) ||
    !uuid(body.learnerId) ||
    typeof body.eventKey !== "string" ||
    !body.eventKey.length ||
    body.eventKey.length > 512 ||
    !["ready", "needs_decision", "evidence_confirmed"].includes(
      String(body.kind),
    )
  )
    return false;
  const s = body.scope;
  return (
    s === undefined ||
    (object(s) &&
      s.tenantId === body.tenantId &&
      s.learnerId === body.learnerId &&
      uuid(s.cycleId) &&
      ["family", "district"].includes(String(s.source)) &&
      body.kind === "ready")
  );
}
const prepPath = (id: string, s: Scope["source"]) =>
  "/discovery-preparation/" + encodeURIComponent(id) + "?source=" + s;

export async function resolvePreparationNoticeAudience(
  tx: any,
  input: Input,
  key: string,
  ports: PreparationPorts,
): Promise<Recipient[]> {
  const { cycle, rows, boardFor, preparationStart } = await import(
    "./prelearner-store.js"
  );
  const child = await childFor(tx, input.learnerId);
  if (
    child.tenantId !== input.tenantId ||
    !(await hasActiveGuardianConsent(tx, child))
  )
    return [];
  // Notifications may be read on a shared device. A linked but deactivated account
  // cannot receive an inbox entry or an external message.
  const childAccount =
    child.userId && (await accountActive(tx, child.userId, false))
      ? child.userId
      : null;
  if (!input.scope) {
    // An old per-child event cannot say which sponsor was ready. Suppress it once a scoped round exists.
    const active = await rows(
      tx,
      sql`SELECT id FROM prelearner_cycles WHERE tenant_id=${child.tenantId} AND learner_id=${child.id} AND archived_at IS NULL LIMIT 1`,
    );
    if (active.length) return [];
    const { readiness } = await loadBaselineReadiness(tx, {
      learnerId: child.id,
    });
    const parentAccount =
      child.parentId &&
      (await eligibleFor(tx, child, child.parentId, "primary", "family", ports))
        ? child.parentId
        : null;
    return legacyReadyRecipients(
      { ...child, parentId: parentAccount, userId: childAccount },
      input.kind,
      readiness.canStart,
      readiness.blockers.map((b) => b.code),
    );
  }
  const s = input.scope,
    c = await cycle(tx, s);
  if (c.started_at) return [];
  await preparationStart(tx, child, s, false, undefined, ports); // Recheck current required grades, collection and additional policy.
  const board = await boardFor(tx, c, child, ports, true, true);
  return selectScopedReadyRecipients(
    board,
    childAccount,
    (r) => eligibleFor(tx, child, r.respondentId, r.role, s.source, ports),
    async (r) => {
      // Replays derive the same version-bound receipt token without extending its expiry.
      const token = createHmac("sha256", key)
        .update(
          JSON.stringify([
            "ready-receipt",
            input.eventKey,
            r.requestId,
            r.revision,
            r.linkVersion,
          ]),
        )
        .digest("base64url");
      await tx.execute(
        sql`INSERT INTO prelearner_links(token_hash,request_id,link_version,expires_at) VALUES(${digest(token)},${r.requestId},${r.linkVersion},now()+interval '7 days') ON CONFLICT(token_hash) DO NOTHING`,
      );
      return "/assessment-request/" + token;
    },
  );
}

/** Current, eligible members with this round's exact receipt; never use the history of submitters. */
export function legacyReadyRecipients(
  child: { id: string; parentId: string | null; userId: string | null },
  kind: NoticeKind,
  ready: boolean,
  blockers: readonly string[],
): Recipient[] {
  if (kind === "ready" && !ready) return [];
  if (
    kind === "needs_decision" &&
    !blockers.some((b) =>
      BASELINE_READINESS_DECISION_CODES.some((c) => c === b),
    )
  )
    return [];
  const audience: Recipient[] = [];
  if (child.parentId)
    audience.push({
      userId: child.parentId,
      kind: "coordinator",
      guardianEmail: true,
      link: "/parent/learners/" + encodeURIComponent(child.id) + "/readiness",
    });
  if (kind === "ready" && child.userId && child.userId !== child.parentId)
    audience.push({
      userId: child.userId,
      kind: "learner",
      guardianEmail: false,
      link: "/learner/baseline",
    });
  return audience;
}
export async function selectScopedReadyRecipients(
  board: Board,
  childAccount: string | null,
  eligible: (r: RequestRow) => Promise<boolean>,
  receiptLink: (r: RequestRow) => Promise<string>,
): Promise<Recipient[]> {
  if (!canStart(board)) return [];
  const owner = board.requests.find((r) => r.self);
  if (!owner || owner.accessLost || !(await eligible(owner))) return [];
  const audience: Recipient[] = [
    {
      kind: "coordinator",
      userId: owner.respondentId,
      link: prepPath(board.learnerId, board.source),
      guardianEmail: board.source === "family",
    },
  ];
  for (const r of board.requests) {
    if (
      r.self ||
      r.accessLost ||
      r.status !== "submitted" ||
      !receiptMatches(r, r.receipt) ||
      !(await eligible(r))
    )
      continue;
    audience.push({
      kind: "respondent",
      userId: r.respondentId,
      guardianEmail: false,
      link: await receiptLink(r),
    });
  }
  if (childAccount && !audience.some((r) => r.userId === childAccount))
    audience.push({
      kind: "learner",
      userId: childAccount,
      guardianEmail: false,
      link: prepPath(childAccount, board.source),
    });

  return audience;
}
export function registerPreparationReadyAudience(
  app: FastifyInstance,
  ports: PreparationPorts,
) {
  app.post(
    "/api/assessments/internal/preparation-ready-audience",
    async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const key = req.headers["x-internal-key"];
      if (typeof key !== "string" || !matchesInternalServiceToken(key))
        return reply.code(401).send({ error: "Unauthorized" });
      const body = req.body;
      if (!valid(body)) return reply.code(400).send({ error: "Invalid event" });
      try {
        const recipients = await (app as any).db.transaction((tx: any) =>
          resolvePreparationNoticeAudience(tx, body, key, ports),
        );
        return { recipients };
      } catch (error) {
        if (
          error instanceof PrelearnerError &&
          ["forbidden", "conflict"].includes(error.code)
        )
          return { recipients: [] };
        assessmentRouteLog.logger.warn(
          { event: "preparation_audience_unavailable" },
          "Preparation audience lookup unavailable",
        );
        return reply.code(503).send({ error: "Try again" });
      }
    },
  );
}
