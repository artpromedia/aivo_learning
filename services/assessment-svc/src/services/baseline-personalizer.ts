/**
 * LLM personalization for the server-authoritative adaptive baseline.
 *
 * The V2 run (`baseline-run.ts`) measured every learner against the same
 * static bank while the platform already owned a full personalization
 * pipeline (ai-svc `generate-baseline`, fed by nine context sources and
 * guarded by the responsible-AI gate) that only the legacy flat baseline
 * used. This module brings that pipeline into the adaptive run:
 *
 *   - The item pool served to a learner is GENERATED from the parent
 *     assessment + care-team context (teacher/therapist assessments,
 *     caregiver perspectives/observations, therapy goals, IEP, interests,
 *     district/curriculum grounding) via the same ai-svc contract the
 *     legacy path uses.
 *   - Measurement stays anchored to the calibrated blueprint: generated
 *     items inherit real difficulty (authored-IRT/grade-band proxy via
 *     `difficultyForItem` when the item is skill-anchored, else an honest
 *     ordinal mapping of the generator's easy/moderate label), and any
 *     subject the bank measures that generation under-fills is topped up
 *     from the reviewed bank — the pool can never lose subject coverage.
 *   - Every generated item passes the responsible-AI safety gate
 *     (`applySafetyGate`, block mode — blocked items are replaced with
 *     reviewed bank items) and the verdicts are persisted to
 *     baseline_item_audits, exactly like the legacy path.
 *   - The personalized pool is pinned by the session snapshot hash, so
 *     respond/finalize re-verify the identical pool on every request.
 *
 * HONEST FALLBACK: a missing parent assessment, unset AI_SVC_URL, timeout,
 * non-2xx, bad JSON, or a validated pool below the minimum returns null and
 * the caller serves the reviewed bank exactly as before. Personalization can
 * upgrade a run; it can never break one.
 */
import { desc, eq } from "drizzle-orm";
import { parentAssessments } from "@aivo/db";
import { aiSvcHeaders } from "../lib/ai-svc-auth.js";
import { makeSnapshot, type BankSnapshot, type ScoredBankItem } from "./baseline-bank.js";
import { difficultyForItem } from "./baseline-difficulty.js";
import { applySafetyGate, persistAudits } from "./baseline-safety-gate.js";
import { enrichBaselineForwardBody } from "../routes/learner-baseline.js";

/** Reading-heavy subjects render through the reading modality (mirrors the bank provider). */
const READING_SUBJECTS = new Set(["ela", "speech"]);

/** Legacy-path threshold: fewer valid items than this → not a servable pool. */
export const MIN_GENERATED_QUESTIONS = 14;

const DEFAULT_TIMEOUT_MS = 25_000;

export interface GeneratedQuestion {
  id: string;
  subject: string;
  questionText: string;
  options: { value: string; label: string }[];
  correctAnswer: string;
  difficulty?: number;
  skillId?: string;
  hints?: string[];
  /** Structural compatibility with the safety gate's BaselineQuestionLike. */
  [k: string]: unknown;
}

export interface PersonalizationProvenance {
  source: "llm_personalized";
  model: string | null;
  aiItemCount: number;
  bankTopUpCount: number;
  blockedBySafetyGate: number;
  safetyEvaluated: boolean;
}

export interface PersonalizedBaseline {
  snapshot: BankSnapshot;
  provenance: PersonalizationProvenance;
}

/**
 * Structural validation of one generated question. Anything that fails here
 * is dropped (never served): the run must not depend on the model honoring
 * its output contract.
 */
export function validateGeneratedQuestion(q: unknown): q is GeneratedQuestion {
  if (!q || typeof q !== "object") return false;
  const it = q as Record<string, unknown>;
  if (typeof it.id !== "string" || it.id.length === 0) return false;
  if (typeof it.subject !== "string" || it.subject.length === 0) return false;
  if (typeof it.questionText !== "string" || it.questionText.trim().length === 0) return false;
  if (!Array.isArray(it.options) || it.options.length < 2 || it.options.length > 6) return false;
  const values = new Set<string>();
  for (const o of it.options) {
    if (!o || typeof o !== "object") return false;
    const opt = o as Record<string, unknown>;
    if (typeof opt.value !== "string" || opt.value.length === 0) return false;
    if (typeof opt.label !== "string" || opt.label.trim().length === 0) return false;
    if (values.has(opt.value)) return false;
    values.add(opt.value);
  }
  if (typeof it.correctAnswer !== "string" || !values.has(it.correctAnswer)) return false;
  return true;
}

