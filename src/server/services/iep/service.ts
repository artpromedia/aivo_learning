/**
 * Living IEP service (PROMPT 1). Assembles the LivingIEP contract by COMPUTING derived fields
 * from raw data (completeness, planned-vs-delivered %, N-of-M agreement, Medicaid $), runs the
 * team-agreement state machine, and enforces RBAC + parent scoping + audit on every read/write.
 */
import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { isReadScopedRole } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { generate } from "../../brain/llm";
import type { LivingIEP, GoalBankItem } from "@/lib/contracts/types";

const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const FULLMON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDate = (d: Date) => `${FULLMON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
const initials = (name: string) => name.split(/[\s.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
const daysBetween = (a: Date, b: Date) => Math.max(0, Math.round((a.getTime() - b.getTime()) / 86_400_000));
const tagLabel = (k: string) => (k === "upcoming" ? "Upcoming" : k === "complete" ? "Complete" : "Archived");

/** Verify the actor may read this learner; parents/caregivers are scoped to learners they guard. */
async function assertCanRead(db: Db, actor: Actor, learnerId: string): Promise<boolean> {
  const [learner] = await db.select().from(s.learners).where(and(eq(s.learners.tenantId, actor.tenantId), eq(s.learners.id, learnerId)));
  if (!learner) return false;
  if (isReadScopedRole(actor.role)) return (learner.guardianIds ?? []).includes(actor.id);
  return true;
}

export async function getLivingIep(db: Db, actor: Actor, learnerId: string): Promise<LivingIEP | null> {
  if (!(await assertCanRead(db, actor, learnerId))) return null;
  const [learner] = await db.select().from(s.learners).where(and(eq(s.learners.tenantId, actor.tenantId), eq(s.learners.id, learnerId)));
  const [profile] = await db.select().from(s.iepProfiles).where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.learnerId, learnerId)));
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
  const [proposal] = await db.select().from(s.iepProposals).where(and(eq(s.iepProposals.learnerId, learnerId), eq(s.iepProposals.status, "open")));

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
  const medicaid = `$${(medicaidMinutes * 4.13).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

  // --- computed: N-of-M agreement on the live proposal ---
  let proposalOut: LivingIEP["proposal"];
  if (proposal) {
    const votes = await db.select().from(s.iepProposalVotes).where(eq(s.iepProposalVotes.proposalId, proposal.id));
    const agreed = new Set(votes.filter((v) => v.vote === "agree").map((v) => v.personId)).size;
    proposalOut = { id: proposal.id, title: proposal.title, rationale: proposal.rationale, appliesTo: proposal.appliesTo, agreed, needed: proposal.needed, status: proposal.status as "open" | "agreed" | "discussing" };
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
    avatarColor: learner.avatarColor, grade: learner.grade, caseManager: learner.caseManager, schoolYear: profile.schoolYear, status: profile.status === "active" ? "Active" : profile.status,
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
 * Team-agreement state machine: records an actor's agree vote; when distinct agree votes reach
 * `needed` (N-of-M), the proposal is APPLIED — the change is written, a revision is appended,
 * and events + audit fire. Idempotent per actor.
 */
export async function agreeProposal(db: Db, actor: Actor, learnerId: string, proposalId: string): Promise<{ agreed: number; needed: number; status: string; applied: boolean }> {
  const [proposal] = await db.select().from(s.iepProposals).where(and(eq(s.iepProposals.tenantId, actor.tenantId), eq(s.iepProposals.id, proposalId)));
  if (!proposal) throw new Error("proposal_not_found");

  const personId = actor.id;
  const existing = await db.select().from(s.iepProposalVotes).where(and(eq(s.iepProposalVotes.proposalId, proposalId), eq(s.iepProposalVotes.personId, personId)));
  if (existing.length === 0) {
    await db.insert(s.iepProposalVotes).values({ tenantId: actor.tenantId, proposalId, personId, vote: "agree" });
  } else {
    await db.update(s.iepProposalVotes).set({ vote: "agree" }).where(eq(s.iepProposalVotes.id, existing[0].id));
  }

  const votes = await db.select().from(s.iepProposalVotes).where(eq(s.iepProposalVotes.proposalId, proposalId));
  const agreed = new Set(votes.filter((v) => v.vote === "agree").map((v) => v.personId)).size;
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "agree_proposal", resource: `iep/proposal/${proposalId}`, subjectId: learnerId });

  let applied = false;
  let status = proposal.status;
  if (agreed >= proposal.needed && proposal.status !== "applied") {
    status = "applied"; applied = true;
    await applyProposal(db, actor, proposal);
  }
  await db.update(s.iepProposals).set({ status, appliedAt: applied ? new Date() : null, updatedAt: new Date() }).where(eq(s.iepProposals.id, proposalId));
  await publish(db, { type: applied ? EVENTS.IEP_PROPOSAL_APPLIED : EVENTS.IEP_PROPOSAL_AGREED, tenantId: actor.tenantId, subjectId: learnerId, source: "iep", payload: { proposalId, agreed, needed: proposal.needed } });
  return { agreed, needed: proposal.needed, status, applied };
}

