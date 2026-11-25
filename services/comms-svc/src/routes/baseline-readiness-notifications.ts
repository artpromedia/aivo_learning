/** Delivery for the transactional readiness outbox. Select recipients using current assessment
 * authorization. A past submission, address or role is never an authorization source. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { users } from "@aivo/db";
import { BASELINE_READINESS_DECISION_CODES } from "@aivo/events";
import { matchesInternalServiceToken } from "@aivo/security";
import { sendEmail } from "../lib/postmark.js";
import { isEmailConfigured } from "../lib/email-dispatch.js";
import { emitCommsAudit } from "../lib/audit.js";
import { insertParentInAppNotificationOnce } from "../lib/in-app-notifications.js";
import { commsRouteLog } from "../lib/route-log.js";
const DECISION_CODES: ReadonlySet<string> = new Set(
  BASELINE_READINESS_DECISION_CODES,
);
export function readinessEventKind(
  eventType: string,
  payload: Record<string, unknown>,
): "ready" | "needs_decision" | "evidence_confirmed" | "skip" {
  if (eventType === "assessment.canonical_completed") {
    // Only requirement-grade completions are worth a parent ping; partial
    // optional contributions stay quiet (they never gate anything).
    return payload.requirementGrade === true ? "evidence_confirmed" : "skip";
  }
  if (eventType !== "baseline.readiness_changed") return "skip";
  if (payload.canStart === true) return "ready";
  const codes = Array.isArray(payload.blockerCodes) ? payload.blockerCodes : [];
  const needsDecision = codes.some(
    (c) => typeof c === "string" && DECISION_CODES.has(c),
  );
  return needsDecision ? "needs_decision" : "skip";
}

export function readinessPath(learnerId: string): string {
  return "/parent/learners/" + encodeURIComponent(learnerId) + "/readiness";
}

interface Address {
  userId: string;
  kind: "coordinator" | "respondent" | "learner";
  link: string;
  guardianEmail: boolean;
}
interface Target {
  tenantId: string;
  learnerId: string;
  kind: "ready" | "needs_decision" | "evidence_confirmed";
  eventKey: string;
  scope?: unknown;
}
type Resolver = (event: Target) => Promise<Address[]>;
const id = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v);
const obj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
function safeAddress(a: unknown, e: Target): a is Address {
  if (
    !obj(a) ||
    !id(a.userId) ||
    typeof a.link !== "string" ||
    typeof a.guardianEmail !== "boolean"
  )
    return false;
  const s = e.scope;
  if (s === undefined)
    return (
      (a.kind === "coordinator" &&
        a.guardianEmail &&
        a.link === readinessPath(e.learnerId)) ||
      (a.kind === "learner" &&
        !a.guardianEmail &&
        a.link === "/learner/baseline")
    );
  if (!obj(s) || !["district", "family"].includes(String(s.source)))
    return false;
  const path = "/discovery-preparation/";
  if (a.kind === "respondent")
    return (
      !a.guardianEmail &&
      /^\/assessment-request\/[A-Za-z0-9_-]{43}$/.test(a.link)
    );
  if (a.kind === "coordinator")
    return (
      a.guardianEmail === (s.source === "family") &&
      a.link === path + e.learnerId + "?source=" + s.source
    );
  return (
    a.kind === "learner" &&
    !a.guardianEmail &&
    a.link === path + a.userId + "?source=" + s.source
  );
}
async function authorizedAudience(e: Target, key: string): Promise<Address[]> {
  const url =
    process.env.ASSESSMENT_SVC_URL ||
    (process.env.KUBERNETES_SERVICE_HOST ? "http://assessment-svc:3000" : "");
  if (!url) throw new Error("Assessment audience service not configured");
  const response = await fetch(
    url.replace(/\/+$/, "") +
      "/api/assessments/internal/preparation-ready-audience",
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": key },
      body: JSON.stringify(e),
      signal: AbortSignal.timeout(8000),
      redirect: "error",
    },
  );
  if (!response.ok) throw new Error("Audience lookup unavailable");
  const body: unknown = await response.json();
  if (
    !obj(body) ||
    !Array.isArray(body.recipients) ||
    !body.recipients.every((a) => safeAddress(a, e))
  )
    throw new Error("Invalid audience response");
  return body.recipients;
}
function copy(kind: Target["kind"], role: Address["kind"]) {
  if (role === "learner")
    return {
      template: "discovery_ready_learner",
      title: "Discovery is ready",
      body: "Open your learning space when you are ready. You can take your time.",
    };
  if (role === "respondent")
    return {
      template: "baseline_ready_contributor",
      title: "A preparation update is available",
      body: "Sign in to open your assessment receipt.",
    };
  if (kind === "needs_decision")
    return {
      template: "baseline_needs_decision",
      title: "A preparation decision is waiting",
      body: "Sign in to review the current requests.",
    };
  if (kind === "evidence_confirmed")
    return {
      template: "baseline_evidence_confirmed",
      title: "A preparation update is available",
      body: "Sign in to check the current status.",
    };
  return {
    template: "baseline_ready",
    title: "Discovery is ready",
    body: "Sign in to open your preparation board.",
  };
}
export async function deliverPreparationNotices(
  event: Target,
  resolve: Resolver,
  write: (a: Address, notice: ReturnType<typeof copy>) => Promise<void>,
  email?: (a: Address, notice: ReturnType<typeof copy>) => Promise<void>,
): Promise<number> {
  const candidates = await resolve(event),
    seen = new Set<string>();
  let count = 0;
  for (const candidate of candidates) {
    if (!safeAddress(candidate, event) || seen.has(candidate.userId)) continue;
    seen.add(candidate.userId);
    // The original lookup may have preceded another recipient's network delivery. Reauthorize
    // each intended destination immediately before its own insertion and each external email.
    const verify = async () =>
      (await resolve(event)).some(
        (a) =>
          safeAddress(a, event) &&
          a.userId === candidate.userId &&
          a.kind === candidate.kind &&
          a.link === candidate.link,
      );
    if (!(await verify())) continue;
    const notice = copy(event.kind, candidate.kind);
    await write(candidate, notice);
    count++;
    if (
      candidate.kind === "coordinator" &&
      candidate.guardianEmail &&
      email &&
      (await verify())
    )
      await email(candidate, notice);
  }
  return count;
}
export function registerBaselineReadinessNotificationRoutes(
  app: FastifyInstance,
  db: any,
): void {
  app.post(
    "/api/comms/internal/baseline-readiness-event",
    async (request: FastifyRequest, reply: FastifyReply) => {
      const key = request.headers["x-internal-key"];
      if (typeof key !== "string" || !matchesInternalServiceToken(key))
        return reply.code(401).send({ error: "Unauthorized" });
      const body = obj(request.body) ? request.body : {},
        payload = obj(body.payload) ? body.payload : {};
      if (typeof body.eventType !== "string" || !body.eventType)
        return reply.code(400).send({ error: "eventType required" });
      const kind = readinessEventKind(body.eventType, payload),
        learnerId = body.learnerId ?? payload.learnerId,
        tenantId = body.tenantId;
      const scope = payload.preparationScope;
      const badScope =
        scope !== undefined &&
        (!obj(scope) ||
          !id(scope.cycleId) ||
          scope.tenantId !== tenantId ||
          scope.learnerId !== learnerId ||
          !["district", "family"].includes(String(scope.source)) ||
          kind !== "ready");
      const eventKey = body.idempotencyKey;
      const audit = async (sent: number) =>
        emitCommsAudit({
          db,
          request,
          eventType: sent
            ? "BASELINE_READINESS_NOTIFICATION_DELIVERED"
            : "BASELINE_READINESS_NOTIFICATION_SKIPPED",
          tenantId: id(tenantId) ? tenantId : null,
          userId: null,
          details: {
            readinessEventType: body.eventType,
            kind,
            recipients: sent,
          },
        });
      if (
        kind === "skip" ||
        !id(learnerId) ||
        !id(tenantId) ||
        badScope ||
        typeof eventKey !== "string" ||
        !eventKey ||
        eventKey.length > 512 ||
        eventKey.startsWith("preparation-ready:") !== (scope !== undefined)
      ) {
        await audit(0);
        return { ok: true, skipped: true };
      }
      const event: Target = {
        tenantId,
        learnerId,
        kind,
        eventKey,
        ...(scope === undefined ? {} : { scope }),
      };
      try {
        const appBase = process.env.APP_BASE_URL?.replace(/\/+$/, "");
        const mayEmail =
          isEmailConfigured() && appBase && /^https?:\/\//.test(appBase);
        const sent = await deliverPreparationNotices(
          event,
          (e) => authorizedAudience(e, key),
          async (a, notice) => {
            await insertParentInAppNotificationOnce(db, {
              parentId: a.userId,
              // The request token or signed-in workspace restores its own authorized scope. Keep
              // child metadata out of lock-screen payloads. Legacy guardian links retain their row id.
              learnerId:
                scope === undefined && a.kind === "coordinator"
                  ? learnerId
                  : null,
              category: "reminders",
              ...notice,
              link: a.link,
              eventKey:
                a.kind === "coordinator" ? eventKey : eventKey + ":" + a.kind,
              push: a.kind !== "learner",
              pushWithoutEventMarker: scope !== undefined,
            });
          },
          mayEmail
            ? async (a, notice) => {
                const [u] = await db
                  .select({ email: users.email })
                  .from(users)
                  .where(eq(users.id, a.userId))
                  .limit(1);
                if (!u?.email) return;
                const link = appBase + a.link;
                await sendEmail({
                  to: u.email,
                  subject: notice.title,
                  htmlBody:
                    "<p>" +
                    notice.body +
                    '</p><p><a href="' +
                    esc(link) +
                    '">Open AIVO Learning</a></p>',
                  textBody: notice.body + "\n\n" + link,
                  tag: notice.template,
                  dedupeKey: eventKey,
                });
              }
            : undefined,
        );
        await audit(sent);
        return { ok: true, kind, skipped: sent === 0 };
      } catch {
        commsRouteLog.logger.warn(
          { eventType: body.eventType, kind },
          "Readiness delivery deferred",
        );
        return reply
          .code(503)
          .send({ error: "Readiness delivery unavailable" });
      }
    },
  );
}
function esc(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
