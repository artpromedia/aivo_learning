/**
 * Support delivery + safe-boundary reconciliation routes (Profile Visibility
 * & Recap pack, Oct 2026 — Prompt 1 §2/§3/§5, cases P07/P12/P13).
 *
 *   POST /api/learning/lesson-shell/:sessionId/support-delivery
 *     A validated client CLAIM about one support (presented / used /
 *     unavailable / restored). Checked against the session's own plan (a
 *     client cannot invent a support), idempotent on clientEventId, recorded
 *     in lesson_shell_events. A REQUIRED support reported unavailable opens
 *     an access barrier: answers given meanwhile are recorded, never scored
 *     (see recordAccessBarrierAttempt), and the response carries the
 *     recoverable `support_unavailable` state. A claim never changes profile
 *     status, correctness or mastery.
 *
 *   POST /api/learning/lesson-shell/:sessionId/reconcile
 *     The safe-boundary re-read of the governing profile (stage boundary,
 *     reconnect, device switch). A changed plan bumps the support revision,
 *     applies the new required render flags, and cancels queued media that
 *     no longer matches; saved work is preserved and older attempts stay
 *     attributable to the revision they were made under.
 */
import type { FastifyInstance } from "fastify";
import { desc, eq } from "drizzle-orm";
import { brainStates, lessonSessions, lessonShellEvents, learnerAccessibilityPrefs, lessonSessionExplainers, type GoverningProfileLookup } from "@aivo/db";
import {
  clientCapabilitiesSchema,
  supportDeliveryReportSchema,
  type SupportDeliveryReportResponse,
  type SupportReconcileResponse,
} from "@aivo/lesson-shell";
import { requireLearnerAccess } from "../lib/tenant.js";
import { findShellEvent } from "../lib/lesson-shell-answer-persistence.js";
import { lookupGoverningProfile } from "../services/governing-profile-lookup.js";
import {
  applyDeliveryReport,
  attestationsFor,
  capabilitiesOrNull,
  projectSupportsForClient,
  reconcileShellSupports,
  recordAccessBarrier,
  recordSupportDecision,
  requiredKeysOf,
} from "../services/support-delivery.js";
import { cancelSessionRenderJobs } from "../services/explainer-render-jobs.js";
import { logShellEvent, saveShell, shellOf, withLockedShell } from "./lesson-shell.js";
import { learningRouteLog } from "../lib/route-log.js";
import { holdUntilDiscoveryReleased } from "../services/discovery-release.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

