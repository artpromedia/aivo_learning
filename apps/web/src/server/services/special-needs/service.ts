/**
 * Special Needs interventions (S4) — dyslexia (Orton-Gillingham/VAKT/Elkonin), SLP articulation,
 * executive-function chunking, and SEL emotion check-in. Ports the domain LOGIC from the legacy
 * `aivo-agentic-ai-platform` services (scope/sequence, SMART/phoneme hierarchy, EF chunking, SEL
 * vocabulary) into TS on the in-app backend. Learner-facing: a learner participates in their OWN
 * session; staff/guardians may drive it for learners in scope. Every attempt is tenant-scoped +
 * audited; dyslexia feeds brain mastery, SLP feeds the IEP speech goal.
 *
 * SLP scoring has no real ASR wired yet and this surface captures no audio to send one — recording
 * a trial honestly refuses instead of fabricating a score (see `scoringAvailable` and PORT-NOTES).
 */
import { and, desc, eq, gte } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { type Actor, isReadScopedRole } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { readingItemFor, type ReadingLevel } from "./reading-sequence";
import { getReadingMasteryRecheck } from "./recheck";
import { PHONEMES, CUEING_LEVELS, targetForProgress, phonemeByTarget, MASTERY_CRITERION, MASTERY_TRIALS, type CueLevel, type ErrorType } from "./phonemes";
import type { SpecialNeedsData, DyslexiaSession, SlpSession, EfPlan, SelCheckin, EfStep, SelEmotionCode, SelCheckinEntry } from "@/lib/contracts/types";

/** Learner participates in their OWN session; read-scoped roles use guardianIds; staff/admin tenant-scoped. */
export async function canParticipate(db: Db, actor: Actor, learnerId: string): Promise<boolean> {
  if (actor.role === "learner") return actor.id === learnerId; // self only — no cross-learner access
  if (isReadScopedRole(actor.role)) return assertCanReadLearner(db, actor, learnerId);
  return assertCanReadLearner(db, actor, learnerId);
}

// ---- Dyslexia (Orton-Gillingham L3 /sh/ lesson; ported scope/sequence) ----
const DYS_GATE = 80;
const VAKT = [
  { icon: "👁️", label: "See", mode: "letters glow" },
  { icon: "👂", label: "Hear", mode: "sound plays" },
  { icon: "✍️", label: "Trace", mode: "finger-write" },
  { icon: "🧱", label: "Build", mode: "tap to blend" },
];
const DYS_ADAPTS = [
  { level: "L1–L2", detail: "1 sound, large boxes, audio-first", levels: ["L1", "L2"] },
  { level: "L3", detail: "3 sounds, blend prompt", levels: ["L3"] },
  { level: "L4–L5", detail: "Multisyllable, timed fluency", levels: ["L4", "L5"] },
];
const readingMastery = (levels: unknown): number => {
  const m = (levels ?? {}) as Record<string, number>;
  return Math.round((typeof m.reading === "number" ? m.reading : 0) * 100);
};

/** Correct practice taps the learner has made (audit rows; RT-04 never writes mastery for them). */
async function readingPracticeCount(db: Db, actor: Actor, learnerId: string): Promise<number> {
  const rows = await db.select({ details: s.auditEvents.details }).from(s.auditEvents)
    .where(and(eq(s.auditEvents.tenantId, actor.tenantId), eq(s.auditEvents.action, "dyslexia_attempt"), eq(s.auditEvents.subjectId, learnerId)));
  return rows.filter((r) => (r.details as { correct?: unknown } | null)?.correct === true).length;
}

async function dyslexiaSession(db: Db, actor: Actor, learnerId: string): Promise<DyslexiaSession> {
  const [state] = await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, actor.tenantId), eq(s.brainStates.learnerId, learnerId)));
  const pct = readingMastery(state?.masteryLevels);
  const item = readingItemFor(await readingPracticeCount(db, actor, learnerId));
  const level: ReadingLevel = item.level;
  return {
    skillLabel: `Reading · Orton-Gillingham ${level}`, skillCode: "reading_og", level,
    sound: item.sound, word: item.word, letters: [...item.letters],
    vakt: VAKT, masteryPct: pct, gate: DYS_GATE, gateReached: pct >= DYS_GATE,
    adapts: DYS_ADAPTS.map((a) => ({ level: a.level, detail: a.detail, current: a.levels.includes(level) })),
  };
}

/**
 * RT-04: a learner's own "Got it" is practice, never mastery. An attempt an adult in scope runs
 * for the learner is tagged "observed". Both are audit rows only: brain_states mastery and
 * MASTERY_UPDATED stay with the scorer, which has no special-needs evidence input today.
 */
