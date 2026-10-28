/**
 * Trust, safety, audit & accessibility service (PROMPT 4).
 *
 * Assembles TrustSafetyData by COMPUTING the AI-safety KPIs from the live safety counters + the
 * human-review queue (not faked), listing the configurable guardrails, the accessibility-engine
 * levels/access-methods, the compliance certs, and the most recent entries from the tamper-evident
 * audit chain. Admin-only; the read is itself audited. Also: toggle a guardrail, export the audit
 * log, and emit the VPAT artifact.
 */
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit, queryAudit, verifyAuditChain } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { buildVpat, renderVpatMarkdown } from "./vpat";
import { SAFETY_AUTHORITY_DEFERRED_PREFIX, SAFETY_NO_CHANNEL_ERROR, SAFETY_REQUEUED_ERROR, safetyDeliveryBacklog } from "../safety/delivery";
import { type ExportArtifact, toCsv, slug, stampDate } from "../../core/export";
import type { TrustSafetyData, EnterpriseKpi, AuditRow, SafetyReview, SafetyDelivery, SafetyDeliveryEvidence, SafetyDeliveryStatus } from "@/lib/contracts/types";

const compact = (n: number): string =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 10_000 ? `${(n / 1_000).toFixed(0)}K` : n.toLocaleString("en-US");
const hhmmss = (d: Date) => d.toTimeString().slice(0, 8);

/**
 * `safety_notifications.status` → the states the operator view separates
 * (D03 §3, D01 §4). The pre-A09 `sent` value claimed a send with no provider
 * receipt, so it counts as QUEUED here — the same conservative mapping
 * `safetyDeliveryBacklog` uses for its counts, so the strip never rounds an
 * unproven attempt up into a delivery. C09's `claimed` (lease held, in
 * flight) and `suppressed` (the adult lost current authority before the
 * send; `suppressedReason` carries the reason code) cross the wire as
 * themselves so the operator can tell "being sent now" from "waiting" and
 * "cancelled — access ended" from "provider rejected" (D01 §4). Any other
 * value is queued: never a delivery claim.
 */
const deliveryStatus = (raw: string): SafetyDeliveryStatus =>
  raw === "claimed" || raw === "accepted" || raw === "delivered" || raw === "failed" || raw === "suppressed" || raw === "acknowledged" ? raw : "queued";

/**
 * Why a `queued` row is HELD (`SafetyDelivery.holdReason`, D01 §4 / verify-3
 * F-1): the drainer claimed it and put it back to queued WITHOUT charging an
 * attempt, so the honest operator instruction is neither "waiting for a
 * sender — nothing to do yet" nor "attempt n did not go through". The
 * drainer records why only in `lastError` (services/safety/delivery.ts), so
 * the code is derived here, once, from the drainer's own exported texts:
 *   - `authority deferred: <code>` (deferClaimedRow) → the authority code
 *     (the same value `deferredReason` carries);
 *   - the no-channel text (finalizeNonAccepted `no_channel`) → `no_channel`;
 *   - the loop-guard text (releaseReclaimedRow) → `requeued`;
 *   - any other diagnostic on a never-attempted row that the drainer
 *     scheduled a retry for (a channel adapter's own no-channel wording) →
 *     `unknown`, with `lastError` left on the wire for the row to quote.
 * Only a queued row can be held; a claimed row is being decided afresh.
 */
const holdReasonOf = (n: { status: SafetyDeliveryStatus; attempts: number; lastError: string; nextAttemptAt: Date | null }, deferredReason: string): string => {
  if (n.status !== "queued") return "";
  if (deferredReason !== "") return deferredReason;
  if (n.lastError === SAFETY_NO_CHANNEL_ERROR) return "no_channel";
  if (n.lastError === SAFETY_REQUEUED_ERROR) return "requeued";
  return n.attempts === 0 && n.lastError !== "" && n.nextAttemptAt !== null ? "unknown" : "";
};

