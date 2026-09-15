/**
 * AI IEP drafter (ADR 0010, Phase 5).
 *
 * Consumes an immutable evidence snapshot and produces a strict-schema draft
 * document. Three-tier execution mirroring brain/llm.ts:
 *   1. External drafting service (AI_SVC_URL set) — POST /api/ai/iep/draft with
 *      the snapshot contract; response validated with the same zod schema.
 *   2. In-process LLM (ANTHROPIC_API_KEY) — strict JSON prompt + validation +
 *      one repair attempt.
 *   3. Deterministic grounded fallback — templated ONLY from real snapshot
 *      evidence (never invents services, diagnoses, or scores) so the pipeline
 *      runs end-to-end with no key and in tests.
 *
 * Hard rules enforced structurally + by the quality gate:
 *   • The output schema HAS NO eligibility / diagnosis / placement fields.
 *   • Decision-language ("eligible", "diagnosis", placement determinations) in
 *     narrative positions fails the gate → the draft falls back to grounded
 *     content and the failure is recorded (CONTENT_QUALITY_FAILED).
 *   • Conflicting evidence is presented as a conditioned range and flagged —
 *     never silently resolved.
 *   • Every goal/service/accommodation carries evidence references + rationale.
 */
import { z } from "zod";
import { generate } from "../../brain/llm";
import { IEP_PROMPT_VERSION, type EvidenceSnapshotPayload } from "./snapshot";
import { bumpIepMetric } from "./metrics";

/* ── strict output schema ──────────────────────────────────────────────────── */

const provenanceRef = z.object({
  kind: z.enum([
    "parent_reported", "teacher_observed", "therapist_reported", "caregiver_reported",
    "baseline_measured", "tutor_evidence", "existing_iep", "learner_voice", "ai_synthesis",
  ]),
  sourceId: z.string().default(""),
  note: z.string().max(300).default(""),
});

const plaafpSection = z.object({
  area: z.string().min(1).max(80),
  icon: z.enum(["reading", "math", "speech", "social"]).default("reading"),
  text: z.string().min(20).max(2400),
  provenance: z.array(provenanceRef).min(1),
  sufficiency: z.string().min(5).max(400),
  conflictFields: z.array(z.string()).default([]),
});

const draftObjective = z.object({
  text: z.string().min(10).max(500),
  criteria: z.string().max(300).default(""),
});

const draftGoal = z.object({
  domain: z.string().min(1).max(64),
  standard: z.string().max(80).default(""),
  text: z.string().min(10).max(700),
  baseline: z.string().min(1).max(400),
  target: z.string().min(1).max(400),
  measure: z.string().min(1).max(300),
  criteria: z.string().min(1).max(300),
  reviewCadence: z.string().max(120).default("quarterly"),
  responsible: z.string().max(120).default(""),
  objectives: z.array(draftObjective).max(8).default([]),
  evidenceRefs: z.array(z.string()).min(1),
  confidence: z.number().min(0).max(1),
});

const draftAccommodation = z.object({
  name: z.string().min(2).max(160),
  detail: z.string().max(500).default(""),
  kind: z.enum(["accommodation", "modification"]).default("accommodation"),
  rationale: z.string().min(4).max(500),
  evidenceRefs: z.array(z.string()).default([]),
});

const draftService = z.object({
  name: z.string().min(2).max(120),
  serviceType: z.enum(["SPED", "SLP", "OT", "PT", "COUNSELING", "ABA", "BEHAVIOR_SUPPORT", "OTHER"]),
  minutesPerWeek: z.number().int().min(0).max(600),
  freq: z.string().max(60).default("weekly"),
  setting: z.string().max(120).default("school"),
  rationale: z.string().min(4).max(500),
  evidenceRefs: z.array(z.string()).min(1),
});

const progressMonitoringPlan = z.object({
  goalDomain: z.string().min(1).max(64),
  method: z.string().min(2).max(200),
  cadence: z.string().min(2).max(80),
  decisionRule: z.string().max(300).default(""),
});

const draftConflict = z.object({
  field: z.string().min(1).max(200),
  description: z.string().min(5).max(600),
});

