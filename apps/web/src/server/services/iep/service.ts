/**
 * Living IEP service (PROMPT 1). Assembles the LivingIEP contract by COMPUTING derived fields
 * from raw data (completeness, planned-vs-delivered %, N-of-M agreement, Medicaid $), runs the
 * team-agreement state machine, and enforces RBAC + parent scoping + audit on every read/write.
 */
import { and, asc, desc, eq, ilike, inArray, or } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner, readableLearnerIds } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { generate } from "../../brain/llm";
import { recomputeProgress as blendProgress } from "./progressSync";
import { assertLegacyIepWritesAllowed } from "./cutover";
import { hasThirdPartyAiConsent } from "../compliance/consent";
import type { LivingIEP, GoalBankItem } from "@/lib/contracts/types";

const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const FULLMON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDate = (d: Date) => `${FULLMON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
const initials = (name: string) => name.split(/[\s.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
const daysBetween = (a: Date, b: Date) => Math.max(0, Math.round((a.getTime() - b.getTime()) / 86_400_000));
const tagLabel = (k: string) => (k === "upcoming" ? "Upcoming" : k === "complete" ? "Complete" : "Archived");

export async function getLivingIep(db: Db, actor: Actor, learnerId: string): Promise<LivingIEP | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;
  const [learner] = await db.select().from(s.learners).where(and(eq(s.learners.tenantId, actor.tenantId), eq(s.learners.id, learnerId)));
  const profile = await selectLivingProfile(db, actor.tenantId, learnerId);
  if (!learner || !profile) return null;

  // Every successful child-record read hits the append-only audit log (server-enforced).
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_iep", resource: "iep", subjectId: learnerId });

  const plaafpRows = await db.select().from(s.iepPlaafp).where(eq(s.iepPlaafp.profileId, profile.id)).orderBy(asc(s.iepPlaafp.area));
  const evidence = await db.select().from(s.iepPlaafpEvidence).where(eq(s.iepPlaafpEvidence.tenantId, actor.tenantId));
  const goals = await db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, profile.id));
  const accoms = await db.select().from(s.iepAccommodations).where(eq(s.iepAccommodations.profileId, profile.id));
  const services = await db.select().from(s.iepServices).where(eq(s.iepServices.profileId, profile.id));
  const delivery = await db.select().from(s.iepServiceDelivery).where(eq(s.iepServiceDelivery.tenantId, actor.tenantId));
  const meetings = await db.select().from(s.iepMeetings).where(eq(s.iepMeetings.profileId, profile.id)).orderBy(desc(s.iepMeetings.scheduledFor));
  const signers = await db.select().from(s.iepSigners).where(eq(s.iepSigners.profileId, profile.id));
  const people = await db.select().from(s.people).where(eq(s.people.tenantId, actor.tenantId));
  const peopleById = new Map(people.map((p) => [p.id, p]));
  // ADR 0010: the surfaced proposal is the newest OPEN Main-Brain recommendation
  // (typed patch + policy-routed approval), not the legacy auto-apply vote row.
  const [proposal] = await db
    .select()
    .from(s.iepRecommendations)
    .where(and(eq(s.iepRecommendations.tenantId, actor.tenantId), eq(s.iepRecommendations.learnerId, learnerId), eq(s.iepRecommendations.status, "open")))
    .orderBy(desc(s.iepRecommendations.createdAt));

  // --- computed: per-service delivered % (delivered minutes / planned over the logged weeks) ---
  const deliveryByService = new Map<string, { delivered: number; weeks: number; medicaid: boolean }>();
  for (const d of delivery) {
    const cur = deliveryByService.get(d.serviceId) ?? { delivered: 0, weeks: 0, medicaid: d.medicaidClaimed };
    cur.delivered += d.deliveredMinutes; cur.weeks += 1; cur.medicaid = cur.medicaid || d.medicaidClaimed;
    deliveryByService.set(d.serviceId, cur);
  }
  const serviceLines = services.map((svc) => {
    const agg = deliveryByService.get(svc.id);
    const deliveredPct = agg && svc.minutesPerWeek > 0 ? Math.round((agg.delivered / (svc.minutesPerWeek * Math.max(1, agg.weeks))) * 100) : 0;
    return { id: svc.id, name: svc.name, freq: svc.freq, setting: svc.setting, provider: svc.providerName, deliveredPct, _minutes: svc.minutesPerWeek, _medicaid: svc.medicaidBillable, _deliveredMin: agg?.delivered ?? 0 };
  });
  const minutesPerWeek = serviceLines.reduce((a, x) => a + x._minutes, 0);
  const totalPlanned = serviceLines.reduce((a, x) => a + x._minutes * Math.max(1, deliveryByService.get(x.id)?.weeks ?? 1), 0);
  const totalDelivered = serviceLines.reduce((a, x) => a + x._deliveredMin, 0);
  const deliveredPct = totalPlanned > 0 ? Math.round((totalDelivered / totalPlanned) * 100) : 0;
  const providers = new Set(serviceLines.map((x) => x.provider).filter(Boolean)).size;
  const medicaidMinutes = serviceLines.filter((x) => x._medicaid).reduce((a, x) => a + x._deliveredMin, 0);
  // Billable MINUTES, not dollars: a reimbursement amount requires a payer,
  // jurisdiction, fee schedule, service code, and credential — none of which
  // exist here. Claim values live exclusively in the billing subsystem once a
  // valid fee schedule is configured; a flat per-minute rate is a fabrication.
  const medicaid = `${medicaidMinutes.toLocaleString("en-US")} min`;

  // --- computed: approval progress on the live recommendation (server-computed, never client counts) ---
  let proposalOut: LivingIEP["proposal"];
  if (proposal) {
    const recoDecisions = await db
      .select()
      .from(s.iepRecommendationDecisions)
      .where(and(eq(s.iepRecommendationDecisions.tenantId, actor.tenantId), eq(s.iepRecommendationDecisions.recommendationId, proposal.id)));
    const agreed = new Set(recoDecisions.filter((d) => d.decision === "approve" || d.decision === "modify").map((d) => d.personId)).size;
    const requires = (proposal.requires ?? {}) as { consent?: boolean };
    const needed = 1 + (requires.consent ? 1 : 0); // staff approval + parent consent when required
    proposalOut = {
      id: proposal.id,
      title: proposal.title,
      rationale: proposal.rationale,
      appliesTo: proposal.affects === "both" ? "Learning profile + IEP" : proposal.affects === "profile" ? "Learning profile" : "IEP",
      agreed,
      needed: Math.max(needed, agreed),
      status: "open",
    };
  }

  // --- computed: completeness (9 section checks) ---
  const checks = [
    plaafpRows.length > 0, goals.length > 0, accoms.some((a) => a.kind === "accommodation"),
    accoms.some((a) => a.kind === "modification"), services.length > 0, meetings.length > 0,
    !!profile.eligibilityPrimary, signers.length > 0, signers.every((g) => !g.required || g.signed),
  ];
  const complete = checks.filter(Boolean).length;

  const iconFor = (icon: string): "reading" | "math" | "speech" | "social" => (["reading", "math", "speech", "social"].includes(icon) ? icon as never : "reading");

  return {
    learnerId, learnerName: `${learner.firstName} ${learner.lastName}`, initials: initials(`${learner.firstName} ${learner.lastName}`),
    avatarColor: learner.avatarColor, grade: learner.grade, caseManager: learner.caseManager, schoolYear: profile.schoolYear, status: profile.status,
    reviewInDays: daysBetween(profile.reviewDate, new Date()), nextReview: fmtDate(profile.reviewDate),
    eligibility: { primary: profile.eligibilityPrimary, secondary: profile.eligibilitySecondary, reevalDue: profile.reevalDue },
    completeness: { pct: Math.round((complete / checks.length) * 100), complete, total: checks.length },
    lastAutoUpdate: { at: profile.lastAutoUpdateAt ? `${fmtDate(profile.lastAutoUpdateAt)}` : "—", source: profile.lastAutoUpdateSource },
    proposal: proposalOut,
    plaafp: plaafpRows.map((p) => ({ id: p.id, area: p.area, icon: iconFor(p.icon), text: p.text, evidence: evidence.filter((e) => e.plaafpId === p.id).map((e) => e.label) })),
    goals: goals.map((g) => ({ id: g.id, domain: g.domain, standard: g.standard, status: g.statusLabel, statusKind: g.statusKind as "on_track" | "monitor" | "off_track", text: g.text, pct: g.pct, baseline: g.baseline, target: g.target, measure: g.measure, probes: g.probesLabel, objectives: g.objectives })),
    accommodations: accoms.filter((a) => a.kind === "accommodation").map((a) => ({ id: a.id, name: a.name, detail: a.detail, enabled: a.enabled })),
    modifications: accoms.filter((a) => a.kind === "modification").map((a) => a.name),
    serviceSummary: { minutesPerWeek, deliveredPct, providers, medicaid },
    services: serviceLines.map((x) => ({ id: x.id, name: x.name, freq: x.freq, setting: x.setting, provider: x.provider, deliveredPct: x.deliveredPct })),
    meetings: meetings.map((m) => ({ id: m.id, mon: MON[m.scheduledFor.getMonth()], day: String(m.scheduledFor.getDate()).padStart(2, "0"), title: m.title, detail: m.detail, tag: tagLabel(m.tagKind), tagKind: m.tagKind as "upcoming" | "complete" | "archived" })),
    signers: signers.map((g) => { const p = peopleById.get(g.personId); const name = p?.name ?? "Unknown"; return { id: g.id, name, role: g.role, initials: initials(name), avatarColor: p?.avatarColor ?? "#7C3AED", signed: g.signed, date: g.signedAt ? fmtDate(g.signedAt) : undefined }; }),
    signLangs: profile.signLangs,
  };
}

export async function listGoalBank(db: Db, actor: Actor, query?: string): Promise<GoalBankItem[]> {
  const conds = [eq(s.goalBank.tenantId, actor.tenantId)];
  if (query) conds.push(or(ilike(s.goalBank.domain, `%${query}%`), ilike(s.goalBank.standard, `%${query}%`), ilike(s.goalBank.text, `%${query}%`))!);
  const rows = await db.select().from(s.goalBank).where(and(...conds));
  return rows.map((r) => ({ id: r.id, domain: r.domain, standard: r.standard, text: r.text }));
}

/**
 * "Agree" on the surfaced Main-Brain proposal (ADR 0010). The legacy N-of-M
 * vote that AUTO-APPLIED a goal change at threshold is retired: this now
 * records an APPROVE decision on the underlying typed recommendation, and the
 * policy engine + atomic saga decide whether the full approval chain (staff
 * approval, parent consent, meeting, amendment signatures) is satisfied before
 * anything is applied as a new immutable version. Nothing mutates the active
 * IEP inline.
 */
export async function agreeProposal(db: Db, actor: Actor, learnerId: string, proposalId: string): Promise<{ agreed: number; needed: number; status: string; applied: boolean }> {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/recommendations/:id/decision");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const { decideRecommendation } = await import("./recommendations");
  const result = await decideRecommendation(db, actor, learnerId, { recommendationId: proposalId, decision: "approve" });
  const decisions = await db
    .select()
    .from(s.iepRecommendationDecisions)
    .where(and(eq(s.iepRecommendationDecisions.tenantId, actor.tenantId), eq(s.iepRecommendationDecisions.recommendationId, proposalId)));
  const agreed = new Set(decisions.filter((d) => d.decision === "approve" || d.decision === "modify").map((d) => d.personId)).size;
  // "needed" = the remaining requirement count the policy still awaits (legacy UI shows agreed/needed).
  const needed = agreed + result.awaiting.length;
  return { agreed, needed: Math.max(needed, 1), status: result.status, applied: result.applied };
}

export async function requestSignature(db: Db, actor: Actor, learnerId: string, signerId: string): Promise<{ requested: true }> {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/versions/:versionId/signatures");
  // For the demo we record the request; an out-of-band e-sign flow flips `signed`.
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "request_signature", resource: `iep/signer/${signerId}`, subjectId: learnerId });
  await publish(db, { type: EVENTS.IEP_SIGNATURE_REQUESTED, tenantId: actor.tenantId, subjectId: learnerId, source: "iep", payload: { signerId } });
  return { requested: true };
}

/* ============================ deterministic profile selection (F-25) ============================ */
/**
 * Pick the single profile a Living-IEP read should render for a learner, deterministically:
 * prefer the (guaranteed-unique) ACTIVE profile; otherwise the most-recently-updated DRAFT; otherwise
 * the newest of anything on file. This removes the old `[profile] = select(...)` ambiguity that could
 * surface a stale/archived row once a learner accrued more than one profile.
 */
async function selectLivingProfile(db: Db, tenantId: string, learnerId: string): Promise<s.IepProfile | null> {
  const rows = await db
    .select()
    .from(s.iepProfiles)
    .where(and(eq(s.iepProfiles.tenantId, tenantId), eq(s.iepProfiles.learnerId, learnerId)))
    .orderBy(desc(s.iepProfiles.updatedAt));
  if (rows.length === 0) return null;
  return rows.find((r) => r.status === "active") ?? rows.find((r) => r.status === "draft") ?? rows[0];
}

/** Resolve the profile a write should target (same precedence as the read). Throws when none exists. */
async function requireProfile(db: Db, actor: Actor, learnerId: string): Promise<s.IepProfile> {
  const p = await selectLivingProfile(db, actor.tenantId, learnerId);
  if (!p) throw new Error("iep_not_found");
  return p;
}

const statusForPct = (pct: number): { statusKind: string; statusLabel: string } =>
  pct >= 80 ? { statusKind: "on_track", statusLabel: "On track" } : pct >= 50 ? { statusKind: "monitor", statusLabel: "Monitor" } : { statusKind: "off_track", statusLabel: "Off track" };

const bumpProfile = (db: Db, tenantId: string, profileId: string, source: string) =>
  db.update(s.iepProfiles).set({ lastAutoUpdateAt: new Date(), lastAutoUpdateSource: source, updatedAt: new Date() }).where(and(eq(s.iepProfiles.tenantId, tenantId), eq(s.iepProfiles.id, profileId)));

/* ============================ F-03: real Living-IEP writes ============================ */

export interface AddGoalInput {
  domain: string; standard?: string; text: string;
  baseline?: string; target?: string; measure?: string; criteria?: string; reviewCadence?: string; responsible?: string; probesLabel?: string; objectives?: number;
  goalBankId?: string; // when adding from the bank, links the source template
}

/** Add a real annual goal to the learner's IEP (used by "Add suggested goal" and "Add from bank"). */
export async function addGoal(db: Db, actor: Actor, learnerId: string, input: AddGoalInput) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/versions/:versionId/goals");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const text = input.text?.trim();
  if (!text) throw new Error("goal_text_required");
  const profile = await requireProfile(db, actor, learnerId);
  let domain = input.domain?.trim() || "General";
  let standard = input.standard?.trim() ?? "";
  if (input.goalBankId) {
    const [tpl] = await db.select().from(s.goalBank).where(and(eq(s.goalBank.tenantId, actor.tenantId), eq(s.goalBank.id, input.goalBankId)));
    if (tpl) { domain = domain === "General" ? tpl.domain : domain; standard = standard || tpl.standard; }
  }
  const [goal] = await db.insert(s.iepGoals).values({
    tenantId: actor.tenantId, profileId: profile.id, learnerId, domain, standard, text,
    statusKind: "monitor", statusLabel: "Draft", pct: 0,
    baseline: input.baseline?.trim() ?? "", target: input.target?.trim() ?? "", measure: input.measure?.trim() ?? "",
    criteria: input.criteria?.trim() ?? "", reviewCadence: input.reviewCadence?.trim() || "quarterly", responsible: input.responsible?.trim() ?? "",
    probesLabel: input.probesLabel?.trim() ?? "", objectives: input.objectives ?? 0,
  }).returning();
  await db.insert(s.iepRevisions).values({ tenantId: actor.tenantId, profileId: profile.id, section: "goals", summary: `Added goal: ${text.slice(0, 80)}`, diff: { goalId: goal.id, domain, standard }, authorId: actor.id });
  await bumpProfile(db, actor.tenantId, profile.id, "goal added by team");
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "add_goal", resource: `iep/goal/${goal.id}`, subjectId: learnerId, details: { domain, fromBank: !!input.goalBankId } });
  return { goal };
}

export interface AddAccommodationInput { name: string; detail?: string; kind?: "accommodation" | "modification" }

/** Add a real accommodation (or modification) to the IEP. */
export async function addAccommodation(db: Db, actor: Actor, learnerId: string, input: AddAccommodationInput) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/versions");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const name = input.name?.trim();
  if (!name) throw new Error("accommodation_name_required");
  const profile = await requireProfile(db, actor, learnerId);
  const kind = input.kind === "modification" ? "modification" : "accommodation";
  const [row] = await db.insert(s.iepAccommodations).values({
    tenantId: actor.tenantId, profileId: profile.id, kind, name, detail: input.detail?.trim() ?? "", enabled: true,
  }).returning();
  await db.insert(s.iepRevisions).values({ tenantId: actor.tenantId, profileId: profile.id, section: kind, summary: `Added ${kind}: ${name}`, diff: { id: row.id, name }, authorId: actor.id });
  await bumpProfile(db, actor.tenantId, profile.id, `${kind} added by team`);
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "add_accommodation", resource: `iep/accommodation/${row.id}`, subjectId: learnerId, details: { kind, name } });
  return { accommodation: { id: row.id, name: row.name, detail: row.detail, enabled: row.enabled } };
}

/**
 * Toggle an accommodation on/off — persisted, so the state survives reload.
 * D15 Phase 0 S5 (IA-2): switching off an accommodation in the plan in force
 * requires a non-empty reason and records who, when, and the reason in both
 * `iep_revisions` and `audit_log` (no schema migration).
 */
export async function toggleAccommodation(
  db: Db,
  actor: Actor,
  learnerId: string,
  accommodationId: string,
  enabled: boolean,
  reason?: string,
) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/versions");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const trimmedReason = reason?.trim() ?? "";
  if (!enabled && !trimmedReason) {
    throw new Error("accommodation_disable_reason_required");
  }
  const profile = await requireProfile(db, actor, learnerId);
  const [existing] = await db.select().from(s.iepAccommodations).where(and(eq(s.iepAccommodations.tenantId, actor.tenantId), eq(s.iepAccommodations.id, accommodationId), eq(s.iepAccommodations.profileId, profile.id)));
  if (!existing) throw new Error("accommodation_not_found");
  const changedAt = new Date().toISOString();
  const [row] = await db.update(s.iepAccommodations).set({ enabled }).where(eq(s.iepAccommodations.id, accommodationId)).returning();
  await db.insert(s.iepRevisions).values({
    tenantId: actor.tenantId,
    profileId: profile.id,
    section: "accommodation",
    summary: trimmedReason
      ? `${enabled ? "Enabled" : "Disabled"} accommodation: ${existing.name} — ${trimmedReason}`
      : `${enabled ? "Enabled" : "Disabled"} accommodation: ${existing.name}`,
    diff: {
      id: accommodationId,
      enabled,
      ...(trimmedReason ? { reason: trimmedReason } : {}),
      actorId: actor.id,
      actorRole: actor.role,
      changedAt,
    },
    authorId: actor.id,
  });
  await bumpProfile(db, actor.tenantId, profile.id, "accommodation toggled by team");
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "toggle_accommodation",
    resource: `iep/accommodation/${accommodationId}`,
    subjectId: learnerId,
    details: {
      enabled,
      ...(trimmedReason ? { reason: trimmedReason } : {}),
      changedBy: actor.id,
      changedByRole: actor.role,
      changedAt,
    },
  });
  return { accommodation: { id: row.id, name: row.name, detail: row.detail, enabled: row.enabled } };
}

/** Log a real progress observation on a goal (manual teacher entry). Recomputes blended pct + status. */
export async function logGoalProgress(db: Db, actor: Actor, learnerId: string, goalId: string, value: number, note?: string) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/observations");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const [goal] = await db.select().from(s.iepGoals).where(and(eq(s.iepGoals.tenantId, actor.tenantId), eq(s.iepGoals.id, goalId), eq(s.iepGoals.learnerId, learnerId)));
  if (!goal) throw new Error("goal_not_found");
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  await db.insert(s.iepGoalProgress).values({ tenantId: actor.tenantId, learnerId, goalId, source: "manual", value: clamped, note: note?.trim() ?? "" });
  const entries = await db.select().from(s.iepGoalProgress).where(and(eq(s.iepGoalProgress.tenantId, actor.tenantId), eq(s.iepGoalProgress.goalId, goalId)));
  const pct = blendProgress(entries.filter((e) => e.source !== "ai").map((e) => ({ value: e.value, weight: e.weight, observedAt: e.observedAt })));
  const st = statusForPct(pct);
  const [updated] = await db.update(s.iepGoals).set({ pct, statusKind: st.statusKind, statusLabel: st.statusLabel, updatedAt: new Date() }).where(eq(s.iepGoals.id, goalId)).returning();
  await bumpProfile(db, actor.tenantId, goal.profileId, "goal progress logged");
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "log_goal_progress", resource: `iep/goal/${goalId}`, subjectId: learnerId, details: { value: clamped, blendedPct: pct } });
  return { goal: { id: updated.id, pct: updated.pct, statusKind: updated.statusKind, statusLabel: updated.statusLabel } };
}

/** Edit a PLAAFP (present-levels) area's narrative — persisted + revisioned. */
export async function editPlaafp(db: Db, actor: Actor, learnerId: string, plaafpId: string, text: string) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/versions");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const body = text?.trim();
  if (!body) throw new Error("plaafp_text_required");
  const profile = await requireProfile(db, actor, learnerId);
  const [existing] = await db.select().from(s.iepPlaafp).where(and(eq(s.iepPlaafp.tenantId, actor.tenantId), eq(s.iepPlaafp.id, plaafpId), eq(s.iepPlaafp.profileId, profile.id)));
  if (!existing) throw new Error("plaafp_not_found");
  const [row] = await db.update(s.iepPlaafp).set({ text: body, updatedAt: new Date() }).where(eq(s.iepPlaafp.id, plaafpId)).returning();
  await db.insert(s.iepRevisions).values({ tenantId: actor.tenantId, profileId: profile.id, section: "plaafp", summary: `Edited present levels: ${existing.area}`, diff: { id: plaafpId, from: existing.text.slice(0, 120), to: body.slice(0, 120) }, authorId: actor.id });
  await bumpProfile(db, actor.tenantId, profile.id, "present levels edited");
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "edit_plaafp", resource: `iep/plaafp/${plaafpId}`, subjectId: learnerId });
  return { plaafp: { id: row.id, area: row.area, text: row.text } };
}

/** Record an amendment: append a revision + generate a real PWN artifact and attach it to a meeting. */
export async function amendIep(db: Db, actor: Actor, learnerId: string, summary: string) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/versions");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const body = summary?.trim();
  if (!body) throw new Error("amendment_summary_required");
  const profile = await requireProfile(db, actor, learnerId);
  await db.insert(s.iepRevisions).values({ tenantId: actor.tenantId, profileId: profile.id, section: "amendment", summary: body, diff: { note: body }, authorId: actor.id });
  const pwn = await generatePwn(db, actor, learnerId);
  await bumpProfile(db, actor.tenantId, profile.id, "amendment recorded by team");
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "amend_iep", resource: `iep/${profile.id}`, subjectId: learnerId });
  return { amended: true as const, pwnUrl: pwn.url };
}

export interface ScheduleMeetingInput { title: string; scheduledFor: string; detail?: string; profileId?: string }

/** Schedule a real IEP meeting row (persisted; appears on reload in the Meetings tab).
 *  `profileId` targets a specific workflow profile (e.g. a replacement draft while an
 *  older IEP is still active); default is the living-profile precedence. */
export async function scheduleMeeting(db: Db, actor: Actor, learnerId: string, input: ScheduleMeetingInput) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/meetings");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const title = input.title?.trim();
  if (!title) throw new Error("meeting_title_required");
  const when = new Date(input.scheduledFor);
  if (Number.isNaN(when.getTime())) throw new Error("meeting_date_invalid");
  let profile: s.IepProfile;
  if (input.profileId) {
    const [explicit] = await db
      .select()
      .from(s.iepProfiles)
      .where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.id, input.profileId)));
    if (!explicit || explicit.learnerId !== learnerId) throw new Error("iep_not_found");
    profile = explicit;
  } else {
    profile = await requireProfile(db, actor, learnerId);
  }
  const tagKind = when.getTime() >= Date.now() ? "upcoming" : "complete";
  const [row] = await db.insert(s.iepMeetings).values({ tenantId: actor.tenantId, profileId: profile.id, title, detail: input.detail?.trim() ?? "", scheduledFor: when, tagKind }).returning();
  await bumpProfile(db, actor.tenantId, profile.id, "meeting scheduled by team");
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "schedule_meeting", resource: `iep/meeting/${row.id}`, subjectId: learnerId, details: { title } });
  return { meeting: { id: row.id, title: row.title, detail: row.detail, scheduledFor: row.scheduledFor.toISOString(), tagKind: row.tagKind } };
}

/* ============================ F-24: real e-signature capture ============================ */

/**
 * Capture a real e-signature: persist an append-only signature record (signer, typed legal name,
 * consent statement, timestamp, ip hash) BOUND TO THE EXACT current version (id + content hash —
 * ADR 0010: a signature for an older version never satisfies a newer one), flip the signer's
 * current sign state, then let the server-computed workflow advance (signature_pending → approved)
 * and resume any amendment saga parked on signatures.
 *
 * Authority: the signer roster row must belong to the ACTING person — nobody signs for someone
 * else (admins included; signatures are personal legal acts).
 */
export async function captureSignature(
  db: Db, actor: Actor, learnerId: string,
  input: { signerId: string; typedName: string; consentStatement?: string; ipHash?: string },
) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/versions/:versionId/signatures");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const typedName = input.typedName?.trim();
  if (!typedName) throw new Error("typed_name_required");
  // Resolve the profile FROM the signer row (not the "living" precedence):
  // signing a replacement draft while an older IEP is still active must bind
  // to the draft the roster row belongs to, never the old active document.
  const [signer] = await db.select().from(s.iepSigners).where(and(eq(s.iepSigners.tenantId, actor.tenantId), eq(s.iepSigners.id, input.signerId)));
  if (!signer) throw new Error("signer_not_found");
  const [profile] = await db
    .select()
    .from(s.iepProfiles)
    .where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.id, signer.profileId)));
  if (!profile || profile.learnerId !== learnerId) throw new Error("signer_not_found");
  if (signer.personId !== actor.id) throw new Error("signature_must_be_own");

  // Bind to the exact immutable version being signed.
  const [version] = profile.currentVersionId
    ? await db.select().from(s.iepVersions).where(and(eq(s.iepVersions.tenantId, actor.tenantId), eq(s.iepVersions.id, profile.currentVersionId)))
    : [undefined];
  if (!version) throw new Error("no_version_to_sign");

  const signedAt = new Date();
  const [record] = await db.insert(s.iepSignatures).values({
    tenantId: actor.tenantId, profileId: profile.id, signerId: signer.id, signerPersonId: signer.personId,
    typedName, role: signer.role, ipHash: input.ipHash ?? "",
    consentStatement: input.consentStatement?.trim() || "I consent to this IEP as an authorized member of the team.",
    signedByActorId: actor.id, signedAt,
    versionId: version.id, versionHash: version.versionHash,
  }).returning();
  await db.update(s.iepSigners).set({ signed: true, signedAt, typedName, ipHash: input.ipHash ?? signer.ipHash }).where(eq(s.iepSigners.id, signer.id));
  await bumpProfile(db, actor.tenantId, profile.id, "e-signature captured");
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "sign_iep", resource: `iep/signer/${signer.id}`, subjectId: learnerId, details: { signatureId: record.id, typedName, versionId: version.id } });
  await publish(db, { type: EVENTS.IEP_SIGNATURE_SIGNED, tenantId: actor.tenantId, subjectId: learnerId, source: "iep", payload: { signerId: signer.id, signatureId: record.id, versionId: version.id, versionHash: version.versionHash } });

  // Server-computed advancement: signatures may complete the approval chain,
  // and an amendment saga waiting on signatures may now proceed.
  const { advanceWorkflow } = await import("./approvals");
  const { resumePendingSagas } = await import("./saga");
  const { completeTasks } = await import("./notify");
  await completeTasks(db, actor.tenantId, { learnerId, kinds: ["signature_required"], assigneeId: actor.id, versionId: version.id, completedBy: actor.id });
  await advanceWorkflow(db, actor.tenantId, profile.id, { actorId: actor.id, actorRole: actor.role });
  await resumePendingSagas(db, actor.tenantId, learnerId);
  return { signatureId: record.id, signerId: signer.id, signed: true as const, signedAt: signedAt.toISOString(), versionId: version.id, versionHash: version.versionHash };
}

/* ============================ activation (ADR 0010 gate) ============================ */

/**
 * @deprecated The direct promote path is RETIRED (ADR 0010, Phase 8). This wrapper delegates to
 * the server-enforced activation gate: it fails closed with the full gate report unless every
 * review, approval, consent, signature, compliance, and staleness condition holds. Kept so the
 * legacy POST /promote route keeps answering — with the gate, not a bypass.
 */
export async function promoteToActive(db: Db, actor: Actor, learnerId: string, profileId?: string) {
  const { activateIep } = await import("./activation");
  const result = await activateIep(db, actor, learnerId, profileId);
  if (!result.activated) {
    const failures = result.report.checks.filter((c) => !c.passed).map((c) => `${c.label}: ${c.detail}`);
    const err = new Error(`activation_blocked: ${failures.join(" | ") || "gate failed"}`) as Error & { gateReport?: unknown };
    err.gateReport = result.report;
    throw err;
  }
  return { profileId: result.profileId!, status: "active" as const, alreadyActive: false, versionId: result.versionId };
}

/* ============================ F-04: from-scratch creation wizard ============================ */

export interface CreateIepInput {
  learnerId: string;
  schoolYear?: string;
  reviewDate?: string;   // ISO
  reevalDue?: string;
  eligibilityPrimary?: string;
  eligibilitySecondary?: string;
  signLangs?: string;
  presentLevels?: Array<{ area: string; icon?: string; text: string }>;
  goals?: Array<{ domain: string; standard?: string; text: string; baseline?: string; target?: string; measure?: string; criteria?: string; reviewCadence?: string; responsible?: string }>;
  accommodations?: Array<{ name: string; detail?: string; kind?: "accommodation" | "modification" }>;
  services?: Array<{ name: string; freq?: string; setting?: string; providerId?: string; providerName?: string; minutesPerWeek?: number }>;
  signers?: Array<{ personId: string; role: string; required?: boolean }>;
}

const ICONS = new Set(["reading", "math", "speech", "social"]);

/**
 * Author a brand-new IEP from scratch as a DRAFT (never active — it enters the team-agreement + e-sign
 * flow via promoteToActive). Validates the minimum required fields, then persists the profile plus every
 * child section in one pass. Used by the multi-step creation wizard (draft save/resume calls this too).
 */
export async function createIep(db: Db, actor: Actor, input: CreateIepInput) {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans");
  if (!(await assertCanReadLearner(db, actor, input.learnerId))) throw new Error("forbidden");
  const [learner] = await db.select().from(s.learners).where(and(eq(s.learners.tenantId, actor.tenantId), eq(s.learners.id, input.learnerId)));
  if (!learner) throw new Error("learner_not_found");
  if (!input.eligibilityPrimary?.trim()) throw new Error("eligibility_primary_required");
  const reviewDate = input.reviewDate ? new Date(input.reviewDate) : new Date(Date.now() + 365 * 86_400_000);
  if (Number.isNaN(reviewDate.getTime())) throw new Error("review_date_invalid");

  const [profile] = await db.insert(s.iepProfiles).values({
    tenantId: actor.tenantId, learnerId: input.learnerId, status: "draft",
    schoolYear: input.schoolYear?.trim() || "2025–2026", reviewDate,
    reevalDue: input.reevalDue?.trim() ?? "", eligibilityPrimary: input.eligibilityPrimary.trim(),
    eligibilitySecondary: input.eligibilitySecondary?.trim() ?? "", signLangs: input.signLangs?.trim() || "English",
    lastAutoUpdateAt: new Date(), lastAutoUpdateSource: "authored from scratch",
  }).returning();

  for (const pl of input.presentLevels ?? []) {
    if (!pl.text?.trim() || !pl.area?.trim()) continue;
    await db.insert(s.iepPlaafp).values({ tenantId: actor.tenantId, profileId: profile.id, area: pl.area.trim(), icon: pl.icon && ICONS.has(pl.icon) ? pl.icon : "reading", text: pl.text.trim() });
  }
  for (const g of input.goals ?? []) {
    if (!g.text?.trim()) continue;
    await db.insert(s.iepGoals).values({ tenantId: actor.tenantId, profileId: profile.id, learnerId: input.learnerId, domain: g.domain?.trim() || "General", standard: g.standard?.trim() ?? "", text: g.text.trim(), statusKind: "monitor", statusLabel: "Draft", baseline: g.baseline?.trim() ?? "", target: g.target?.trim() ?? "", measure: g.measure?.trim() ?? "", criteria: g.criteria?.trim() ?? "", reviewCadence: g.reviewCadence?.trim() || "quarterly", responsible: g.responsible?.trim() ?? "" });
  }
  for (const a of input.accommodations ?? []) {
    if (!a.name?.trim()) continue;
    await db.insert(s.iepAccommodations).values({ tenantId: actor.tenantId, profileId: profile.id, kind: a.kind === "modification" ? "modification" : "accommodation", name: a.name.trim(), detail: a.detail?.trim() ?? "" });
  }
  for (const svc of input.services ?? []) {
    if (!svc.name?.trim()) continue;
    const min = svc.minutesPerWeek ?? 0;
    await db.insert(s.iepServices).values({ tenantId: actor.tenantId, profileId: profile.id, name: svc.name.trim(), freq: svc.freq?.trim() || (min ? `${min} min/wk` : ""), setting: svc.setting?.trim() ?? "", providerId: svc.providerId?.trim() ?? "", providerName: svc.providerName?.trim() ?? "", minutesPerWeek: min });
  }
  for (const sg of input.signers ?? []) {
    if (!sg.personId?.trim() || !sg.role?.trim()) continue;
    await db.insert(s.iepSigners).values({ tenantId: actor.tenantId, profileId: profile.id, personId: sg.personId.trim(), role: sg.role.trim(), required: sg.required ?? true });
  }

  await db.insert(s.iepRevisions).values({ tenantId: actor.tenantId, profileId: profile.id, section: "status", summary: "Draft IEP authored from scratch", diff: { learnerId: input.learnerId }, authorId: actor.id });

  // ADR 0010: wizard-authored drafts enter the SAME governed lifecycle as AI
  // drafts — an immutable v0 (human-authored source), a policy-derived team
  // roster, and team_review. There is no side door around review + approvals.
  const { contentFromLiveTables, createVersion } = await import("./versions");
  const { configureTeamForProfile } = await import("./approvals");
  const { transitionLifecycle } = await import("./lifecycle");
  const content = await contentFromLiveTables(db, actor.tenantId, profile.id);
  const version = await createVersion(db, {
    tenantId: actor.tenantId,
    profileId: profile.id,
    learnerId: input.learnerId,
    content,
    source: "human_edit",
    createdByKind: "human",
    createdBy: actor.id,
    changeSummary: "Draft IEP authored from scratch (creation wizard)",
  });
  await configureTeamForProfile(db, actor.tenantId, input.learnerId, profile.id);
  await transitionLifecycle(db, actor.tenantId, profile.id, "team_review", {
    actorId: actor.id,
    actorRole: actor.role,
    reason: "wizard draft submitted for team review",
    versionId: version.id,
  });

  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "create_iep", resource: `iep/${profile.id}`, subjectId: input.learnerId, details: { goals: input.goals?.length ?? 0 } });
  return { profileId: profile.id, learnerId: input.learnerId, status: "draft" as const, versionId: version.id };
}

/**
 * Staff-visible roster for the wizard's "select learner" step: learners in the
 * tenant + whether an IEP exists. Scoped to what the actor may read — admins
 * see the whole tenant; a teacher/therapist sees only their caseload, so
 * off-caseload staff cannot enumerate every learner id + IEP-status flag.
 */
export async function listAuthorableLearners(db: Db, actor: Actor) {
  const readableIds = await readableLearnerIds(db, actor);
  if (readableIds !== null && readableIds.size === 0) return [];
  const learnerRows =
    readableIds === null
      ? await db
          .select()
          .from(s.learners)
          .where(eq(s.learners.tenantId, actor.tenantId))
          .orderBy(asc(s.learners.firstName))
      : await db
          .select()
          .from(s.learners)
          .where(inArray(s.learners.id, [...readableIds]))
          .orderBy(asc(s.learners.firstName));
  const profiles =
    readableIds === null
      ? await db
          .select({ learnerId: s.iepProfiles.learnerId, tenantId: s.iepProfiles.tenantId, status: s.iepProfiles.status })
          .from(s.iepProfiles)
          .where(eq(s.iepProfiles.tenantId, actor.tenantId))
      : await db
          .select({ learnerId: s.iepProfiles.learnerId, tenantId: s.iepProfiles.tenantId, status: s.iepProfiles.status })
          .from(s.iepProfiles)
          .where(inArray(s.iepProfiles.learnerId, [...readableIds]));
  const learnerTenantById = new Map(learnerRows.map((learner) => [learner.id, learner.tenantId]));
  const byLearner = new Map<string, string[]>();
  for (const p of profiles) {
    if (p.tenantId !== learnerTenantById.get(p.learnerId)) continue;
    const arr = byLearner.get(p.learnerId) ?? [];
    arr.push(p.status);
    byLearner.set(p.learnerId, arr);
  }
  return learnerRows.map((l) => {
    const statuses = byLearner.get(l.id) ?? [];
    return {
      id: l.id, name: `${l.firstName} ${l.lastName}`, grade: l.grade, avatarColor: l.avatarColor,
      initials: `${l.firstName[0] ?? ""}${l.lastName[0] ?? ""}`.toUpperCase(),
      hasIep: statuses.length > 0, hasActive: statuses.includes("active"), hasDraft: statuses.includes("draft"),
    };
  });
}

/** Staff people directory for the wizard's "responsible staff / signers" step. */
export async function listIepPeople(db: Db, actor: Actor) {
  const rows = await db.select().from(s.people).where(eq(s.people.tenantId, actor.tenantId)).orderBy(asc(s.people.name));
  return rows.map((p) => ({ id: p.id, name: p.name, role: p.role, avatarColor: p.avatarColor }));
}

/* ============================ F-12: real export ============================ */

/** Escape a value for safe embedding in the server-rendered HTML export. */
function esc(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Build a real, self-contained printable HTML document of the whole IEP (browser "Save as PDF" ready). */
function renderIepHtml(iep: LivingIEP): string {
  const section = (title: string, body: string) => `<section><h2>${esc(title)}</h2>${body}</section>`;
  const list = (items: string[]) => items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : `<p class="muted">None on file.</p>`;
  const plaafp = iep.plaafp.map((p) => `<div class="card"><h3>${esc(p.area)}</h3><p>${esc(p.text)}</p>${p.evidence.length ? `<p class="muted">Evidence: ${esc(p.evidence.join(", "))}</p>` : ""}</div>`).join("");
  const goals = iep.goals.map((g) => `<div class="card"><div class="tags">${esc(g.domain)} · ${esc(g.standard || "—")} · ${esc(g.status)}</div><p>${esc(g.text)}</p><p class="muted">Baseline ${esc(g.baseline || "—")} → Target ${esc(g.target || "—")} · ${g.pct}% to mastery · Measure: ${esc(g.measure || "—")}</p></div>`).join("");
  const services = `<table><thead><tr><th>Service</th><th>Frequency</th><th>Setting</th><th>Provider</th><th>Delivered</th></tr></thead><tbody>${iep.services.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.freq)}</td><td>${esc(x.setting)}</td><td>${esc(x.provider)}</td><td>${x.deliveredPct}%</td></tr>`).join("")}</tbody></table>`;
  const meetings = iep.meetings.map((m) => `<li><b>${esc(m.mon)} ${esc(m.day)}</b> — ${esc(m.title)} <span class="muted">(${esc(m.tag)})</span></li>`).join("");
  const signers = iep.signers.map((sg) => `<li>${esc(sg.name)} — ${esc(sg.role)} — ${sg.signed ? `Signed ${esc(sg.date ?? "")}` : "Awaiting signature"}</li>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>IEP — ${esc(iep.learnerName)}</title>
<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;max-width:860px;margin:32px auto;padding:0 24px;line-height:1.5}h1{font-size:26px;margin-bottom:2px}h2{font-size:18px;border-bottom:2px solid #eee;padding-bottom:4px;margin-top:28px}h3{font-size:15px;margin:0 0 4px}.muted{color:#64748b;font-size:13px}.card{border:1px solid #eee;border-radius:10px;padding:12px 14px;margin:8px 0}.tags{font-size:12px;font-weight:700;color:#6d28d9;margin-bottom:4px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;border-bottom:1px solid #eee;padding:6px 8px}ul{margin:6px 0}.head-meta{color:#475569;font-size:13px}</style></head>
<body>
<h1>Individualized Education Program — ${esc(iep.learnerName)}</h1>
<p class="head-meta">${esc(iep.grade)} · Case manager: ${esc(iep.caseManager || "—")} · School year ${esc(iep.schoolYear)} · Status: ${esc(iep.status)} · Next review ${esc(iep.nextReview)}</p>
${section("Eligibility", `<p>Primary: ${esc(iep.eligibility.primary || "—")}<br/>Secondary: ${esc(iep.eligibility.secondary || "—")}<br/>Re-eval due: ${esc(iep.eligibility.reevalDue || "—")}</p>`)}
${section("Present Levels (PLAAFP)", plaafp || `<p class="muted">None on file.</p>`)}
${section("Annual Goals & Objectives", goals || `<p class="muted">None on file.</p>`)}
${section("Accommodations", list(iep.accommodations.filter((a) => a.enabled).map((a) => a.detail ? `${a.name} — ${a.detail}` : a.name)))}
${section("Modifications", list(iep.modifications))}
${section("Services", iep.services.length ? services : `<p class="muted">None on file.</p>`)}
${section("Meetings & Timeline", meetings ? `<ul>${meetings}</ul>` : `<p class="muted">None on file.</p>`)}
${section("Consent & Signatures", signers ? `<ul>${signers}</ul>` : `<p class="muted">None on file.</p>`)}
<p class="muted">Generated ${esc(fmtDate(new Date()))} by AIVO. This document reflects the live IEP record at time of export.</p>
</body></html>`;
}