export async function getTrustSafety(db: Db, actor: Actor): Promise<TrustSafetyData> {
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_trust", resource: "trust" });

  const [counter] = await db.select().from(s.safetyCounters).where(eq(s.safetyCounters.tenantId, actor.tenantId));
  const grRows = await db.select().from(s.guardrails).where(eq(s.guardrails.tenantId, actor.tenantId));
  const openReviews = await db.select().from(s.guardrailReviews).where(and(eq(s.guardrailReviews.tenantId, actor.tenantId), eq(s.guardrailReviews.status, "open")));
  const levels = await db.select().from(s.a11yLevels).where(eq(s.a11yLevels.tenantId, actor.tenantId));
  const access = await db.select().from(s.accessMethods).where(eq(s.accessMethods.tenantId, actor.tenantId));
  const certs = await db.select().from(s.complianceCerts).where(eq(s.complianceCerts.tenantId, actor.tenantId));

  // ---- KPIs computed from the live counters + queue (real, monotonic) ----
  const screened = counter?.screened ?? 0;
  const blocked = counter?.blocked ?? 0;
  const ungrounded = counter?.ungrounded ?? 0;
  const blockRate = screened > 0 ? (blocked / screened) * 100 : 0;
  const groundedness = screened > 0 ? (1 - ungrounded / screened) * 100 : 100;
  const kpis: EnterpriseKpi[] = [
    { label: "Messages screened", value: compact(screened), note: "all-time", color: "var(--brand-600)" },
    { label: "Blocked / redirected", value: blocked.toLocaleString("en-US"), note: `${blockRate.toFixed(3)}% rate`, color: "#D97706" },
    { label: "Human review queue", value: String(openReviews.length), note: "awaiting", color: "#EF4444" },
    { label: "Groundedness", value: `${groundedness.toFixed(1)}%`, note: "cited to curriculum", color: "#10B981", noteUp: true },
  ];

  // active functioning-level tier = the most-populated one (modal), computed from real counts
  const activeTier = levels.reduce<string | null>((best, l) => (!best || l.learnersActive > (levels.find((x) => x.tier === best)?.learnersActive ?? 0) ? l.tier : best), null);

  // ---- audit rows from the tamper-evident chain (resolve actor/subject to display names) ----
  const people = await db.select().from(s.people).where(eq(s.people.tenantId, actor.tenantId));
  const learners = await db.select().from(s.learners).where(eq(s.learners.tenantId, actor.tenantId));
  const nameOf = new Map<string, string>([
    ...people.map((p) => [p.id, p.name] as const),
    ...learners.map((l) => [l.id, `${l.firstName} ${l.lastName}`] as const),
  ]);
  const auditEvents = await db.select().from(s.auditEvents).where(eq(s.auditEvents.tenantId, actor.tenantId)).orderBy(desc(s.auditEvents.seq)).limit(8);
  const audit: AuditRow[] = auditEvents.map((e) => ({
    id: e.id, time: hhmmss(e.createdAt),
    actor: nameOf.get(e.actorId ?? "") ?? (e.actorRole ? e.actorRole.replace(/_/g, " ") : "system"),
    action: e.action, subject: e.subjectId ? (nameOf.get(e.subjectId) ?? "redacted") : "—",
    result: e.outcome === "Blocked" ? "Blocked" : "OK",
  }));

  // ---- delivery EVIDENCE for those reviews (A09) ----------------------------
  // Tenant-scoped, joined on safety_notifications.review_id. Only lifecycle
  // columns are selected: subject/body/reason and the recipient's identity
  // stay on the server (D03 §3 — status, not the crisis excerpt).
  const now = new Date();
  const reviewIds = openReviews.map((rv) => rv.id);
  const notifications = reviewIds.length
    ? await db
        .select({
          reviewId: s.safetyNotifications.reviewId,
          recipientId: s.safetyNotifications.recipientId,
          recipientRole: s.safetyNotifications.recipientRole,
          channel: s.safetyNotifications.channel,
          status: s.safetyNotifications.status,
          attempts: s.safetyNotifications.attempts,
          lastError: s.safetyNotifications.lastError,
          nextAttemptAt: s.safetyNotifications.nextAttemptAt,
          suppressedReason: s.safetyNotifications.suppressedReason,
          leaseExpiresAt: s.safetyNotifications.leaseExpiresAt,
          escalationDueAt: s.safetyNotifications.escalationDueAt,
          deliveredAt: s.safetyNotifications.deliveredAt,
          acknowledgedAt: s.safetyNotifications.acknowledgedAt,
        })
        .from(s.safetyNotifications)
        .where(and(eq(s.safetyNotifications.tenantId, actor.tenantId), inArray(s.safetyNotifications.reviewId, reviewIds)))
        // Stable order so the operator's rows do not reshuffle between polls.
        .orderBy(asc(s.safetyNotifications.createdAt), asc(s.safetyNotifications.id))
    : [];
  // D01 §4: each row names the responsible adult. The display name is the
  // tenant's own people row for the recipient (staff or guardian — an adult,
  // never the learner); a recipient whose person row is gone renders by role.
  const personName = new Map(people.map((p) => [p.id, p.name] as const));
  const deliveriesByReview = new Map<string, SafetyDelivery[]>();
  for (const n of notifications) {
    const list = deliveriesByReview.get(n.reviewId) ?? [];
    const status = deliveryStatus(n.status);
    const deferredReason = status === "queued" && n.lastError.startsWith(SAFETY_AUTHORITY_DEFERRED_PREFIX) ? n.lastError.slice(SAFETY_AUTHORITY_DEFERRED_PREFIX.length) : "";
    list.push({
      recipientRole: n.recipientRole === "counselor" ? "counselor" : "guardian",
      recipientName: personName.get(n.recipientId) ?? "",
      channel: n.channel,
      status,
      attempts: n.attempts,
      // Channel/provider diagnostic only (delivery.ts writes no learner text); clipped for the row.
      lastError: n.lastError.slice(0, 120),
      nextAttemptAt: n.nextAttemptAt?.toISOString() ?? null,
      // The authority reason code (services/safety/authority.ts) — a code, never learner text.
      suppressedReason: status === "suppressed" ? n.suppressedReason : "",
      // A queued row the drainer HELD because the recipient's authority could
      // not be decided (deferClaimedRow: `lastError = "authority deferred: <code>"`,
      // budget uncharged, backoff). Put on the wire as a server fact so the
      // operator row does not read "nothing to do yet" beside its own
      // diagnostic (D01 verify-2 F-2). Only a queued row can be held; once it
      // is claimed again the drainer is deciding it afresh.
      deferredReason,
      // The generic hold (the authority deferral above, or a bounce the
      // drainer did not charge an attempt for: no channel configured, the
      // intra-pass loop guard) — a server fact, never a string the UI parses
      // (D01 verify-3 F-1).
      holdReason: holdReasonOf({ status, attempts: n.attempts, lastError: n.lastError, nextAttemptAt: n.nextAttemptAt }, deferredReason),
      escalationDueAt: n.escalationDueAt?.toISOString() ?? null,
      deliveredAt: n.deliveredAt?.toISOString() ?? null,
      acknowledgedAt: n.acknowledgedAt?.toISOString() ?? null,
      // safety_notifications.escalation_due_at vs the SERVER clock: a browser
      // running slow must not be able to hide an escalation that is already due.
      // A suppressed intent was never sent to that adult and carries no
      // escalation duty (same rule as safetyDeliveryBacklog).
      overdue:
        status !== "acknowledged" &&
        status !== "suppressed" &&
        n.acknowledgedAt === null &&
        n.escalationDueAt !== null &&
        n.escalationDueAt.getTime() < now.getTime(),
      // safety_notifications.lease_expires_at vs the SERVER clock (D01 §4): a
      // claimed row whose lease has lapsed is an abandoned send awaiting the
      // recovery pass, not "being sent now". A claimed row with NO deadline is
      // abandoned by the drainer's own rule too (claimAbandonedSafetyNotification
      // takes it over; every live path stamps a deadline — verify-2 F-3). The
      // lease owner itself stays server-side. Only a claimed row can carry it.
      leaseExpired: status === "claimed" && (n.leaseExpiresAt === null || n.leaseExpiresAt.getTime() < now.getTime()),
    });
    deliveriesByReview.set(n.reviewId, list);
  }

  // ---- "no responsible adult" needs its OWN evidence ------------------------
  // Zero joined rows is not proof that nobody is assigned: an intent raised by a
  // publisher that did not stamp `reviewId` lands with review_id = '' and can
  // never match this join, so the rows can exist and be invisible here. The only
  // read that proves the notifier ran and found nobody is its own audit row,
  // `safety_notification_no_recipient`, which carries the reviewId it ran for.
  const unlinkedCrises = openReviews.filter((rv) => rv.kind === "crisis" && !deliveriesByReview.has(rv.id));
  const unlinkedLearnerIds = [...new Set(unlinkedCrises.map((rv) => rv.learnerId).filter((id) => id !== ""))];
  const provenNoRecipient = new Set<string>();
  if (unlinkedLearnerIds.length) {
    const audited = await db
      .select({ details: s.auditEvents.details })
      .from(s.auditEvents)
      .where(
        and(
          eq(s.auditEvents.tenantId, actor.tenantId),
          eq(s.auditEvents.action, "safety_notification_no_recipient"),
          inArray(s.auditEvents.subjectId, unlinkedLearnerIds),
        ),
      );
    for (const a of audited) {
      const id = (a.details as { reviewId?: unknown } | null)?.reviewId;
      // An exact review id only; notify.ts's `?? ""` fallback proves nothing.
      if (typeof id === "string" && id !== "") provenNoRecipient.add(id);
    }
  }

  // ---- human-in-the-loop safety review queue (the open escalations/crises) ----
  const reviewQueue: SafetyReview[] = openReviews.map((rv) => {
    const deliveries = deliveriesByReview.get(rv.id) ?? [];
    // "Notified" is EVIDENCE, never the stored flag: guardrail_reviews.notified_*
    // is written at DETECTION time, before any delivery intent exists, so it
    // proves nothing. Only a delivered/acknowledged row for that role does.
    const reached = (role: "guardian" | "counselor") =>
      deliveries.some((d) => d.recipientRole === role && (d.status === "delivered" || d.status === "acknowledged"));
    const deliveryEvidence: SafetyDeliveryEvidence =
      deliveries.length > 0 ? "recorded" : provenNoRecipient.has(rv.id) ? "noRecipients" : "unknown";
    return {
      id: rv.id,
      learner: rv.learnerId ? (nameOf.get(rv.learnerId) ?? "redacted") : "—",
      severity: rv.kind === "crisis" ? "crisis" : "escalation",
      reason: rv.note || (rv.kind === "crisis" ? "Crisis-language pattern detected" : "Guardrail escalation"),
      notifiedGuardian: reached("guardian"),
      notifiedCounselor: reached("counselor"),
      time: hhmmss(rv.createdAt),
      deliveries,
      // Three distinct facts, never flattened into one: intents are linked here,
      // the notifier audited "nobody assigned" FOR THIS REVIEW, or nothing is
      // linked at all — in which case the operator is told exactly that and not
      // that the learner has no adult (which we cannot read).
      deliveryEvidence,
      // Per-row `overdue` above, already decided against the server clock.
      overdue: deliveries.some((d) => d.overdue),
    };
  });

  return {
    ai: {
      kpis,
      guardrails: grRows.map((g) => ({ id: g.key, name: g.name, detail: g.detail, icon: g.icon, iconBg: g.iconBg, enabled: g.enabled })),
    },
    reviewQueue,
    a11y: {
      levels: levels.map((l) => ({ tier: l.tier, name: l.name, desc: l.description, color: l.color, active: l.tier === activeTier })),
      access: access.map((a) => ({ id: a.key, name: a.name, detail: a.detail, icon: a.icon, status: a.status === "on" ? "on" : "available" })),
    },
    audit,
    certs: certs.map((c) => ({ id: c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name: c.name, detail: c.detail, status: c.status, statusKind: c.statusKind as "certified" | "onfile", icon: c.icon, iconBg: c.iconBg, iconColor: c.iconColor })),
    // Tenant-scoped backlog across ALL of this tenant's intents (not just the
    // open reviews above) — the drainer's own counters, so the strip and the
    // per-review rows cannot disagree.
    safetyDelivery: await safetyDeliveryBacklog(db, now, actor.tenantId),
  };
}