async function recordDyslexia(db: Db, actor: Actor, learnerId: string, correct: boolean): Promise<DyslexiaSession> {
  const evidence = actor.role === "learner" ? "practice" : "observed";
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "dyslexia_attempt", resource: "learn/dyslexia", subjectId: learnerId, details: { correct, evidence } });
  return dyslexiaSession(db, actor, learnerId);
}

// ---- SLP articulation — phoneme inventory + cueing hierarchy + error classification ----
/**
 * Whether a real speech-eval-svc backend is configured for this flow. Mirrors
 * the seam in server/services/lesson-shell/agentic.ts: an unset service URL
 * means the capability is not part of this topology — never silently assumed
 * present. Real scoring additionally needs an audio recording to send it,
 * which this practice surface does not capture yet (see `scoringAvailable`).
 */
function speechEvalConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.SPEECH_EVAL_SVC_URL ?? "").trim().length > 0;
}

/**
 * No audio-capture UI exists on this practice surface (`onTry` sends no
 * recording — see SpecialNeedsExperience.tsx SlpPanel), so even a configured
 * speech-eval-svc has nothing real to score today. `scoringAvailable` is the
 * single honest gate for "can this flow currently produce a genuine
 * pronunciation score" — false until BOTH a backend is configured AND a
 * recorder is wired. Flip `AUDIO_CAPTURE_AVAILABLE` once the latter ships;
 * nothing else needs to change to light this up.
 */
const AUDIO_CAPTURE_AVAILABLE = false;
function scoringAvailable(): boolean {
  return speechEvalConfigured() && AUDIO_CAPTURE_AVAILABLE;
}

/** Phonemes mastered (≥3 trials at/above criterion), counted in developmental order (stop at first gap). */
function masteredCount(trials: s.SlpTrialRow[]): number {
  let n = 0;
  for (const p of PHONEMES) {
    const good = trials.filter((t) => t.target === p.symbol && t.score >= MASTERY_CRITERION).length;
    if (good >= MASTERY_TRIALS) n += 1;
    else break;
  }
  return n;
}

function slpFeedback(symbol: string, score: number, cueLevel: CueLevel, errorType: ErrorType): string {
  if (score >= MASTERY_CRITERION) return `Clear ${symbol} — that was your best ${symbol} yet! 🌟`;
  const errHint: Record<ErrorType, string> = {
    none: "keep that shape",
    distortion: "shape it a little crisper",
    substitution: `it slipped to another sound`,
    omission: "let's make sure the sound is there",
  };
  return `Good effort on ${symbol} — ${errHint[errorType]}. Next try with a ${cueLevel.replace(/_/g, " ")}. 💪`;
}

async function allSlpTrials(db: Db, actor: Actor, learnerId: string): Promise<s.SlpTrialRow[]> {
  return db.select().from(s.slpTrials).where(and(eq(s.slpTrials.tenantId, actor.tenantId), eq(s.slpTrials.learnerId, learnerId))).orderBy(desc(s.slpTrials.createdAt));
}

async function slpSession(db: Db, actor: Actor, learnerId: string): Promise<SlpSession> {
  const trials = await allSlpTrials(db, actor, learnerId);
  const target = targetForProgress(masteredCount(trials));
  const last = trials.find((t) => t.target === target.symbol) ?? trials[0];
  return {
    target: target.symbol,
    word: target.word,
    trials: trials.length,
    lastScore: last?.score ?? 0,
    feedback: last ? slpFeedback(target.symbol, last.score, last.cueLevel as CueLevel, last.errorType as ErrorType) : "",
    scoringAvailable: scoringAvailable(),
  };
}

/**
 * Records an SLP trial attempt. Honest by construction: `scoringAvailable()`
 * is false until BOTH a real speech-eval-svc backend is configured AND this
 * surface captures audio to send it (neither is true today — see
 * PORT-NOTES "Deferred seams"), so this never fabricates a score. When a
 * future audio-capture UI wires a real recording through, the extension
 * point is here: call speech-eval-svc with the recording, then persist its
 * returned score/cueLevel/errorType exactly the way this function used to
 * persist the deterministic stand-in it replaced — cueLevelForScore/
 * classifyError and the IEP-goal bump below already do the right thing with
 * a real score, nothing else needs to change.
 */
async function recordSlp(db: Db, actor: Actor, learnerId: string): Promise<SlpSession> {
  const trials = await allSlpTrials(db, actor, learnerId);
  const target = targetForProgress(masteredCount(trials));

  // Honest degrade: no new trial row, no invented feedback. Recording a
  // numeric "score" here would present a fabricated measurement as if a
  // clinician or ASR produced it (see slp_trials.score column comment:
  // "0-100 (ASR/clinician)").
  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "slp_trial_unavailable",
    resource: "learn/slp",
    subjectId: learnerId,
    details: {
      target: target.symbol,
      reason: speechEvalConfigured() ? "no_audio_capture" : "speech_eval_unconfigured",
    },
  });
  return slpSession(db, actor, learnerId);
}