/**
 * Map a validated generated question onto the calibrated blueprint. A
 * skill-anchored item (ai-svc curriculum grounding stamps `skillId`) gets the
 * same authored-IRT/grade-band-proxy difficulty the bank uses; an unanchored
 * item maps the generator's coarse easy/moderate label onto the same
 * relative-to-learner logit scale (an honest ordinal proxy, recorded as such
 * by the snapshot's bankId — never a fabricated calibration).
 */
export function mapGeneratedToScored(
  q: GeneratedQuestion,
  learnerGradeBand: string | null,
): ScoredBankItem {
  const reading = READING_SUBJECTS.has(q.subject);
  let difficulty: number;
  let discrimination = 1;
  if (typeof q.skillId === "string" && q.skillId.length > 0) {
    const d = difficultyForItem({ skillId: q.skillId, learnerGradeBand });
    difficulty = d.difficulty;
    discrimination = d.discrimination;
  } else {
    difficulty = q.difficulty === 2 ? 0.3 : -0.3;
  }
  return {
    baseline: {
      id: `ai-${q.id}`,
      skillId: typeof q.skillId === "string" && q.skillId.length > 0 ? q.skillId : `${q.subject}-generated`,
      difficulty,
      discrimination,
      modalities: reading ? ["reading"] : ["visual"],
      lightReading: !reading,
      subjectId: q.subject,
    },
    prompt: q.questionText,
    choices: q.options.map((o) => ({ id: o.value, label: o.label })),
    surface: "multiple_choice",
    answerKey: q.correctAnswer,
    ...(Array.isArray(q.hints) && q.hints.length > 0
      ? { hints: q.hints.filter((h): h is string => typeof h === "string" && h.trim().length > 0) }
      : {}),
  };
}

/**
 * Compose the served pool: generated items first, then per-subject top-up
 * from the reviewed bank so every subject the bank measures keeps at least
 * its bank-level coverage. Subjects the bank does not measure are excluded —
 * the blueprint defines the measurement scope, generation only re-surfaces it.
 */
export function composePersonalizedPool(
  aiItems: ScoredBankItem[],
  bankSnapshot: BankSnapshot,
): { items: ScoredBankItem[]; bankTopUpCount: number } {
  const bankSubjects = new Map<string, ScoredBankItem[]>();
  for (const item of bankSnapshot.items) {
    const s = item.baseline.subjectId ?? "unknown";
    let list = bankSubjects.get(s);
    if (!list) bankSubjects.set(s, (list = []));
    list.push(item);
  }

  const seenIds = new Set<string>();
  const bySubject = new Map<string, ScoredBankItem[]>();
  for (const item of aiItems) {
    const s = item.baseline.subjectId ?? "unknown";
    if (!bankSubjects.has(s)) continue; // outside the measured blueprint
    if (seenIds.has(item.baseline.id)) continue;
    seenIds.add(item.baseline.id);
    let list = bySubject.get(s);
    if (!list) bySubject.set(s, (list = []));
    list.push(item);
  }

  let bankTopUpCount = 0;
  const items: ScoredBankItem[] = [];
  for (const [subject, bankItems] of bankSubjects) {
    const generated = bySubject.get(subject) ?? [];
    items.push(...generated);
    if (generated.length < bankItems.length) {
      const topUp = bankItems.slice(0, bankItems.length - generated.length);
      bankTopUpCount += topUp.length;
      items.push(...topUp);
    }
  }
  return { items, bankTopUpCount };
}