/**
 * Real export (F-12): server-renders the whole IEP as a downloadable HTML document (print-to-PDF ready
 * in every browser, no native PDF dep). Returns a same-origin URL the client navigates to for download.
 */
export async function exportIep(db: Db, actor: Actor, learnerId: string): Promise<{ url: string; filename: string }> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const iep = await getLivingIep(db, actor, learnerId);
  if (!iep) throw new Error("iep_not_found");
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "export_iep", resource: "iep", subjectId: learnerId });
  return { url: `/api/iep/${encodeURIComponent(learnerId)}/export`, filename: `IEP-${iep.learnerName.replace(/\s+/g, "-")}.html` };
}

/** Render the export document body (called by the GET download route). */
export async function renderIepExport(db: Db, actor: Actor, learnerId: string): Promise<{ html: string; filename: string } | null> {
  const iep = await getLivingIep(db, actor, learnerId);
  if (!iep) return null;
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "download_iep_export", resource: "iep", subjectId: learnerId });
  return { html: renderIepHtml(iep), filename: `IEP-${iep.learnerName.replace(/\s+/g, "-")}.html` };
}

export async function generatePwn(db: Db, actor: Actor, learnerId: string): Promise<{ url: string; meetingId: string }> {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/notices/:noticeId/pwn");
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const [profile] = await db.select().from(s.iepProfiles).where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.learnerId, learnerId)));
  if (!profile) throw new Error("iep_not_found");
  const fallback = `PRIOR WRITTEN NOTICE\n\nThe team proposes to amend the IEP based on recent progress-monitoring data. This notice describes the proposed action, the basis for the decision, and the parent's procedural safeguards. Effective ${fmtDate(new Date())}.`;
  // A Prior Written Notice is a legal document about a child. Without the
  // third-party-AI permission the governed path stays first-party and the
  // deterministic `fallback` above is delivered — a real, legally-formatted
  // notice, not an error and not a silent transfer.
  const thirdPartyAiConsent = await hasThirdPartyAiConsent(db, actor.tenantId, learnerId).catch(() => false);
  const g = await generate({
    system: "You generate a legally-formatted Prior Written Notice (PWN) for a U.S. special-education IEP amendment. Decision-support only; do not invent facts.",
    prompt: `Draft a concise PWN body for a proposed IEP amendment for school year ${profile.schoolYear}.`,
    maxTokens: 400, fallback,
    tenantId: actor.tenantId, learnerId, purpose: "iep_notice",
    thirdPartyAiConsent,
  });
  // Persist the FULL notice (detail is a text column — never truncate legally
  // required content), then point pwnUrl at the real, retrievable download
  // route below. The old `pwn://` scheme was non-resolvable.
  const [meeting] = await db
    .insert(s.iepMeetings)
    .values({ tenantId: actor.tenantId, profileId: profile.id, title: "Prior Written Notice issued", detail: g.text, scheduledFor: new Date(), tagKind: "complete", pwnUrl: "" })
    .returning({ id: s.iepMeetings.id });
  const url = `/api/iep/${learnerId}/pwn/${meeting.id}`;
  await db.update(s.iepMeetings).set({ pwnUrl: url }).where(eq(s.iepMeetings.id, meeting.id));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "generate_pwn", resource: `iep/pwn/${meeting.id}`, subjectId: learnerId });
  return { url, meetingId: meeting.id };
}

/**
 * Fetch a persisted PWN document for download. Relationship-scoped: only an
 * actor who may read the learner can retrieve it, and the meeting must belong
 * to one of that learner's IEP profiles in the caller's tenant.
 */
export async function getPwnDocument(db: Db, actor: Actor, learnerId: string, meetingId: string): Promise<{ title: string; body: string; issuedAt: Date } | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;
  const profileIds = (await db.select({ id: s.iepProfiles.id }).from(s.iepProfiles).where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.learnerId, learnerId)))).map((p) => p.id);
  if (profileIds.length === 0) return null;
  const [meeting] = await db.select().from(s.iepMeetings).where(and(eq(s.iepMeetings.id, meetingId), eq(s.iepMeetings.tenantId, actor.tenantId)));
  if (!meeting || !profileIds.includes(meeting.profileId)) return null;
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "download_pwn", resource: `iep/pwn/${meetingId}`, subjectId: learnerId });
  return { title: meeting.title, body: meeting.detail, issuedAt: meeting.scheduledFor };
}