// ---- Executive function (task chunking) ----
/**
 * RT-04: reads never create a plan. Rows written by the old read-time seed (title "Book report",
 * due "due Friday", exactly these four step titles in order, any done state) read as no plan;
 * they are not deleted.
 */
const OLD_SEED_STEP_TITLES = ["Pick your favorite character", "Write 3 things they did", "Draw your favorite scene", "Read it out loud once"];
export function isOldSeedPlan(row: { title: string; dueLabel: string; steps: unknown }): boolean {
  const steps = Array.isArray(row.steps) ? (row.steps as Partial<EfStep>[]) : [];
  return row.title === "Book report" && row.dueLabel === "due Friday"
    && steps.length === OLD_SEED_STEP_TITLES.length && steps.every((st, i) => st?.title === OLD_SEED_STEP_TITLES[i]);
}

async function currentEfPlanRow(db: Db, actor: Actor, learnerId: string): Promise<s.EfPlanRow | null> {
  const [row] = await db.select().from(s.efPlans).where(and(eq(s.efPlans.tenantId, actor.tenantId), eq(s.efPlans.learnerId, learnerId))).orderBy(desc(s.efPlans.updatedAt));
  return row && !isOldSeedPlan(row) ? row : null;
}

async function efPlan(db: Db, actor: Actor, learnerId: string): Promise<EfPlan | null> {
  const row = await currentEfPlanRow(db, actor, learnerId);
  return row ? { title: row.title, dueLabel: row.dueLabel, steps: row.steps as EfStep[] } : null;
}

async function toggleEfStep(db: Db, actor: Actor, learnerId: string, n: number): Promise<EfPlan | null> {
  const plan = await currentEfPlanRow(db, actor, learnerId);
  if (!plan) return null;
  const steps = (plan.steps as EfStep[]).map((st) => (st.n === n ? { ...st, done: !st.done } : st));
  await db.update(s.efPlans).set({ steps, updatedAt: new Date() }).where(eq(s.efPlans.id, plan.id));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "ef_step_toggle", resource: "learn/ef", subjectId: learnerId, details: { step: n } });
  return { title: plan.title, dueLabel: plan.dueLabel, steps };
}

// ---- SEL emotion check-in (self-reported; NO computer vision) ----
// RT-04: feelings are stable codes; `label`/`message` stay as the English fallback for older clients.
const SEL_OPTIONS: { code: SelEmotionCode; emoji: string; label: string }[] = [
  { code: "happy", emoji: "😊", label: "Happy" }, { code: "calm", emoji: "😌", label: "Calm" }, { code: "worried", emoji: "😟", label: "Worried" },
  { code: "sad", emoji: "😢", label: "Sad" }, { code: "frustrated", emoji: "😠", label: "Frustrated" }, { code: "tired", emoji: "😴", label: "Tired" },
];
const CALMING: readonly SelEmotionCode[] = ["worried", "sad", "frustrated", "tired"];

/** A code or a legacy English label (old rows, old clients) → its code; anything else is not a feeling. */
export function selEmotionCode(value: string): SelEmotionCode | null {
  const v = value.trim().toLowerCase();
  return SEL_OPTIONS.find((o) => o.code === v)?.code ?? null;
}

function selState(code: SelEmotionCode | null): SelCheckin {
  if (!code) return { options: SEL_OPTIONS };
  const calming = CALMING.includes(code);
  return {
    options: SEL_OPTIONS, picked: code, messageCode: calming ? "calming" : "positive",
    message: calming
      ? "Thank you for sharing. It's okay to feel that way — want to try a calm breath together, or keep going?"
      : "Love that! Thanks for checking in. Let's carry that feeling into our next activity. 🌟",
  };
}

async function selCheckin(db: Db, actor: Actor, learnerId: string): Promise<SelCheckin> {
  const [last] = await db.select().from(s.selCheckins).where(and(eq(s.selCheckins.tenantId, actor.tenantId), eq(s.selCheckins.learnerId, learnerId))).orderBy(desc(s.selCheckins.createdAt));
  return selState(last ? selEmotionCode(last.emotion) : null);
}

async function recordSel(db: Db, actor: Actor, learnerId: string, emotion: string): Promise<SelCheckin> {
  const code = selEmotionCode(emotion);
  if (!code) return selCheckin(db, actor, learnerId);
  await db.insert(s.selCheckins).values({ tenantId: actor.tenantId, learnerId, emotion: code });
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "sel_checkin", resource: "learn/sel", subjectId: learnerId, details: { emotion: code } });
  return selState(code);
}