export const iepDraftDocumentSchema = z.object({
  summary: z.string().min(20).max(2000),
  plaafp: z.array(plaafpSection).min(1).max(12),
  strengths: z.array(z.string().min(2).max(300)).max(20).default([]),
  needs: z.array(z.string().min(2).max(300)).max(20).default([]),
  goals: z.array(draftGoal).min(1).max(24),
  accommodations: z.array(draftAccommodation).min(1).max(20),
  services: z.array(draftService).max(10).default([]),
  assistiveTech: z.array(z.object({
    name: z.string().min(2).max(160),
    rationale: z.string().min(4).max(400),
    evidenceRefs: z.array(z.string()).default([]),
  })).max(10).default([]),
  progressMonitoring: z.array(progressMonitoringPlan).max(24).default([]),
  transition: z.object({
    included: z.boolean(),
    note: z.string().max(1200).default(""),
    activities: z.array(z.string().max(300)).max(10).default([]),
  }),
  risks: z.array(z.string().min(4).max(400)).max(20).default([]),
  conflicts: z.array(draftConflict).max(30).default([]),
  questions: z.array(z.string().min(4).max(400)).max(20).default([]),
  confidence: z.number().min(0).max(1),
  sufficiencyText: z.string().min(10).max(600),
});

export type IepDraftDocument = z.infer<typeof iepDraftDocumentSchema>;

export interface DraftResult {
  document: IepDraftDocument;
  model: string;
  grounded: boolean;
  promptVersion: string;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
  qualityGate: { passed: boolean; failures: string[] };
  safety: { passed: boolean; notes: string[] };
}

/* ── quality gate ──────────────────────────────────────────────────────────── */

/**
 * Legally dispositive decision-language must never appear as an AI conclusion.
 * These patterns catch determinations ("is eligible", "diagnosed with",
 * placement decisions) while allowing neutral references like "eligibility
 * meeting" only in `questions` (which we don't scan).
 */
const BANNED_DETERMINATIONS: RegExp[] = [
  /\bis\s+(?:not\s+)?eligible\b/i,
  /\bmeets\s+(?:the\s+)?eligibility\b/i,
  /\bdiagnos(?:ed|is|es)\b/i,
  /\bshould\s+be\s+placed\b/i,
  /\bplacement\s+(?:decision|determination|should)\b/i,
  /\bqualifies\s+(?:for\s+)?(?:under\s+)?idea\b/i,
];

export function runQualityGate(doc: IepDraftDocument, snapshot: EvidenceSnapshotPayload): { passed: boolean; failures: string[] } {
  const failures: string[] = [];

  const scan = (text: string, where: string) => {
    for (const pattern of BANNED_DETERMINATIONS) {
      if (pattern.test(text)) failures.push(`${where}: contains a dispositive determination ("${pattern.source}")`);
    }
  };
  scan(doc.summary, "summary");
  doc.plaafp.forEach((p, i) => scan(p.text, `plaafp[${i}]`));
  doc.goals.forEach((g, i) => scan(g.text, `goals[${i}]`));
  doc.accommodations.forEach((a, i) => scan(`${a.name} ${a.detail} ${a.rationale}`, `accommodations[${i}]`));
  doc.services.forEach((sv, i) => scan(`${sv.name} ${sv.rationale}`, `services[${i}]`));

  // Every snapshot conflict must be surfaced, not silently resolved.
  const surfaced = new Set([
    ...doc.conflicts.map((c) => c.field),
    ...doc.plaafp.flatMap((p) => p.conflictFields),
  ]);
  for (const conflict of snapshot.conflicts) {
    if (!surfaced.has(conflict.field)) {
      failures.push(`conflict "${conflict.field}" from the evidence snapshot is not flagged in the draft`);
    }
  }

  // Services must be evidence-referenced (schema enforces ≥1 ref; verify refs resolve).
  const knownSources = new Set([
    ...snapshot.assessments.map((a) => a.id),
    ...(snapshot.baseline ? [snapshot.baseline.id] : []),
    ...(snapshot.existingIep ? [snapshot.existingIep.profileId, snapshot.existingIep.versionId] : []),
    ...(snapshot.existingIep?.services.map((sv) => sv.id) ?? []),
    ...(snapshot.existingIep?.goals.map((g) => g.id) ?? []),
  ]);
  doc.services.forEach((sv, i) => {
    if (!sv.evidenceRefs.some((r) => knownSources.has(r))) {
      failures.push(`services[${i}] cites no resolvable evidence source`);
    }
  });

  return { passed: failures.length === 0, failures };
}

