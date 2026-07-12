/**
 * Trust, safety, audit & accessibility service (PROMPT 4).
 *
 * Assembles TrustSafetyData by COMPUTING the AI-safety KPIs from the live safety counters + the
 * human-review queue (not faked), listing the configurable guardrails, the accessibility-engine
 * levels/access-methods, the compliance certs, and the most recent entries from the tamper-evident
 * audit chain. Admin-only; the read is itself audited. Also: toggle a guardrail, export the audit
 * log, and emit the VPAT artifact.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit, queryAudit, verifyAuditChain } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { buildVpat, renderVpatMarkdown } from "./vpat";
import { type ExportArtifact, toCsv, slug, stampDate } from "../../core/export";
import type { TrustSafetyData, EnterpriseKpi, AuditRow, SafetyReview } from "@/lib/contracts/types";

const compact = (n: number): string =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 10_000 ? `${(n / 1_000).toFixed(0)}K` : n.toLocaleString("en-US");
const hhmmss = (d: Date) => d.toTimeString().slice(0, 8);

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
    { label: "Messages screened", value: compact(screened), note: "all-time", color: "#7C3AED" },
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

  // ---- human-in-the-loop safety review queue (the open escalations/crises) ----
  const reviewQueue: SafetyReview[] = openReviews.map((rv) => ({
    id: rv.id,
    learner: rv.learnerId ? (nameOf.get(rv.learnerId) ?? "redacted") : "—",
    severity: rv.kind === "crisis" ? "crisis" : "escalation",
    reason: rv.note || (rv.kind === "crisis" ? "Crisis-language pattern detected" : "Guardrail escalation"),
    notifiedGuardian: rv.notifiedGuardian, notifiedCounselor: rv.notifiedCounselor,
    time: hhmmss(rv.createdAt),
  }));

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
 * Resolve a human-review item: "clear" closes it; "escalate" notifies the counselor, keeps it open,
 * and raises a crisis signal. Both are audited (escalate is logged as a Blocked-outcome safety event).
 */
export async function resolveReview(db: Db, actor: Actor, id: string, decision: "clear" | "escalate"): Promise<{ resolved: true } | null> {
  const [rev] = await db.select().from(s.guardrailReviews).where(and(eq(s.guardrailReviews.tenantId, actor.tenantId), eq(s.guardrailReviews.id, id)));
  if (!rev) return null;
  if (decision === "clear") {
    await db.update(s.guardrailReviews).set({ status: "resolved" }).where(eq(s.guardrailReviews.id, id));
    await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "resolve_review", resource: `trust/review/${id}`, subjectId: rev.learnerId, outcome: "OK" });
  } else {
    await db.update(s.guardrailReviews).set({ notifiedCounselor: true }).where(eq(s.guardrailReviews.id, id));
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