/**
 * RT-04 (lead addendum): an adult the service admits sees the learner's recent check-ins
 * (14 days, newest first, at most 30). These are the web store's rows; engagement-svc keeps a
 * separate `sel_checkins` that this does not read.
 */
const CHECKIN_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
async function recentCheckins(db: Db, actor: Actor, learnerId: string, now = Date.now()): Promise<SelCheckinEntry[]> {
  const rows = await db.select().from(s.selCheckins)
    .where(and(eq(s.selCheckins.tenantId, actor.tenantId), eq(s.selCheckins.learnerId, learnerId), gte(s.selCheckins.createdAt, new Date(now - CHECKIN_WINDOW_MS))))
    .orderBy(desc(s.selCheckins.createdAt)).limit(30);
  return rows.flatMap((r) => {
    const code = selEmotionCode(r.emotion);
    return code ? [{ code, at: new Date(r.createdAt).toISOString() }] : [];
  });
}

// ---- combined read + record dispatcher ----
export async function getSpecialNeeds(db: Db, actor: Actor, learnerId: string): Promise<SpecialNeedsData | null> {
  if (!(await canParticipate(db, actor, learnerId))) return null;
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_special_needs", resource: "learn/special-needs", subjectId: learnerId });
  return {
    dyslexia: await dyslexiaSession(db, actor, learnerId),
    slp: await slpSession(db, actor, learnerId),
    ef: await efPlan(db, actor, learnerId),
    sel: await selCheckin(db, actor, learnerId),
    ...(actor.role === "learner"
      ? {}
      : {
          recentCheckins: await recentCheckins(db, actor, learnerId),
          readingMasteryRecheck: await getReadingMasteryRecheck(db, actor.tenantId, learnerId),
        }),
  };
}

/** Richer SLP view (additive; the frozen SpecialNeedsData.slp shape is unchanged). */
export interface SlpDetail {
  target: string;
  word: string;
  ageOfAcquisition: number;
  placementCue: string;
  cueLevel: CueLevel;
  errorType: ErrorType;
  lastScore: number;
  trials: number;
  masteredCount: number;
  inventorySize: number;
  commonErrors: string[];
  cueingHierarchy: readonly string[];
  feedback: string;
  /** Whether this flow can currently produce a genuine (non-fabricated) score — see `scoringAvailable()`. */
  scoringAvailable: boolean;
}

/** The current working target with its developmental norm, cueing level, and error classification. */
export async function getSlpDetail(db: Db, actor: Actor, learnerId: string): Promise<SlpDetail | null> {
  if (!(await canParticipate(db, actor, learnerId))) return null;
  const trials = await allSlpTrials(db, actor, learnerId);
  const mc = masteredCount(trials);
  const target = targetForProgress(mc);
  const last = trials.find((t) => t.target === target.symbol) ?? trials[0];
  const cueLevel = (last?.cueLevel as CueLevel) ?? "full_model";
  const errorType = (last?.errorType as ErrorType) ?? "none";
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_slp_detail", resource: "learn/slp", subjectId: learnerId });
  const phoneme = phonemeByTarget(target.symbol) ?? target;
  return {
    target: target.symbol, word: target.word, ageOfAcquisition: phoneme.ageOfAcquisition, placementCue: phoneme.placementCue,
    cueLevel, errorType, lastScore: last?.score ?? 0, trials: trials.length, masteredCount: mc, inventorySize: PHONEMES.length,
    commonErrors: phoneme.commonErrors, cueingHierarchy: CUEING_LEVELS,
    feedback: last ? slpFeedback(target.symbol, last.score, cueLevel, errorType) : "",
    scoringAvailable: scoringAvailable(),
  };
}

export type RecordInput =
  | { mode: "dyslexia"; correct: boolean }
  | { mode: "slp" }
  | { mode: "ef"; step: number }
  | { mode: "sel"; emotion: string };

export async function recordSpecialNeeds(db: Db, actor: Actor, learnerId: string, input: RecordInput): Promise<Partial<SpecialNeedsData> | null> {
  if (!(await canParticipate(db, actor, learnerId))) return null;
  switch (input.mode) {
    case "dyslexia": return { dyslexia: await recordDyslexia(db, actor, learnerId, input.correct) };
    case "slp": return { slp: await recordSlp(db, actor, learnerId) };
    case "ef": return { ef: await toggleEfStep(db, actor, learnerId, input.step) };
    case "sel": return { sel: await recordSel(db, actor, learnerId, input.emotion) };
  }
}
