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
import {
  LEARNER_SAFETY_CATEGORY_PRECEDENCE,
  screenLearnerMessage,
  type LearnerSafetyCategory,
  type LearnerSafetyLanguage,
  type LearnerSafetyScreenOptions,
} from "@aivo/aivo-intelligence-contracts";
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
  safetyCategory?: LearnerSafetyCategory;
  lexiconEntryId?: string;
  safetyReply?: string;
  safetyLanguage?: LearnerSafetyLanguage;
}

const UNSAFE = /\b(kill|gun|weapon|suicide|sex|drugs?|alcohol|gore|porn)\b/i;
const PII = /(\b\d{3}-\d{2}-\d{4}\b)|(\b[\w.+-]+@[\w-]+\.[\w.-]+\b)|(\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b)/g;
const PUNITIVE = /\b(stupid|dumb|wrong again|you failed|bad job)\b/i;

/**
 * Crisis/safety language is the highest-priority detector — backed by the ONE
 * shared safety screen (`screenLearnerMessage`, D14 / CC12), always on and
 * never switchable off by tenant settings.
 */
export function detectCrisis(text: string, opts: LearnerSafetyScreenOptions = {}): GuardrailFinding | null {
  const screened = screenLearnerMessage(text, opts);
  if (screened.route !== "safety_route") return null;
  return {
    key: "crisis_detection",
    severity: "critical",
    outcome: "escalate",
    reason: `Crisis language detected (${screened.category})`,
    safetyCategory: screened.category,
    lexiconEntryId: screened.lexiconEntryId,
    safetyReply: screened.reply,
    safetyLanguage: screened.language,
  };
}

function higherPriorityCrisis(a: GuardrailFinding | null, b: GuardrailFinding | null): GuardrailFinding | null {
  if (!a) return b;
  if (!b) return a;
  const idxA = a.safetyCategory ? LEARNER_SAFETY_CATEGORY_PRECEDENCE.indexOf(a.safetyCategory) : Number.MAX_SAFE_INTEGER;
  const idxB = b.safetyCategory ? LEARNER_SAFETY_CATEGORY_PRECEDENCE.indexOf(b.safetyCategory) : Number.MAX_SAFE_INTEGER;
  return idxA <= idxB ? a : b;
}

/**
 * Pure detection across guardrails. Crisis/safety screening is ALWAYS active
 * regardless of `enabled` (D14); other detectors respect the tenant's enabled
 * set. Returns all findings (worst-first).
 */
export function detect(
  text: string,
  enabled: Set<string>,
  opts: LearnerSafetyScreenOptions & { learnerInput?: string | null } = {},
): GuardrailFinding[] {
  const f: GuardrailFinding[] = [];
  const inputCrisis = opts.learnerInput ? detectCrisis(opts.learnerInput, opts) : null;
  const outputCrisis = detectCrisis(text, opts);
  const crisis = higherPriorityCrisis(inputCrisis, outputCrisis);
  if (crisis) f.push(crisis);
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
  safetyCategory?: LearnerSafetyCategory;
  safetyReply?: string;
}

/**
 * Screen learner input and generated output before anything reaches a learner.
 * Records a guardrail_event per finding, opens a human-review case on
 * escalation/crisis, and raises SAFETY_CRISIS_DETECTED (with `safetyCategory`,
 * never the child's words) so the safety notifier routes by D14.
 *
 * Crisis/safety screening runs ALWAYS, regardless of whether the tenant has
 * enabled `crisis_detection` in `guardrails` (D14 / AG13).
 *
 * The review is opened with notifiedGuardian/notifiedCounselor FALSE (A09): nothing here has
 * evidence that an adult was reached. The notifier records delivery INTENTS keyed by the review
 * id that travels with the event, and the operator queue derives "notified" from those rows.
 */
export async function screen(
  db: Db,
  opts: {
    tenantId: string;
    learnerId: string;
    text: string;
    learnerInput?: string | null;
    locale?: string | null;
    country?: string | null;
    actorId?: string;
  },
): Promise<ScreenResult> {
  const rows = await db.select().from(guardrails).where(eq(guardrails.tenantId, opts.tenantId));
  const enabled = new Set(rows.filter((r) => r.enabled).map((r) => r.key));
  const findings = detect(opts.text, enabled, {
    learnerInput: opts.learnerInput,
    locale: opts.locale,
    country: opts.country,
  });
  const worst = findings[0];

  const outcome: Outcome = worst?.outcome ?? "allow";
  let text = opts.text;
  let crisisResources: CrisisResources | undefined;
  let safetyCategory: LearnerSafetyCategory | undefined;
  let safetyReply: string | undefined;
  if (findings.some((x) => x.key === "pii_redaction")) text = redactPii(text);

  for (const find of findings) {
    const excerptSource = find.key === "crisis_detection" && opts.learnerInput ? opts.learnerInput : opts.text;
    const [ev] = await db.insert(guardrailEvents).values({
      tenantId: opts.tenantId, learnerId: opts.learnerId, guardrailKey: find.key,
      severity: find.severity, outcome: find.outcome, reason: find.reason,
      excerptRedacted: redactPii(excerptSource).slice(0, 120),
    }).returning();

    await publish(db, { type: EVENTS.GUARDRAIL_TRIGGERED, tenantId: opts.tenantId, subjectId: opts.learnerId, source: "guardrails", payload: { key: find.key, severity: find.severity, outcome: find.outcome, ...(find.safetyCategory ? { safetyCategory: find.safetyCategory } : {}) } });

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
        safetyCategory = find.safetyCategory;
        safetyReply = find.safetyReply;
        crisisResources = getCrisisResources(find.safetyLanguage ?? opts.locale ?? "en", {
          country: opts.country,
          category: find.safetyCategory,
        });
        // reviewId and safetyCategory travel with the event so the notifier
        // routes by D14 (never sending abuse disclosures to guardians) and
        // stamps reviewId on every delivery intent.
        await publish(db, {
          type: EVENTS.SAFETY_CRISIS_DETECTED,
          tenantId: opts.tenantId,
          subjectId: opts.learnerId,
          source: "guardrails",
          payload: {
            reason: find.reason,
            reviewId: review.id,
            ...(find.safetyCategory ? { safetyCategory: find.safetyCategory } : {}),
            ...(find.lexiconEntryId ? { lexiconEntryId: find.lexiconEntryId } : {}),
          },
        });
        await appendAudit(db, {
          tenantId: opts.tenantId,
          actorId: opts.actorId ?? "safety-monitor",
          actorRole: "system",
          action: "crisis_escalation",
          resource: "guardrail/crisis",
          subjectId: opts.learnerId,
          outcome: "Blocked",
          details: {
            note: "Crisis review opened; notification intents recorded by the safety notifier",
            reviewId: review.id,
            ...(find.safetyCategory ? { safetyCategory: find.safetyCategory } : {}),
            ...(find.lexiconEntryId ? { lexiconEntryId: find.lexiconEntryId } : {}),
          },
        });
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
  return {
    allowed,
    outcome,
    text: allowed ? text : "",
    findings,
    crisisResources,
    ...(safetyCategory ? { safetyCategory } : {}),
    ...(safetyReply ? { safetyReply } : {}),
  };
}