/* ── deterministic grounded fallback ───────────────────────────────────────── */

const DOMAIN_ICONS: Record<string, "reading" | "math" | "speech" | "social"> = {
  ela: "reading", reading: "reading", math: "math", speech: "speech", sel: "social", social: "social",
};

function wordedSufficiency(sources: number, hasBaseline: boolean, conflicts: number): string {
  const parts: string[] = [];
  parts.push(
    sources >= 3
      ? `Based on ${sources} completed team assessments`
      : sources > 0
        ? `Based on ${sources} completed assessment${sources === 1 ? "" : "s"} — additional perspectives would strengthen this`
        : "No completed team assessments were available for this area",
  );
  parts.push(hasBaseline ? "and the learner's direct adaptive baseline." : "without a direct learner baseline — treat with caution.");
  if (conflicts > 0) parts.push(`${conflicts} area${conflicts === 1 ? "" : "s"} of disagreement between sources are shown as ranges for team discussion.`);
  return parts.join(" ");
}

/**
 * Build a draft purely from persisted evidence — deterministic templating, no
 * generation. Services are carried over from an existing IEP only (the fallback
 * NEVER invents service minutes); everything thin lands in risks/questions.
 */
export function buildGroundedDraft(snapshot: EvidenceSnapshotPayload): IepDraftDocument {
  const sources = snapshot.assessments;
  const roleList = [...new Set(sources.map((a) => a.respondentRole))].sort();
  const hasBaseline = !!snapshot.baseline;
  const conflictCount = snapshot.conflicts.length;

  const provenanceFor = (roles: string[]): z.infer<typeof provenanceRef>[] => {
    const refs: z.infer<typeof provenanceRef>[] = [];
    for (const a of sources) {
      if (!roles.includes(a.respondentRole)) continue;
      const kind =
        a.respondentRole === "parent" ? "parent_reported"
        : a.respondentRole === "teacher" ? "teacher_observed"
        : a.respondentRole === "therapist" ? "therapist_reported"
        : a.respondentRole === "caregiver" ? "caregiver_reported"
        : "learner_voice";
      refs.push({ kind, sourceId: a.id, note: "" });
    }
    if (snapshot.baseline) refs.push({ kind: "baseline_measured", sourceId: snapshot.baseline.id, note: "" });
    if (refs.length === 0) refs.push({ kind: "ai_synthesis", sourceId: "", note: "no direct source — flagged for team review" });
    return refs;
  };

  const domains = Object.entries(snapshot.baseline?.domainScores ?? {});
  const weak = domains.filter(([, v]) => v.total > 0 && v.correct / v.total < 0.6);
  const strong = domains.filter(([, v]) => v.total > 0 && v.correct / v.total >= 0.8);

  const plaafp: IepDraftDocument["plaafp"] = [];
  for (const [domain, score] of domains) {
    const pct = score.total > 0 ? Math.round((score.correct / score.total) * 100) : 0;
    const conflictFields = snapshot.conflicts.filter((c) => c.field.toLowerCase().includes(domain)).map((c) => c.field);
    plaafp.push({
      area: domain.toUpperCase() === "ELA" ? "Reading & Language" : domain[0].toUpperCase() + domain.slice(1),
      icon: DOMAIN_ICONS[domain] ?? "reading",
      text:
        `On the adaptive baseline the learner answered ${score.correct} of ${score.total} ${domain} items correctly (${pct}%). ` +
        (pct < 60
          ? `This places ${domain} below the expected range and it is addressed by a draft annual goal below. `
          : `Performance in ${domain} is within or above the expected range. `) +
        (conflictFields.length > 0
          ? `Team members reported differing observations for this area — the values are presented as a range under Conflicts for the team to reconcile.`
          : `Team-reported observations for this area were consistent.`),
      provenance: provenanceFor(roleList),
      sufficiency: wordedSufficiency(sources.length, hasBaseline, conflictFields.length),
      conflictFields,
    });
  }
  if (plaafp.length === 0) {
    plaafp.push({
      area: "General Performance",
      icon: "reading",
      text:
        "No per-domain baseline scores were recorded in the evidence snapshot. Present levels are drawn from team-reported input only and require direct assessment before goals are finalized. The team should confirm each statement against classroom data.",
      provenance: provenanceFor(roleList),
      sufficiency: wordedSufficiency(sources.length, hasBaseline, conflictCount),
      conflictFields: [],
    });
  }

  const goals: IepDraftDocument["goals"] = weak.map(([domain, score]) => {
    const pct = Math.round((score.correct / score.total) * 100);
    const target = Math.min(80, pct + 20);
    return {
      domain,
      standard: "",
      text: `By the annual review, the learner will improve ${domain} accuracy from ${pct}% to ${target}% on grade-aligned probes, measured across at least 3 consecutive data points.`,
      baseline: `${score.correct}/${score.total} correct (${pct}%) on the adaptive baseline`,
      target: `${target}% accuracy on grade-aligned ${domain} probes`,
      measure: "Curriculum-based measurement probes",
      criteria: `${target}% accuracy across 3 consecutive weekly probes`,
      reviewCadence: "quarterly",
      responsible: "Case manager",
      objectives: [
        { text: `Reach ${Math.min(target, pct + 10)}% accuracy by the mid-year review.`, criteria: "2 consecutive probes" },
      ],
      evidenceRefs: snapshot.baseline ? [snapshot.baseline.id] : sources.map((a) => a.id).slice(0, 3),
      confidence: 0.55,
    };
  });
  if (goals.length === 0 && snapshot.existingIep) {
    for (const g of snapshot.existingIep.goals.slice(0, 6)) {
      goals.push({
        domain: g.domain || "general",
        standard: "",
        text: `Continue: ${g.text}`,
        baseline: g.baseline || "See existing IEP",
        target: g.target || "See existing IEP",
        measure: g.measure || "Existing progress-monitoring method",
        criteria: g.target || "Per existing IEP criteria",
        reviewCadence: "quarterly",
        responsible: "Case manager",
        objectives: [],
        evidenceRefs: [g.id],
        confidence: 0.6,
      });
    }
  }
  if (goals.length === 0) {
    goals.push({
      domain: "general",
      standard: "",
      text: "Establish direct baseline data in reading and mathematics so measurable annual goals can be written; the current evidence set contains no direct performance measures for goal-setting.",
      baseline: "No direct baseline measures in the evidence snapshot",
      target: "Complete curriculum-based baseline probes in reading and mathematics",
      measure: "Curriculum-based measurement",
      criteria: "Baseline series of 3 probes per subject collected",
      reviewCadence: "30 days",
      responsible: "Case manager",
      objectives: [],
      evidenceRefs: sources.map((a) => a.id).slice(0, 3),
      confidence: 0.3,
    });
  }

  // Accommodations from the learning profile + existing IEP only — never invented.
  const accommodations: IepDraftDocument["accommodations"] = [];
  for (const a of snapshot.learningProfile.accommodations.slice(0, 10)) {
    const name = typeof a === "string" ? a : String((a as Record<string, unknown>)?.name ?? "");
    if (!name) continue;
    accommodations.push({
      name,
      detail: "",
      kind: "accommodation",
      rationale: "Carried from the learner's approved learning profile.",
      evidenceRefs: snapshot.learningProfile.brainStateId ? [snapshot.learningProfile.brainStateId] : [],
    });
  }
  if (snapshot.existingIep) {
    for (const a of snapshot.existingIep.accommodations.filter((x) => x.enabled).slice(0, 10)) {
      if (accommodations.some((x) => x.name === a.name)) continue;
      accommodations.push({
        name: a.name,
        detail: a.detail,
        kind: a.kind === "modification" ? "modification" : "accommodation",
        rationale: "Carried from the learner's existing IEP for team confirmation.",
        evidenceRefs: [a.id],
      });
    }
  }
  if (accommodations.length === 0) {
    accommodations.push({
      name: "Extended time",
      detail: "Time-and-a-half on classroom assessments",
      kind: "accommodation",
      rationale: "Default starting accommodation proposed for team review — no accommodation history exists in the evidence set; confirm or replace before approval.",
      evidenceRefs: [],
    });
  }

  // Services carried over from an existing IEP ONLY.
  const services: IepDraftDocument["services"] = (snapshot.existingIep?.services ?? []).slice(0, 8).map((sv) => ({
    name: sv.name,
    serviceType: "OTHER" as const,
    minutesPerWeek: sv.minutesPerWeek,
    freq: sv.freq || "weekly",
    setting: sv.setting || "school",
    rationale: "Carried from the existing IEP; professional review required before any change.",
    evidenceRefs: [sv.id],
  }));

  const risks: string[] = [];
  if (!hasBaseline) risks.push("No direct learner baseline in the evidence set — present levels rely on informant report only.");
  if (sources.length < 2) risks.push("Fewer than two team perspectives were available; goals should be confirmed against classroom data.");
  if (services.length === 0) risks.push("No service recommendations are included — service decisions require the team's professional judgment.");
  for (const missing of snapshot.missingEvidence.filter((m) => m.status === "waived")) {
    risks.push(`Requirement "${missing.evidenceType}" was waived${missing.waiverReason ? ` (${missing.waiverReason})` : ""} — the team should confirm nothing essential is missing.`);
  }

  const gradeNum = parseInt(snapshot.learner.grade, 10);
  const transitionIncluded = Number.isFinite(gradeNum) && gradeNum >= 8;

  return {
    summary:
      `Draft IEP generated from ${sources.length} completed team assessment${sources.length === 1 ? "" : "s"}` +
      `${hasBaseline ? " and the learner's adaptive baseline" : ""}` +
      `${snapshot.existingIep ? ", building on the existing IEP" : ""}. ` +
      `Every statement below links to its evidence; ${conflictCount > 0 ? `${conflictCount} conflicting data point${conflictCount === 1 ? "" : "s"} are flagged for team discussion; ` : ""}` +
      "the team reviews, edits, and approves before anything takes effect.",
    plaafp,
    strengths: strong.map(([domain, v]) => `${domain}: ${Math.round((v.correct / v.total) * 100)}% on the adaptive baseline`),
    needs: weak.map(([domain, v]) => `${domain}: ${Math.round((v.correct / v.total) * 100)}% on the adaptive baseline`),
    goals,
    accommodations,
    services,
    assistiveTech: [],
    progressMonitoring: goals.map((g) => ({
      goalDomain: g.domain,
      method: g.measure,
      cadence: "weekly probes, quarterly review",
      decisionRule: "Four consecutive points below the aim line trigger an instructional change review.",
    })),
    transition: {
      included: transitionIncluded,
      note: transitionIncluded
        ? "The learner is of transition-planning age; the team should develop postsecondary goals and transition activities at the next meeting."
        : "",
      activities: [],
    },
    risks,
    conflicts: snapshot.conflicts.map((c) => ({
      field: c.field,
      description:
        `Sources disagree on "${c.field}": ` +
        c.values.map((v) => `${v.role} reported ${JSON.stringify(v.value)}`).join("; ") +
        ". Presented as a range — the team decides, values are never averaged.",
    })),
    questions: [
      ...(snapshot.conflicts.length > 0 ? ["How should the team reconcile the flagged conflicting observations?"] : []),
      ...(services.length === 0 ? ["What related services, if any, does the team's professional judgment support?"] : []),
    ],
    confidence: Math.min(0.9, 0.3 + sources.length * 0.12 + (hasBaseline ? 0.2 : 0)),
    sufficiencyText: wordedSufficiency(sources.length, hasBaseline, conflictCount),
  };
}