export function registerLessonShellSupportRoutes(app: FastifyInstance, db: any): void {
  app.post("/api/learning/lesson-shell/:sessionId/support-delivery", {
    schema: {
      tags: ["LessonShell"],
      operationId: "reportLessonSupportDelivery",
      summary: "Report what happened to one support (presented / used / unavailable / restored) — a validated claim, never authority",
      body: LOOSE,
      response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const parsed = supportDeliveryReportSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid_support_report", code: "invalid_support_report", issues: parsed.error.issues });
    }
    const report = parsed.data;
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
    if (!access) return;
    // Discovery release: no support evidence on a lesson the learner may not have yet.
    if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, row.learnerId)) return;
    const shell = shellOf(row);
    if (!shell) return reply.code(409).send({ error: "not_a_lesson_shell_session", code: "not_a_lesson_shell_session" });
    if (!shell.supportLedger) {
      return reply.code(409).send({ error: "support_plan_not_evaluated", code: "support_plan_not_evaluated", detail: "this session was prepared before support plans existed" });
    }

    const result = await withLockedShell(db, sessionId, async (tx, locked, current) => {
      if (!locked || !current?.supportLedger) return { kind: "gone" as const };
      const prior = await findShellEvent(tx, sessionId, report.clientEventId);
      if (prior) {
        if (prior.eventType !== "support_delivery_reported") return { kind: "collision" as const };
        return { kind: "ok" as const, duplicate: true, stale: false, ledger: current.supportLedger };
      }
      const at = new Date();
      const applied = applyDeliveryReport(current.supportLedger, report, at.toISOString());
      if (applied.unknownSupport) return { kind: "unknown_support" as const };
      await tx
        .insert(lessonShellEvents)
        .values({
          lessonSessionId: sessionId,
          tenantId: access.tenantId,
          learnerId: row.learnerId,
          tutorSlug: current.tutorSlug,
          eventType: "support_delivery_reported",
          stepId: report.stepId ?? null,
          payload: {
            supportKey: report.supportKey,
            state: report.state,
            cause: report.cause ?? null,
            surface: report.surface ?? null,
            reportedUnderRevision: report.supportsRevision,
            ledgerRevision: current.supportLedger.revision,
            stale: applied.stale,
            // A claim about interaction, never evidence of benefit or learning.
            claim: true,
          },
          clientEventId: report.clientEventId,
        })
        .onConflictDoNothing();
      if (applied.changed) {
        const opened = applied.ledger.activeBarriers.includes(report.supportKey) && !current.supportLedger.activeBarriers.includes(report.supportKey);
        if (opened) {
          await recordAccessBarrier(tx, {
            tenantId: access.tenantId,
            learnerId: row.learnerId,
            sessionId,
            key: report.supportKey,
            cause: report.cause ?? null,
            responseMode: current.state.responseMethod ?? null,
            excludedEvidenceIds: [],
            note: `required support "${report.supportKey}" reported unavailable (${report.cause}); graded answers are recorded, never scored, until it is restored`,
            at,
          });
        }
        await saveShell(tx, sessionId, locked, { ...current, supportLedger: applied.ledger });
      }
      return { kind: "ok" as const, duplicate: false, stale: applied.stale, ledger: applied.ledger };
    });

    if (result.kind === "gone") return reply.code(404).send({ error: "Session not found" });
    if (result.kind === "collision") {
      return reply.code(409).send({ error: "client_event_id_collision", code: "client_event_id_collision", retryable: false });
    }
    if (result.kind === "unknown_support") {
      return reply.code(409).send({ error: "support_not_in_plan", code: "support_not_in_plan", supportKey: report.supportKey });
    }
    const ledger = result.ledger;
    const barrier = ledger.activeBarriers.length > 0;
    const response: SupportDeliveryReportResponse = {
      accepted: true,
      duplicate: result.duplicate,
      stale: result.stale,
      supportsRevision: ledger.revision,
      activeBarriers: ledger.activeBarriers,
      recovery: {
        state: barrier ? "support_unavailable" : "none",
        actions: barrier
          ? (["retry", "adult_attest_support", "switch_response_method", "save_and_exit"] as const).filter(
              (a) => a !== "switch_response_method" || ledger.activeBarriers.some((k) => ["aac", "switch_access", "keyboard_input", "speech_to_text", "scribe"].includes(k)),
            )
          : [],
        workPreserved: true,
      },
    };
    return response;
  });

  app.post("/api/learning/lesson-shell/:sessionId/reconcile", {
    schema: {
      tags: ["LessonShell"],
      operationId: "reconcileLessonSupports",
      summary: "Safe-boundary re-read of the governing profile: re-resolve supports, keep saved work, invalidate mismatched queued media",
      body: LOOSE,
      response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE, 503: LOOSE },
    },
  }, async (request, reply) => {
    const { sessionId } = request.params as { sessionId: string };
    const body = (request.body ?? {}) as { clientCapabilities?: unknown; supportAttestations?: unknown };
    const capsParse = body.clientCapabilities === undefined ? null : clientCapabilitiesSchema.safeParse(body.clientCapabilities);
    if (capsParse && !capsParse.success) {
      return reply.code(400).send({ error: "invalid_client_capabilities", code: "invalid_client_capabilities", issues: capsParse.error.issues });
    }
    const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
    if (!row) return reply.code(404).send({ error: "Session not found" });
    const access = await requireLearnerAccess(request, reply, db, row.learnerId, "write");
    if (!access) return;
    // Discovery release: no support evidence on a lesson the learner may not have yet.
    if (await holdUntilDiscoveryReleased(db, reply, access.tenantId, row.learnerId)) return;
    const shell = shellOf(row);
    if (!shell) return reply.code(409).send({ error: "not_a_lesson_shell_session", code: "not_a_lesson_shell_session" });

    const lookup = await lookupGoverningProfile(db, { tenantId: access.tenantId, learnerId: row.learnerId });
    if (lookup.status === "temporarily_unavailable") {
      // The plan in force stays; nothing is re-planned on a failed read.
      return reply.code(503).send({ error: "profile_temporarily_unavailable", code: "profile_temporarily_unavailable", retryable: true, workPreserved: true });
    }
    if (lookup.status === "authority_withdrawn") {
      await logShellEvent(db, {
        sessionId, tenantId: access.tenantId, learnerId: row.learnerId, tutorSlug: shell.tutorSlug,
        eventType: "profile_reconciled",
        payload: { boundary: "reconcile", outcome: "authority_withdrawn", reason: lookup.reason },
      });
      return reply.code(409).send({
        error: "profile_authority_withdrawn",
        code: "profile_authority_withdrawn",
        reason: lookup.reason,
        // No new adaptive processing; what was already saved stays saved.
        workPreserved: true,
      });
    }
    const governed = lookup as Extract<GoverningProfileLookup, { status: "approved" | "none_on_file" }>;
    const [brain] = await db.select().from(brainStates).where(eq(brainStates.learnerId, row.learnerId)).orderBy(desc(brainStates.version)).limit(1);
    const brainAccommodations = Array.isArray((brain as { activeAccommodations?: unknown } | undefined)?.activeAccommodations)
      ? ((brain as { activeAccommodations: unknown[] }).activeAccommodations.filter((a): a is string => typeof a === "string"))
      : [];
    let prefs: unknown = null;
    try {
      const [p] = await db.select({ prefs: learnerAccessibilityPrefs.prefs }).from(learnerAccessibilityPrefs).where(eq(learnerAccessibilityPrefs.learnerId, row.learnerId));
      prefs = p?.prefs ?? null;
    } catch {
      prefs = null;
    }
    const capabilities = capsParse?.success ? capabilitiesOrNull(capsParse.data) : null;
    const attestations = attestationsFor(body.supportAttestations, (request as any).auth?.role);

    const outcome = await withLockedShell(db, sessionId, async (tx, locked, current) => {
      if (!locked || !current) return null;
      const [assigned] = await tx
        .select({ id: lessonSessionExplainers.id })
        .from(lessonSessionExplainers)
        .where(eq(lessonSessionExplainers.lessonSessionId, sessionId))
        .limit(1);
      const rec = reconcileShellSupports({
        previous: current.supportLedger ?? null,
        renderProfile: current.renderProfile,
        lookup: governed,
        tutorSlug: current.tutorSlug,
        skillCode: current.lesson.skillCode ?? null,
        activeAccommodations: brainAccommodations,
        accessPlan: null,
        prefs,
        clientCapabilities: capabilities,
        adultAttestations: attestations,
        explainerServed: Boolean(assigned),
        describedVariant: Boolean((prefs as { audioFirst?: unknown } | null)?.audioFirst),
      });
      const revisionId = governed.status === "approved" ? governed.revision.id : null;
      const next = { ...current, renderProfile: rec.renderProfile, supportLedger: rec.ledger, governingProfileRevisionId: revisionId };
      await saveShell(tx, sessionId, locked, next);
      const invalidated = rec.changed ? await cancelSessionRenderJobs(tx, { lessonSessionId: sessionId, keepProfileFingerprint: null, reason: "support_plan_changed" }) : 0;
      return { rec, revisionChanged: (current.governingProfileRevisionId ?? null) !== revisionId, invalidated };
    });
    if (!outcome) return reply.code(404).send({ error: "Session not found" });

    await recordSupportDecision(db, { tenantId: access.tenantId, learnerId: row.learnerId, lessonSessionId: sessionId, tutorSlug: shell.tutorSlug, boundary: "reconcile", ledger: outcome.rec.ledger, log: learningRouteLog.logger });
    await logShellEvent(db, {
      sessionId, tenantId: access.tenantId, learnerId: row.learnerId, tutorSlug: shell.tutorSlug,
      eventType: outcome.rec.changed ? "profile_reconciled" : "support_readiness_evaluated",
      payload: {
        boundary: "reconcile",
        revision: outcome.rec.ledger.revision,
        profileRevisionChanged: outcome.revisionChanged,
        status: outcome.rec.ledger.readiness.status,
        requiredKeys: requiredKeysOf(outcome.rec.ledger),
        invalidatedMedia: outcome.invalidated,
      },
    });
    const response: SupportReconcileResponse = {
      sessionId,
      profileStatus: governed.status,
      profileRevisionChanged: outcome.revisionChanged,
      supports: projectSupportsForClient(outcome.rec.ledger),
      invalidatedMedia: outcome.invalidated,
      workPreserved: true,
    };
    return response;
  });
}
