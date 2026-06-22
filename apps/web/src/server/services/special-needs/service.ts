/**
 * Special Needs interventions (S4) — dyslexia (Orton-Gillingham/VAKT/Elkonin), SLP articulation,
 * executive-function chunking, and SEL emotion check-in. Ports the domain LOGIC from the legacy
 * `aivo-agentic-ai-platform` services (scope/sequence, SMART/phoneme hierarchy, EF chunking, SEL
 * vocabulary) into TS on the in-app backend. Learner-facing: a learner participates in their OWN
 * session; staff/guardians may drive it for learners in scope. Every attempt is tenant-scoped +
 * audited; dyslexia feeds brain mastery, SLP feeds the IEP speech goal.
 *
 * SLP scoring is behind `scoreSpeech()` — a deterministic stand-in today; the real ASR path
 * (speech-eval-svc) plugs in behind the same seam (see PORT-NOTES).
 */
import { and, desc, eq, ilike } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { type Actor, isReadScopedRole } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { PHONEMES, CUEING_LEVELS, cueLevelForScore, classifyError, targetForProgress, phonemeByTarget, MASTERY_CRITERION, MASTERY_TRIALS, type CueLevel, type ErrorType } from "./phonemes";
import type { SpecialNeedsData, DyslexiaSession, SlpSession, EfPlan, SelCheckin, EfStep } from "@/lib/contracts/types";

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
  { level: "L1–L2", detail: "1 sound, large boxes, audio-first", current: false },
  { level: "L3 (now)", detail: "3 sounds, blend prompt", current: true },
  { level: "L4–L5", detail: "Multisyllable, timed fluency", current: false },
];
const readingMastery = (levels: unknown): number => {
  const m = (levels ?? {}) as Record<string, number>;
  return Math.round((typeof m.reading === "number" ? m.reading : 0) * 100);
};

async function dyslexiaSession(db: Db, actor: Actor, learnerId: string): Promise<DyslexiaSession> {
  const [state] = await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, actor.tenantId), eq(s.brainStates.learnerId, learnerId)));
  const pct = readingMastery(state?.masteryLevels);
  return {
    skillLabel: "Reading · Orton-Gillingham L3", sound: "/sh/", word: "ship", letters: ["sh", "i", "p"],
    vakt: VAKT, masteryPct: pct, gate: DYS_GATE, gateReached: pct >= DYS_GATE, adapts: DYS_ADAPTS,
  };
}

async function recordDyslexia(db: Db, actor: Actor, learnerId: string, correct: boolean): Promise<DyslexiaSession> {
  const [state] = await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, actor.tenantId), eq(s.brainStates.learnerId, learnerId)));
  if (state && correct) {
    const m = { ...(state.masteryLevels as Record<string, number>) };
    const before = typeof m.reading === "number" ? m.reading : 0;
    const after = Math.min(1, Math.round((before + 0.04) * 100) / 100); // +4% per correct blend, capped
    m.reading = after;
    await db.update(s.brainStates).set({ masteryLevels: m, updatedAt: new Date() }).where(eq(s.brainStates.id, state.id));
    await publish(db, { type: EVENTS.MASTERY_UPDATED, tenantId: actor.tenantId, subjectId: learnerId, source: "special-needs", payload: { learnerId, subject: "reading", skill: "og-blend-sh", before, after } });
  }
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "dyslexia_attempt", resource: "learn/dyslexia", subjectId: learnerId, details: { correct } });
  return dyslexiaSession(db, actor, learnerId);
}

// ---- SLP articulation — phoneme inventory + cueing hierarchy + error classification ----
/** Deterministic scoring stand-in for the real ASR (speech-eval-svc). Improves with practice on the
 *  current target; the real ASR plugs in here unchanged. */
function scoreSpeech(priorTrialsForTarget: number): number {
  return Math.min(95, 70 + priorTrialsForTarget * 4);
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
  };
}

async function recordSlp(db: Db, actor: Actor, learnerId: string): Promise<SlpSession> {
  const trials = await allSlpTrials(db, actor, learnerId);
  const target = targetForProgress(masteredCount(trials));
  const priorForTarget = trials.filter((t) => t.target === target.symbol).length;
  const score = scoreSpeech(priorForTarget);
  const cueLevel = cueLevelForScore(score);
  const errorType = classifyError(score);
  await db.insert(s.slpTrials).values({ tenantId: actor.tenantId, learnerId, target: target.symbol, word: target.word, score, cueLevel, errorType });
  // trial-by-trial data feeds the IEP speech goal (bump pct toward target on a good trial)
  if (score >= MASTERY_CRITERION) {
    const goals = await db.select().from(s.iepGoals).where(and(eq(s.iepGoals.tenantId, actor.tenantId), eq(s.iepGoals.learnerId, learnerId), ilike(s.iepGoals.domain, "%speech%")));
    const goal = goals[0];
    if (goal) await db.update(s.iepGoals).set({ pct: Math.min(100, goal.pct + 2), updatedAt: new Date() }).where(eq(s.iepGoals.id, goal.id));
  }
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "slp_trial", resource: "learn/slp", subjectId: learnerId, details: { target: target.symbol, score, cueLevel, errorType } });
  return slpSession(db, actor, learnerId);
}