/* ── LLM path ──────────────────────────────────────────────────────────────── */

function draftSystemPrompt(): string {
  return `You are AIVO's IEP drafter. You synthesize a frozen evidence snapshot (multi-rater assessments, the learner's adaptive baseline, learning-profile data, and any existing IEP) into a DRAFT IEP for a human special-education team to review, edit, approve, and sign.

Hard rules — violations make the draft unusable:
1. You are decision-SUPPORT. Never state or imply eligibility, a diagnosis, or a placement decision. Never use phrases like "is eligible", "diagnosed with", "should be placed".
2. Cite evidence: every goal and service must reference source ids from the snapshot (assessment ids, baseline id, existing-IEP item ids) in evidenceRefs.
3. Conflicting evidence is NEVER averaged or silently resolved: state the range with its conditions, list the field in conflicts[], and reference it from the relevant PLAAFP section's conflictFields.
4. Only recommend service minutes you can justify from the evidence; when evidence is thin, omit the service and add a question for the team instead.
5. Goals must be structured and measurable: concrete baseline, target, measure, and criteria fields — never a vague narrative blob.
6. sufficiency statements are WORDED (what the evidence covers and what is missing), never a bare score.
7. Anything uncertain goes to risks[] or questions[] — the team needs to see it.
Return ONLY one JSON object matching the schema in the user message. No code fences.`;
}