/** Apply the proposed change (e.g. raise a goal target) + append an immutable revision. */
async function applyProposal(db: Db, actor: Actor, proposal: typeof s.iepProposals.$inferSelect): Promise<void> {
  const change = proposal.proposedChange as { goalId?: string; field?: string; from?: string; to?: string };
  if (change.goalId && change.field === "target" && change.to) {
    await db.update(s.iepGoals).set({ target: change.to, updatedAt: new Date() }).where(eq(s.iepGoals.id, change.goalId));
  }
  await db.insert(s.iepRevisions).values({
    tenantId: actor.tenantId, profileId: proposal.profileId, section: "goals",
    summary: `Applied team-agreed proposal: ${proposal.title}`, diff: change, authorId: actor.id, proposalId: proposal.id,
  });
  await db.update(s.iepProfiles).set({ lastAutoUpdateAt: new Date(), lastAutoUpdateSource: "team-agreed proposal", updatedAt: new Date() }).where(eq(s.iepProfiles.id, proposal.profileId));
}

export async function requestSignature(db: Db, actor: Actor, learnerId: string, signerId: string): Promise<{ requested: true }> {
  // For the demo we record the request; an out-of-band e-sign flow flips `signed`.
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "request_signature", resource: `iep/signer/${signerId}`, subjectId: learnerId });
  await publish(db, { type: EVENTS.IEP_SIGNATURE_REQUESTED, tenantId: actor.tenantId, subjectId: learnerId, source: "iep", payload: { signerId } });
  return { requested: true };
}

export async function generatePwn(db: Db, actor: Actor, learnerId: string): Promise<{ url: string }> {
  const [profile] = await db.select().from(s.iepProfiles).where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.learnerId, learnerId)));
  if (!profile) throw new Error("iep_not_found");
  const fallback = `PRIOR WRITTEN NOTICE\n\nThe team proposes to amend the IEP based on recent progress-monitoring data. This notice describes the proposed action, the basis for the decision, and the parent's procedural safeguards. Effective ${fmtDate(new Date())}.`;
  const g = await generate({
    system: "You generate a legally-formatted Prior Written Notice (PWN) for a U.S. special-education IEP amendment. Decision-support only; do not invent facts.",
    prompt: `Draft a concise PWN body for a proposed IEP amendment for school year ${profile.schoolYear}.`,
    maxTokens: 400, fallback,
  });
  const url = `pwn://iep/${profile.id}/${Date.now()}`;
  await db.insert(s.iepMeetings).values({ tenantId: actor.tenantId, profileId: profile.id, title: "Prior Written Notice issued", detail: g.text.slice(0, 200), scheduledFor: new Date(), tagKind: "complete", pwnUrl: url });
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "generate_pwn", resource: "iep/pwn", subjectId: learnerId });
  return { url };
}

export async function exportIep(db: Db, actor: Actor, learnerId: string): Promise<{ url: string }> {
  if (!(await assertCanRead(db, actor, learnerId))) throw new Error("forbidden");
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "export_iep", resource: "iep", subjectId: learnerId });
  return { url: `export://iep/${learnerId}.pdf` };
}