// ---- Executive function (task chunking) ----
const DEFAULT_EF_STEPS: EfStep[] = [
  { n: 1, title: "Pick your favorite character", time: "5 min", energy: "🔋 Low energy", done: false },
  { n: 2, title: "Write 3 things they did", time: "10 min", energy: "⚡ Medium", done: false },
  { n: 3, title: "Draw your favorite scene", time: "10 min", energy: "🔋 Low energy", done: false },
  { n: 4, title: "Read it out loud once", time: "5 min", energy: "⚡ Medium", done: false },
];

async function ensureEfPlan(db: Db, actor: Actor, learnerId: string): Promise<EfPlan> {
  const [existing] = await db.select().from(s.efPlans).where(and(eq(s.efPlans.tenantId, actor.tenantId), eq(s.efPlans.learnerId, learnerId))).orderBy(desc(s.efPlans.updatedAt));
  if (existing) return { title: existing.title, dueLabel: existing.dueLabel, steps: existing.steps as EfStep[] };
  const [created] = await db.insert(s.efPlans).values({ tenantId: actor.tenantId, learnerId, title: "Book report", dueLabel: "due Friday", steps: DEFAULT_EF_STEPS }).returning();
  return { title: created.title, dueLabel: created.dueLabel, steps: created.steps as EfStep[] };
}

async function toggleEfStep(db: Db, actor: Actor, learnerId: string, n: number): Promise<EfPlan> {
  const [plan] = await db.select().from(s.efPlans).where(and(eq(s.efPlans.tenantId, actor.tenantId), eq(s.efPlans.learnerId, learnerId))).orderBy(desc(s.efPlans.updatedAt));
  if (!plan) return ensureEfPlan(db, actor, learnerId);
  const steps = (plan.steps as EfStep[]).map((st) => (st.n === n ? { ...st, done: !st.done } : st));
  await db.update(s.efPlans).set({ steps, updatedAt: new Date() }).where(eq(s.efPlans.id, plan.id));
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "ef_step_toggle", resource: "learn/ef", subjectId: learnerId, details: { step: n } });
  return { title: plan.title, dueLabel: plan.dueLabel, steps };
}

// ---- SEL emotion check-in (self-reported; NO computer vision) ----
const SEL_OPTIONS = [
  { emoji: "😊", label: "Happy" }, { emoji: "😌", label: "Calm" }, { emoji: "😟", label: "Worried" },
  { emoji: "😢", label: "Sad" }, { emoji: "😠", label: "Frustrated" }, { emoji: "😴", label: "Tired" },
];
const selMessage = (emotion: string): string => {
  const calming = ["Worried", "Sad", "Frustrated", "Tired"];
  return calming.includes(emotion)
    ? "Thank you for sharing. It's okay to feel that way — want to try a calm breath together, or keep going?"
    : "Love that! Thanks for checking in. Let's carry that feeling into our next activity. 🌟";
};

async function selCheckin(db: Db, actor: Actor, learnerId: string): Promise<SelCheckin> {
  const [last] = await db.select().from(s.selCheckins).where(and(eq(s.selCheckins.tenantId, actor.tenantId), eq(s.selCheckins.learnerId, learnerId))).orderBy(desc(s.selCheckins.createdAt));
  return { options: SEL_OPTIONS, picked: last?.emotion, message: last ? selMessage(last.emotion) : undefined };
}

async function recordSel(db: Db, actor: Actor, learnerId: string, emotion: string): Promise<SelCheckin> {
  await db.insert(s.selCheckins).values({ tenantId: actor.tenantId, learnerId, emotion });
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "sel_checkin", resource: "learn/sel", subjectId: learnerId, details: { emotion } });
  return { options: SEL_OPTIONS, picked: emotion, message: selMessage(emotion) };
}

// ---- combined read + record dispatcher ----
export async function getSpecialNeeds(db: Db, actor: Actor, learnerId: string): Promise<SpecialNeedsData | null> {
  if (!(await canParticipate(db, actor, learnerId))) return null;
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_special_needs", resource: "learn/special-needs", subjectId: learnerId });
  return {
    dyslexia: await dyslexiaSession(db, actor, learnerId),
    slp: await slpSession(db, actor, learnerId),
    ef: await ensureEfPlan(db, actor, learnerId),
    sel: await selCheckin(db, actor, learnerId),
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