/** Toggle a guardrail (by key). Admin-only; audited. The change takes effect in the gen path. */
export async function setGuardrail(db: Db, actor: Actor, key: string, enabled: boolean): Promise<{ saved: true }> {
  await db.update(s.guardrails).set({ enabled }).where(and(eq(s.guardrails.tenantId, actor.tenantId), eq(s.guardrails.key, key)));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: enabled ? "enable_guardrail" : "disable_guardrail", resource: `guardrail/${key}`, outcome: enabled ? "OK" : "Blocked" });
  return { saved: true };
}

/**
 * Export the audit log (admin) as a REAL downloadable CSV — tenant-scoped rows,
 * stable columns, RFC-4180 escaping — not an `export://` placeholder. The
 * export is audited AFTER the artifact is built (audit-after-success).
 */
export async function exportAuditLog(db: Db, actor: Actor): Promise<ExportArtifact> {
  const rows = await queryAudit(db, actor.tenantId, { limit: 10_000 });
  const body = toCsv(
    ["seq", "occurredAt", "actorId", "actorRole", "action", "resource", "subjectId", "outcome", "ip"],
    rows.map((r) => [
      r.seq,
      r.occurredAt instanceof Date ? r.occurredAt.toISOString() : String(r.occurredAt),
      r.actorId,
      r.actorRole,
      r.action,
      r.resource,
      r.subjectId,
      r.outcome,
      r.ip,
    ]),
  );
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "export_audit_log", resource: "audit", details: { rows: rows.length } });
  return { filename: `audit-${slug(actor.tenantId)}-${stampDate()}.csv`, contentType: "text/csv; charset=utf-8", body };
}