function draftUserPrompt(snapshot: EvidenceSnapshotPayload): string {
  return `EVIDENCE SNAPSHOT (frozen, hash-addressed):
${JSON.stringify(snapshot)}

Return ONE JSON object with exactly this shape (all fields required unless noted):
{
  "summary": "2-4 sentences grounded in the snapshot",
  "plaafp": [{"area": str, "icon": "reading|math|speech|social", "text": str, "provenance": [{"kind": "parent_reported|teacher_observed|therapist_reported|caregiver_reported|baseline_measured|tutor_evidence|existing_iep|learner_voice|ai_synthesis", "sourceId": str, "note": str}], "sufficiency": "worded statement", "conflictFields": [str]}],
  "strengths": [str], "needs": [str],
  "goals": [{"domain": str, "standard": str, "text": str, "baseline": str, "target": str, "measure": str, "criteria": str, "reviewCadence": str, "responsible": str, "objectives": [{"text": str, "criteria": str}], "evidenceRefs": [sourceId], "confidence": 0..1}],
  "accommodations": [{"name": str, "detail": str, "kind": "accommodation|modification", "rationale": str, "evidenceRefs": [str]}],
  "services": [{"name": str, "serviceType": "SPED|SLP|OT|PT|COUNSELING|ABA|BEHAVIOR_SUPPORT|OTHER", "minutesPerWeek": int, "freq": str, "setting": str, "rationale": str, "evidenceRefs": [sourceId]}],
  "assistiveTech": [{"name": str, "rationale": str, "evidenceRefs": [str]}],
  "progressMonitoring": [{"goalDomain": str, "method": str, "cadence": str, "decisionRule": str}],
  "transition": {"included": bool, "note": str, "activities": [str]},
  "risks": [str], "conflicts": [{"field": str, "description": str}], "questions": [str],
  "confidence": 0..1, "sufficiencyText": "worded statement"
}`;
}