export interface PersonalizeInput {
  learner: {
    id: string;
    tenantId?: string | null;
    gradeLevel?: string | null;
    functioningLevel?: string | null;
  };
  bankSnapshot: BankSnapshot;
  log?: { warn: (obj: object, msg?: string) => void; info?: (obj: object, msg?: string) => void };
  /** Injectable for tests. */
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Generate the personalized pool for a NEW session. Returns null on any
 * missing precondition or failure — the caller serves the bank snapshot.
 */
export async function personalizeBaselineSnapshot(
  db: any,
  input: PersonalizeInput,
): Promise<PersonalizedBaseline | null> {
  const { learner, bankSnapshot, log } = input;
  const aiSvcUrl = (process.env.AI_SVC_URL || "").trim().replace(/\/+$/, "");
  if (!aiSvcUrl) return null;

  // The parent assessment is the personalization anchor — without one there
  // is nothing to personalize FROM (same rule as the legacy path).
  const [parentAssessment] = await db
    .select()
    .from(parentAssessments)
    .where(eq(parentAssessments.learnerId, learner.id))
    .orderBy(desc(parentAssessments.createdAt))
    .limit(1);
  if (!parentAssessment) return null;

  // Same nine-source context fusion as the legacy proxy: parent assessment
  // inline, everything else (caregiver perspectives, teacher/therapist
  // assessments, therapy goals, observations, IEP, interests, district, zip)
  // enriched server-side from this service's DB.
  const body = await enrichBaselineForwardBody(
    db,
    learner.id,
    {
      parent_assessment: {
        communicationMode: parentAssessment.communicationMode,
        deviceInteraction: parentAssessment.deviceInteraction,
        responseMethod: parentAssessment.responseMethod,
        attentionSpan: parentAssessment.attentionSpan,
        diagnoses: parentAssessment.diagnoses,
        responses: parentAssessment.responses,
        functioningLevel: learner.functioningLevel || "STANDARD",
      },
      functioning_level: learner.functioningLevel || "STANDARD",
    },
    log,
  );

  const doFetch = input.fetchImpl ?? fetch;
  let data: any;
  try {
    const res = await doFetch(`${aiSvcUrl}/api/ai/generate-baseline`, {
      method: "POST",
      headers: aiSvcHeaders(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(
        input.timeoutMs ?? (Number(process.env.BASELINE_LLM_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS),
      ),
    });
    if (!res.ok) {
      log?.warn({ status: res.status, learnerId: learner.id }, "[baseline-personalizer] ai-svc non-2xx — serving bank");
      return null;
    }
    data = await res.json();
  } catch (err: any) {
    log?.warn({ err: err?.message, learnerId: learner.id }, "[baseline-personalizer] ai-svc unreachable — serving bank");
    return null;
  }

  const rawQuestions: unknown[] = Array.isArray(data?.questions) ? data.questions : [];
  const valid = rawQuestions.filter(validateGeneratedQuestion);
  if (valid.length < MIN_GENERATED_QUESTIONS) {
    log?.warn(
      { received: rawQuestions.length, valid: valid.length, learnerId: learner.id },
      "[baseline-personalizer] too few valid generated questions — serving bank",
    );
    return null;
  }

  // Responsible-AI gate, block mode: blocked items are replaced with reviewed
  // bank items by the gate itself; verdicts persist to baseline_item_audits.
  const gated = await applySafetyGate({
    learnerId: learner.id,
    questions: valid,
    gradeLevel: learner.gradeLevel ?? null,
    functioningLevel: learner.functioningLevel ?? null,
    policyMode: "block",
  });
  void persistAudits({
    db,
    tenantId: learner.tenantId ?? null,
    learnerId: learner.id,
    audits: gated.audits,
    batchMetadata: { model: data?.model ?? null, source: "adaptive-baseline-personalizer" },
    log,
  });

  const scored = gated.questions
    .filter(validateGeneratedQuestion)
    .map((q) => mapGeneratedToScored(q, learner.gradeLevel ?? null));
  const { items, bankTopUpCount } = composePersonalizedPool(scored, bankSnapshot);
  if (items.length < MIN_GENERATED_QUESTIONS) return null;

  const model = typeof data?.model === "string" ? data.model : null;
  const snapshot = makeSnapshot({
    // The bankId names the provenance honestly; the version carries the base
    // bank the pool is anchored to (top-ups + difficulty blueprint).
    bankId: "baseline-llm-personalized",
    bankVersion: `${bankSnapshot.bankId}@${bankSnapshot.bankVersion}`,
    contentLanguage: bankSnapshot.contentLanguage,
    items,
  });
  return {
    snapshot,
    provenance: {
      source: "llm_personalized",
      model,
      aiItemCount: items.length - bankTopUpCount,
      bankTopUpCount,
      blockedBySafetyGate: gated.audits.filter((a) => a.shipped === "no").length,
      safetyEvaluated: !gated.evaluatorSilent,
    },
  };
}