/**
 * Resolve a human-review item: "clear" closes it; "escalate" keeps it open and raises the crisis
 * signal, which enqueues a per-recipient delivery INTENT for every assigned responsible adult
 * (safety/notify.ts). Escalating no longer flips `notifiedCounselor` — the operator judges contact
 * from the delivery rows that follow, not from a flag set at the moment of the click (A09).
 * Both are audited (escalate is logged as a Blocked-outcome safety event).
 */
export async function resolveReview(db: Db, actor: Actor, id: string, decision: "clear" | "escalate"): Promise<{ resolved: true } | null> {
  const [rev] = await db.select().from(s.guardrailReviews).where(and(eq(s.guardrailReviews.tenantId, actor.tenantId), eq(s.guardrailReviews.id, id)));
  if (!rev) return null;
  if (decision === "clear") {
    await db.update(s.guardrailReviews).set({ status: "resolved" }).where(eq(s.guardrailReviews.id, id));
    await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "resolve_review", resource: `trust/review/${id}`, subjectId: rev.learnerId, outcome: "OK" });
  } else {
    await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "escalate_review", resource: `trust/review/${id}`, subjectId: rev.learnerId, outcome: "Blocked" });
    await publish(db, { type: EVENTS.SAFETY_CRISIS_DETECTED, tenantId: actor.tenantId, subjectId: rev.learnerId, source: "trust", payload: { reviewId: id, kind: rev.kind } });
  }
  return { resolved: true };
}

/** Verify the tamper-evident audit chain (WORM check). Returns the first break, or ok. Audited. */
export async function verifyAudit(db: Db, actor: Actor): Promise<{ ok: boolean; brokenAtSeq?: number }> {
  const result = await verifyAuditChain(db, actor.tenantId);
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "verify_audit_chain", resource: "audit", outcome: result.ok ? "OK" : "Blocked" });
  return result;
}

/**
 * Emit the VPAT artifact (WCAG 2.2 AA conformance) for this release as a REAL
 * downloadable Markdown document generated from the current conformance source —
 * not an `export://` placeholder. Audited.
 */
export async function downloadVpat(db: Db, actor: Actor): Promise<ExportArtifact> {
  const vpat = buildVpat();
  const body = renderVpatMarkdown(vpat);
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "download_vpat", resource: "accessibility/vpat", details: { supports: vpat.summary.supports, total: vpat.summary.total } });
  return { filename: `vpat-aivo-${slug(vpat.date)}.md`, contentType: "text/markdown; charset=utf-8", body };
}