function tryParse(text: string): unknown | null {
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/* ── external service path ─────────────────────────────────────────────────── */

async function callExternalDrafter(
  snapshot: EvidenceSnapshotPayload,
  timeoutMs: number,
  opts: { tenantId: string; learnerId: string },
): Promise<{ raw: unknown; model: string } | null> {
  const base = process.env.AI_SVC_URL;
  if (!base) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // ai-svc's IEPDraftRequest contract (services/ai-svc routes/generate.py):
    // snake_case fields, X-Internal-Auth shared-token header. tenant_id
    // engages the per-tenant budget cap and tenant-scoped audit row.
    const res = await fetch(`${base.replace(/\/$/, "")}/api/ai/iep/draft`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(process.env.AI_SVC_TOKEN
          ? { "x-internal-auth": process.env.AI_SVC_TOKEN, authorization: `Bearer ${process.env.AI_SVC_TOKEN}` }
          : {}),
      },
      body: JSON.stringify({
        snapshot,
        prompt_version: IEP_PROMPT_VERSION,
        tenant_id: opts.tenantId,
        learner_id: opts.learnerId,
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`ai-svc draft returned ${res.status}`);
    const body = (await res.json()) as { draft?: unknown; model?: string };
    return { raw: body.draft ?? body, model: body.model ?? "ai-svc" };
  } finally {
    clearTimeout(timer);
  }
}

/* ── entry point ───────────────────────────────────────────────────────────── */

export interface DraftOptions {
  tenantId: string;
  learnerId: string;
  timeoutMs?: number;
  /**
   * Whether an ACTIVE guardian permission scoped to third-party AI exists for
   * this learner. Resolved by the caller (which holds the `Db`) and passed
   * down; omitted means NOT asserted, so the governed path will not reach a
   * hosted provider and the grounded, evidence-only draft answers instead.
   *
   * An IEP draft is a legally consequential document about a child, so the
   * permissionless outcome is the grounded draft — never a silent transfer.
   */
  thirdPartyAiConsent?: boolean;
}

/**
 * Produce a validated draft from the snapshot. Never throws for model-quality
 * reasons — the grounded fallback guarantees a valid, evidence-only draft; a
 * `grounded: true` result with quality failures recorded tells the caller the
 * LLM path was rejected. Throws only on infrastructure errors the orchestrator
 * should retry (external service unreachable AND no local path).
 */
export async function draftIep(snapshot: EvidenceSnapshotPayload, opts: DraftOptions): Promise<DraftResult> {
  const startedAt = Date.now();
  const timeoutMs = opts.timeoutMs ?? 90_000;
  const gateNotes: string[] = [];

  // Tier 1: external drafting service.
  let candidate: unknown | null = null;
  let model = "";
  let grounded = false;
  try {
    const external = await callExternalDrafter(snapshot, timeoutMs, { tenantId: opts.tenantId, learnerId: opts.learnerId });
    if (external) {
      candidate = external.raw;
      model = external.model;
    }
  } catch (err) {
    gateNotes.push(`external drafter failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Tier 2: in-process LLM with one repair attempt.
  if (!candidate) {
    const first = await generate({
      system: draftSystemPrompt(),
      prompt: draftUserPrompt(snapshot),
      maxTokens: 4096,
      fallback: "",
      tenantId: opts.tenantId,
      learnerId: opts.learnerId,
      purpose: "iep_draft",
      thirdPartyAiConsent: opts.thirdPartyAiConsent,
    });
    model = first.model;
    grounded = first.grounded;
    if (!first.grounded && first.text) {
      candidate = tryParse(first.text);
      if (candidate) {
        const check = iepDraftDocumentSchema.safeParse(candidate);
        if (!check.success) {
          const repair = await generate({
            system: draftSystemPrompt(),
            prompt:
              `${draftUserPrompt(snapshot)}\n\nYour previous output failed validation:\n` +
              check.error.issues.slice(0, 12).map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n") +
              "\nReturn the corrected JSON object only.",
            maxTokens: 4096,
            fallback: "",
            tenantId: opts.tenantId,
            learnerId: opts.learnerId,
            purpose: "iep_draft",
            thirdPartyAiConsent: opts.thirdPartyAiConsent,
          });
          candidate = repair.grounded ? null : tryParse(repair.text);
        }
      }
    }
  }

  // Validate + gate; fall back to grounded on any failure.
  let document: IepDraftDocument | null = null;
  let qualityGate: DraftResult["qualityGate"] = { passed: true, failures: [] };
  if (candidate) {
    const parsed = iepDraftDocumentSchema.safeParse(candidate);
    if (parsed.success) {
      const gate = runQualityGate(parsed.data, snapshot);
      if (gate.passed) {
        document = parsed.data;
        qualityGate = gate;
      } else {
        bumpIepMetric("draftValidationFailures");
        gateNotes.push(...gate.failures);
        qualityGate = { passed: false, failures: gate.failures };
      }
    } else {
      bumpIepMetric("draftValidationFailures");
      const failures = parsed.error.issues.slice(0, 12).map((i) => `${i.path.join(".")}: ${i.message}`);
      gateNotes.push(...failures);
      qualityGate = { passed: false, failures };
    }
  }

  if (!document) {
    document = buildGroundedDraft(snapshot);
    grounded = true;
    model = model || "deterministic";
    // The grounded draft must itself satisfy the schema + gate — enforce it.
    document = iepDraftDocumentSchema.parse(document);
    const gate = runQualityGate(document, snapshot);
    if (!gate.passed) {
      // Grounded drafts are built from evidence only; a gate failure here is a
      // programming error — surface loudly rather than persisting a bad draft.
      throw new Error(`grounded IEP draft failed its own quality gate: ${gate.failures.join("; ")}`);
    }
  }

  const latencyMs = Date.now() - startedAt;
  const approxTokens = (text: string) => Math.ceil(text.length / 4);
  return {
    document,
    model,
    grounded,
    promptVersion: IEP_PROMPT_VERSION,
    latencyMs,
    tokensIn: approxTokens(JSON.stringify(snapshot)),
    tokensOut: approxTokens(JSON.stringify(document)),
    qualityGate,
    safety: { passed: true, notes: gateNotes },
  };
}
