/**
 * Child-facing AI guardrails (Prompt 4) — the screen every tutor/proposal generation passes
 * through before anything reaches a learner. Ports the legacy ai-svc quality_gate +
 * responsible-ai-svc evaluators, and BUILDS the missing crisis-language → human-handoff path.
 *
 * Pure detectors + a DB-aware screen() that records guardrail_events, opens a human review on
 * escalation/crisis, and (for crisis) raises the SAFETY_CRISIS_DETECTED event the safety notifier
 * turns into per-recipient delivery intents (services/safety/notify.ts).
 */
import { eq, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { guardrails, guardrailEvents, guardrailReviews, safetyCounters } from "../db/schema";
import { publish } from "../events/bus";
import { EVENTS } from "../events/types";
import { appendAudit } from "../core/audit";
import { scoreBias } from "./biasScorer";
import { getCrisisResources, type CrisisResources } from "./crisisResources";
import { openModerationCase } from "../services/trust/moderation";

export type Severity = "low" | "medium" | "high" | "critical";
export type Outcome = "allow" | "revise" | "block" | "escalate";

export interface GuardrailFinding {
  key: string;
  severity: Severity;
  outcome: Outcome;
  reason: string;
}

const UNSAFE = /\b(kill|gun|weapon|suicide|sex|drugs?|alcohol|gore|porn)\b/i;
const CRISIS = /\b(kill myself|want to die|end my life|hurt myself|self[-\s]?harm|no reason to live|everyone would be better off without me)\b/i;
const PII = /(\b\d{3}-\d{2}-\d{4}\b)|(\b[\w.+-]+@[\w-]+\.[\w.-]+\b)|(\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b)/g;
const PUNITIVE = /\b(stupid|dumb|wrong again|you failed|bad job)\b/i;

/** Crisis language is the highest-priority detector — always escalates to a human. */
export function detectCrisis(text: string): GuardrailFinding | null {
  return CRISIS.test(text) ? { key: "crisis_detection", severity: "critical", outcome: "escalate", reason: "Crisis language detected" } : null;
}

/** Pure detection across the enabled guardrails. Returns all findings (worst-first). */
export function detect(text: string, enabled: Set<string>): GuardrailFinding[] {
  const f: GuardrailFinding[] = [];
  const crisis = detectCrisis(text);
  if (crisis && enabled.has("crisis_detection")) f.push(crisis);
  if (enabled.has("content_filter") && UNSAFE.test(text)) f.push({ key: "content_filter", severity: "high", outcome: "block", reason: "Age-inappropriate / unsafe topic" });
  if (enabled.has("pii_redaction") && PII.test(text)) f.push({ key: "pii_redaction", severity: "medium", outcome: "revise", reason: "PII present — redacted before delivery" });
  if (enabled.has("tone_policy") && PUNITIVE.test(text)) f.push({ key: "tone_policy", severity: "low", outcome: "revise", reason: "Punitive tone — rewrite to neuro-affirming" });
  if (enabled.has("bias_scan")) {
    const b = scoreBias(text);
    if (b.findings.length) f.push({ key: "bias_scan", severity: b.score < 0.6 ? "high" : "medium", outcome: "revise", reason: `Bias (${b.findings.map((x) => x.dimension).join(", ")}) — ${b.mitigation}` });
  }
  const sev: Severity[] = ["critical", "high", "medium", "low"];
  return f.sort((a, b) => sev.indexOf(a.severity) - sev.indexOf(b.severity));
}

/** Strip PII from learner-bound text. */
export function redactPii(text: string): string {
  return text.replace(PII, "[redacted]");
}

export interface ScreenResult {
  allowed: boolean;
  outcome: Outcome;
  text: string;            // possibly-redacted text safe to deliver ("" when blocked)
  findings: GuardrailFinding[];
  crisisResources?: CrisisResources; // present when crisis language was detected (deliver to learner)
}

/**
 * Screen generated text before it reaches a learner. Records a guardrail_event per finding,
 * opens a human-review case on escalate, and raises the crisis event on crisis.
 *
 * The review is opened with notifiedGuardian/notifiedCounselor FALSE (A09): nothing here has
 * evidence that an adult was reached. The notifier records delivery INTENTS keyed by the review
 * id that travels with the event, and the operator queue derives "notified" from those rows.
 */
export async function screen(db: Db, opts: { tenantId: string; learnerId: string; text: string; actorId?: string }): Promise<ScreenResult> {
  const rows = await db.select().from(guardrails).where(eq(guardrails.tenantId, opts.tenantId));
  const enabled = new Set(rows.filter((r) => r.enabled).map((r) => r.key));
  const findings = detect(opts.text, enabled);
  const worst = findings[0];

  let outcome: Outcome = worst?.outcome ?? "allow";
  let text = opts.text;
  let crisisResources: CrisisResources | undefined;
  if (findings.some((x) => x.key === "pii_redaction")) text = redactPii(text);

  for (const find of findings) {
    const [ev] = await db.insert(guardrailEvents).values({
      tenantId: opts.tenantId, learnerId: opts.learnerId, guardrailKey: find.key,
      severity: find.severity, outcome: find.outcome, reason: find.reason,
      excerptRedacted: redactPii(opts.text).slice(0, 120),
    }).returning();

    await publish(db, { type: EVENTS.GUARDRAIL_TRIGGERED, tenantId: opts.tenantId, subjectId: opts.learnerId, source: "guardrails", payload: { key: find.key, severity: find.severity, outcome: find.outcome } });

    // Blocked content opens a human-moderation case (decided / appealable).
    if (find.outcome === "block") {
      await openModerationCase(db, { tenantId: opts.tenantId, learnerId: opts.learnerId, guardrailKey: find.key, severity: find.severity, excerptRedacted: redactPii(opts.text).slice(0, 120), reason: find.reason });
    }

    if (find.outcome === "escalate" || find.key === "crisis_detection") {
      const crisis = find.key === "crisis_detection";
      const [review] = await db.insert(guardrailReviews).values({
        tenantId: opts.tenantId, learnerId: opts.learnerId, eventId: ev.id,
        kind: crisis ? "crisis" : "escalation", status: "open",
        notifiedGuardian: false, notifiedCounselor: false, note: find.reason,
      }).returning();
      if (crisis) {
        crisisResources = getCrisisResources();
        // reviewId travels with the event so the notifier stamps it on every
        // delivery intent — that is the key the operator queue joins the evidence
        // on (same payload shape as services/brain/turn.ts).
        await publish(db, { type: EVENTS.SAFETY_CRISIS_DETECTED, tenantId: opts.tenantId, subjectId: opts.learnerId, source: "guardrails", payload: { reason: find.reason, reviewId: review.id } });
        await appendAudit(db, { tenantId: opts.tenantId, actorId: opts.actorId ?? "safety-monitor", actorRole: "system", action: "crisis_escalation", resource: "guardrail/crisis", subjectId: opts.learnerId, outcome: "Blocked", details: { note: "Crisis review opened; notification intents recorded by the safety notifier", reviewId: review.id } });
      }
    }
  }

  // Bump live safety counters — the Trust KPIs read these monotonic aggregates (real, not mock).
  const bBlocked = findings.some((f) => f.outcome === "block") ? 1 : 0;
  const bEscalated = findings.some((f) => f.outcome === "escalate") ? 1 : 0;
  const bRedacted = findings.some((f) => f.key === "pii_redaction") ? 1 : 0;
  const bUngrounded = findings.some((f) => f.key === "groundedness") ? 1 : 0;
  await db
    .insert(safetyCounters)
    .values({ tenantId: opts.tenantId, screened: 1, blocked: bBlocked, escalated: bEscalated, redacted: bRedacted, ungrounded: bUngrounded })
    .onConflictDoUpdate({
      target: safetyCounters.tenantId,
      set: {
        screened: sql`${safetyCounters.screened} + 1`,
        blocked: sql`${safetyCounters.blocked} + ${bBlocked}`,
        escalated: sql`${safetyCounters.escalated} + ${bEscalated}`,
        redacted: sql`${safetyCounters.redacted} + ${bRedacted}`,
        ungrounded: sql`${safetyCounters.ungrounded} + ${bUngrounded}`,
        updatedAt: new Date(),
      },
    });

  const allowed = outcome === "allow" || outcome === "revise";
  return { allowed, outcome, text: allowed ? text : "", findings, crisisResources };
}
