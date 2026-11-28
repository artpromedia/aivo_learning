/**
 * K lesson steps (contract K2, docs/backend-prek12-adaptive-2026-11-08/
 * contracts-k1-k6.md) — the PURE half of the kindergarten serving path:
 *
 *   - `projectKSteps`: the plan's segments × their pinned-pack activities →
 *     the `KStep` projection the K screens render. Never carries a key: the
 *     `correct` flag, `value` and `expectedAnswer` are stripped at the
 *     boundary, inline SVG assets are served only when their SHA-256 matches
 *     the pack's checksum, and the prompt/supports come from the authored
 *     variant for the session's functioning level.
 *   - `scoreKAnswer`: the server verdict against the pack (the only place the
 *     key is read).
 *   - `resultFor` / `nextStepAfter`: the result vocabulary the screens expect
 *     (a miss on guided practice is "support", never "incorrect") and the
 *     server-decided routing (a miss on practice/check → the skill's reteach
 *     step once, then one more try at the step that missed, then on).
 *
 * Nothing here touches the database or a model.
 */
import { createHash } from "node:crypto";
import type { Activity, Asset, ContentPack, ResponseMode } from "@aivo/content-pack";
import type { TutorLearningPlanV2, TutorPlanSegment } from "@aivo/aivo-intelligence-contracts";
import { getSeedGraph } from "@aivo/skill-graphs";

/* ----------------------------- vocabulary ----------------------------- */

export const K_FUNCTIONING_LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;
export type KFunctioningLevel = (typeof K_FUNCTIONING_LEVELS)[number];

export type KPhase = NonNullable<Activity["phase"]>;
export type KInteraction = "multiple_choice" | "tap" | "voice" | "narration" | "draw" | "drag_drop";
export type KStepResultKind = "correct" | "incorrect" | "support";
export type KStoredResult = KStepResultKind | "skipped";

export interface KChoice {
  id: string;
  label: string;
  readAloudSuppressed?: boolean;
}

export interface KAsset {
  id: string;
  alt: string;
  svg?: string;
}

/** The served step — mirrors `KStep` in apps/web/src/components/learner/kindergarten/kModel.ts. */
export interface KStep {
  stepId: string;
  taskId: string;
  taskVersion: number;
  phase: KPhase;
  interaction: KInteraction;
  functioningLevel: KFunctioningLevel;
  stimulus?: string;
  prompt: string;
  supports: string[];
  assets: KAsset[];
  choices: KChoice[];
  countTargets?: KChoice[];
  bins?: KChoice[];
  readAloudSuppressed?: boolean;
  targetPhonemes?: string[];
}

/** Server-side companion of a served step (never serialised to the learner). */
export interface KServedStep {
  step: KStep;
  segmentId: string;
  segment: TutorPlanSegment;
  activity: Activity;
  skillId: string;
  /** Position in the main sequence; null for a routed-only reteach step. */
  order: number | null;
  /** The authored response mode of the variant served (or the type's default). */
  responseMode: ResponseMode | null;
}

export interface KProjection {
  /** Every step the session may serve: the main sequence first, then routed-only reteach steps. */
  steps: KServedStep[];
  /** The main sequence in plan order. */
  sequence: KServedStep[];
  /** `reteach` steps by skill id (routed to on a miss; never in the main sequence). */
  reteachBySkill: Map<string, KServedStep>;
  byId: Map<string, KServedStep>;
  /** Assets dropped because their checksum did not verify (logged by the caller). */
  droppedAssets: Array<{ activityId: string; assetId: string; reason: "checksum_mismatch" | "missing_checksum" | "unknown_asset" }>;
}

/* ------------------------------ helpers ------------------------------- */

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export function kInteractionOf(activity: Pick<Activity, "type">): KInteraction {
  switch (activity.type) {
    case "match":
      return "drag_drop";
    case "audio":
    case "video":
      return "narration";
    case "drag_drop":
      return "drag_drop";
    case "multiple_choice":
    case "tap":
    case "voice":
    case "narration":
    case "draw":
      return activity.type;
  }
  return "narration";
}

export function isKFunctioningLevel(raw: unknown): raw is KFunctioningLevel {
  return typeof raw === "string" && (K_FUNCTIONING_LEVELS as readonly string[]).includes(raw);
}

function variantOf(activity: Activity, level: KFunctioningLevel) {
  return activity.adaptations?.variants?.[level];
}

/** The distinct `value`s of a match / drag_drop activity in natural order, independent of the first card → bins. */
export function binsOf(activity: Pick<Activity, "choices">): KChoice[] {
  const seen = new Set<string>();
  const values: string[] = [];
  for (const c of activity.choices ?? []) {
    if (typeof c.value === "string" && c.value.length > 0 && !seen.has(c.value)) {
      seen.add(c.value);
      values.push(c.value);
    }
  }
  values.sort(
    (a, b) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" }) || (a < b ? -1 : a > b ? 1 : 0),
  );
  return values.map((value, i) => ({ id: `bin-${i + 1}`, label: value }));
}

const PHONEME_SLASH_RE = /(?:^|[\s(\x27"—-])\/[a-zA-Z]{1,4}(?:_[a-zA-Z])?\/(?=[\s.,!?;:)\x27"—-]|$)/;

/** Phoneme slash notation (`/s/ … /n/`) must never be sent to a device voice. */
export function containsPhonemeNotation(text: string): boolean {
  return PHONEME_SLASH_RE.test(text);
}

/** Whether a label is a printed word/letter card that must not be read aloud when testing print/decoding. */
export function isPrintTargetLabel(label: string): boolean {
  const s = label.trim();
  if (!s) return false;
  if (/^[a-z]{1,8}$/.test(s)) return true;
  if (/\b[a-zA-Z](?:-[a-zA-Z]){1,}\b/.test(s)) return true;
  if (/^[a-zA-Z](?:,\s*[a-zA-Z]){1,}$/.test(s)) return true;
  if (
    /^(?:The card [a-zA-Z](?:-[a-zA-Z])+|[a-zA-Z](?:-[a-zA-Z])+ card|Letter card [a-zA-Z]\b|Letter [a-zA-Z]\b|Card [A-Z0-9]+\b|(?:Uppercase|Lowercase) [a-zA-Z]\b)/i.test(
      s,
    )
  ) {
    return true;
  }
  return false;
}

function isPhonicsOrPrintSubdomain(
  activity: Pick<Activity, "tags" | "skillId">,
  pack: Pick<ContentPack, "skillGraphRefs">,
): boolean {
  if ((activity.tags ?? []).includes("construct:decoding")) return true;
  for (const graphId of pack.skillGraphRefs) {
    const graph = getSeedGraph(graphId);
    const skill = graph?.skills.find((s) => s.id === activity.skillId);
    const sub = skill?.subDomain?.toLowerCase() ?? "";
    if (sub.startsWith("phonics") || sub.startsWith("print-concepts") || sub.startsWith("print_concepts")) return true;
  }
  return false;
}

/** Deterministic Fisher-Yates shuffle seeded per (sessionId, stepId). */
export function shuffleSeeded<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = parseInt(sha256Hex(`${seed}:${i}`).slice(0, 8), 16) % (i + 1);
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

/**
 * Step-level read-aloud hold: narrowed away from teaching/unscored steps
 * (`instruction`, `reteach`, `narration`) and from non-print phonics items;
 * reserved for explicit decoding cards (`construct:decoding` on scored phases).
 * Individual print-target cards also carry `choice.readAloudSuppressed`.
 */
export function readAloudSuppressedFor(
  activity: Pick<Activity, "tags" | "skillId" | "phase" | "type">,
  _pack: Pick<ContentPack, "skillGraphRefs">,
): boolean {
  if (activity.phase === "instruction" || activity.phase === "reteach" || kInteractionOf(activity) === "narration") {
    return false;
  }
  return (activity.tags ?? []).includes("construct:decoding");
}

function resolveAssets(
  activity: Activity,
  pack: Pick<ContentPack, "assets">,
  dropped: KProjection["droppedAssets"],
): KAsset[] {
  const byId = new Map<string, Asset>(pack.assets.map((a) => [a.id, a]));
  const out: KAsset[] = [];
  for (const ref of activity.assetRefs ?? []) {
    const asset = byId.get(ref);
    if (!asset) {
      dropped.push({ activityId: activity.id, assetId: ref, reason: "unknown_asset" });
      continue;
    }
    if (asset.kind === "inline_svg") {
      if (!asset.checksum) {
        dropped.push({ activityId: activity.id, assetId: ref, reason: "missing_checksum" });
        continue;
      }
      if (sha256Hex(asset.src) !== asset.checksum.toLowerCase()) {
        dropped.push({ activityId: activity.id, assetId: ref, reason: "checksum_mismatch" });
        continue;
      }
      out.push({ id: asset.id, alt: asset.alt ?? "", svg: asset.src });
      continue;
    }
    // CDN-hosted blobs are never served through this path; the alt text is.
    if (asset.kind === "image" || asset.kind === "video") out.push({ id: asset.id, alt: asset.alt ?? "" });
  }
  return out;
}

/** The authored variant's response mode, or the type's default. */
export function responseModeOf(activity: Activity, level: KFunctioningLevel): ResponseMode | null {
  if (activity.type === "narration" || activity.type === "video" || activity.type === "audio") {
    return null;
  }
  const variant = variantOf(activity, level);
  if (variant?.responseMode) return variant.responseMode;
  switch (activity.type) {
    case "multiple_choice":
    case "tap":
    case "match":
      return "selection";
    case "drag_drop":
      return "manipulation";
    case "voice":
      return "verbal";
    case "draw":
      return "drawing";
    default:
      return null;
  }
}

/* ----------------------------- projection ----------------------------- */

export function projectKStep(
  segment: TutorPlanSegment,
  activity: Activity,
  pack: Pick<ContentPack, "assets" | "levelAdaptations" | "skillGraphRefs">,
  level: KFunctioningLevel,
  planVersion: number,
  dropped: KProjection["droppedAssets"] = [],
  stepId = `${segment.segmentId}:${activity.id}`,
  sessionId?: string,
): KStep {
  const variant = variantOf(activity, level);
  const interaction = kInteractionOf(activity);
  const phase: KPhase = activity.phase ?? "instruction";
  const stepSuppressed = readAloudSuppressedFor(activity, pack);
  const inPhonicsOrPrint = isPhonicsOrPrintSubdomain(activity, pack);
  const isScoredPhase = phase !== "instruction" && phase !== "reteach" && interaction !== "narration";
  const rawChoices = activity.choices ?? [];
  const orderedChoices =
    activity.fixedOrder === true || rawChoices.length <= 1
      ? rawChoices
      : shuffleSeeded(rawChoices, `${sessionId ?? `plan:${planVersion}`}:${stepId}`);
  const choices: KChoice[] = orderedChoices.map((c) => {
    const suppressChoice = stepSuppressed || (isScoredPhase && inPhonicsOrPrint && isPrintTargetLabel(c.label));
    return suppressChoice ? { id: c.id, label: c.label, readAloudSuppressed: true } : { id: c.id, label: c.label };
  });
  const basePromptText = variant?.prompt ?? activity.prompt;
  const stimulusText = activity.stimulus?.trim();
  const promptText =
    stimulusText && stimulusText.length > 0 && !basePromptText.includes(stimulusText)
      ? `${stimulusText}\n\n${basePromptText}`
      : basePromptText;
  const step: KStep = {
    stepId,
    taskId: activity.id,
    taskVersion: planVersion,
    phase,
    interaction,
    functioningLevel: level,
    ...(stimulusText ? { stimulus: stimulusText } : {}),
    prompt: promptText,
    supports: [...(variant?.supports ?? pack.levelAdaptations?.[level]?.supports ?? [])],
    assets: resolveAssets(activity, pack, dropped),
    choices,
  };
  if (interaction === "drag_drop") {
    const promptTargetsSpokenBin = /to the spoken word/i.test(step.prompt);
    step.bins = binsOf(activity).map((bin) => {
      const suppressBin =
        stepSuppressed ||
        (isScoredPhase &&
          inPhonicsOrPrint &&
          !promptTargetsSpokenBin &&
          isPrintTargetLabel(bin.label));
      return suppressBin ? { ...bin, readAloudSuppressed: true } : bin;
    });
  }
  if ((level === "NON_VERBAL" || level === "LOW_VERBAL") && activity.type === "tap" && choices.length >= 2) {
    step.countTargets = choices.map((c) => ({ ...c }));
  }
  if (stepSuppressed) step.readAloudSuppressed = true;
  if (Array.isArray(activity.targetPhonemes) && activity.targetPhonemes.length > 0) {
    step.targetPhonemes = [...activity.targetPhonemes];
  }
  return step;
}

/**
 * Project a plan over its pinned pack. One step per (segment, activity) in
 * plan order — an activity a LATER segment cites again (the planner lets
 * concept/context or application/reflection share one item) is served once,
 * at its first segment, never re-asked; a `reteach` activity of an objective
 * skill that no segment cites is appended as a routed-only step attached to
 * the skill's concept segment (content phase `reteach` honestly backs a
 * `concept` segment).
 */
export function projectKSteps(
  plan: Pick<TutorLearningPlanV2, "segments" | "planVersion" | "objective">,
  pack: Pick<ContentPack, "activities" | "assets" | "levelAdaptations" | "skillGraphRefs">,
  level: KFunctioningLevel,
  sessionId?: string,
): KProjection {
  const activities = new Map(pack.activities.map((a) => [a.id, a]));
  const dropped: KProjection["droppedAssets"] = [];
  const sequence: KServedStep[] = [];
  const cited = new Set<string>();
  for (const segment of plan.segments) {
    for (const ref of segment.activityRefs) {
      const activity = activities.get(ref);
      if (!activity || cited.has(activity.id)) continue;
      cited.add(activity.id);
      const step = projectKStep(segment, activity, pack, level, plan.planVersion, dropped, `${segment.segmentId}:${activity.id}`, sessionId);
      sequence.push({
        step,
        segmentId: segment.segmentId,
        segment,
        activity,
        skillId: activity.skillId,
        order: sequence.length,
        responseMode: responseModeOf(activity, level),
      });
    }
  }
  const reteachBySkill = new Map<string, KServedStep>();
  // A reteach step already in the sequence serves as the skill's reteach.
  for (const served of sequence) {
    if (served.activity.phase === "reteach" && !reteachBySkill.has(served.skillId)) reteachBySkill.set(served.skillId, served);
  }
  const extra: KServedStep[] = [];
  for (const skillId of plan.objective.skillIds) {
    if (reteachBySkill.has(skillId)) continue;
    const concept = plan.segments.find((s) => s.skillId === skillId && s.phase === "concept") ?? plan.segments.find((s) => s.skillId === skillId);
    if (!concept) continue;
    const reteach = pack.activities.find(
      (a) => a.skillId === skillId && a.phase === "reteach" && !cited.has(a.id) && servesLevel(a, level),
    );
    if (!reteach) continue;
    const step = projectKStep(concept, reteach, pack, level, plan.planVersion, dropped, `reteach:${reteach.id}`, sessionId);
    const served: KServedStep = {
      step,
      segmentId: concept.segmentId,
      segment: concept,
      activity: reteach,
      skillId,
      order: null,
      responseMode: responseModeOf(reteach, level),
    };
    reteachBySkill.set(skillId, served);
    extra.push(served);
  }
  const steps = [...sequence, ...extra];
  return { steps, sequence, reteachBySkill, byId: new Map(steps.map((s) => [s.step.stepId, s])), droppedAssets: dropped };
}

function servesLevel(activity: Activity, level: KFunctioningLevel): boolean {
  const levels = activity.adaptations?.functioningLevels ?? [];
  return levels.length === 0 ? level === "STANDARD" : levels.includes(level);
}

/* ------------------------------- scoring ------------------------------ */

export interface KAnswerBody {
  choiceId?: string | null;
  placements?: Record<string, string>;
  touchTrace?: Array<{ targetId: string; at: number }>;
}

export type KScore =
  | { ok: true; isCorrect: boolean }
  | { ok: false; code: "interaction_unsupported" | "answer_required"; detail: string };

/** The only place the key is read. */
export function scoreKAnswer(served: Pick<KServedStep, "activity" | "step">, body: KAnswerBody): KScore {
  const { activity, step } = served;
  switch (step.interaction) {
    case "narration":
      return { ok: true, isCorrect: true };
    case "draw":
      // Rubric-only: the adult reviews it; the learner's result is "support".
      return { ok: true, isCorrect: false };
    case "voice":
      return { ok: false, code: "interaction_unsupported", detail: "voice items are not scored by the K lesson path; skip the step when speech capture is unavailable" };
    case "multiple_choice":
    case "tap": {
      if (typeof body.choiceId !== "string" || body.choiceId.length === 0) {
        return { ok: false, code: "answer_required", detail: "choiceId is required" };
      }
      const chosen = (activity.choices ?? []).find((c) => c.id === body.choiceId);
      if (!chosen) return { ok: true, isCorrect: false };
      return { ok: true, isCorrect: chosen.correct === true };
    }
    case "drag_drop": {
      const bins = binsOf(activity);
      if (bins.length === 0) {
        return { ok: false, code: "interaction_unsupported", detail: "this drag_drop item declares no bins (values) to score against" };
      }
      const placements = body.placements ?? {};
      if (Object.keys(placements).length === 0) return { ok: false, code: "answer_required", detail: "placements are required" };
      const binLabel = new Map(bins.map((b) => [b.id, b.label]));
      let allPlaced = true;
      for (const c of activity.choices ?? []) {
        if (typeof c.value !== "string" || c.value.length === 0) continue;
        const bin = placements[c.id];
        if (!bin || binLabel.get(bin) !== c.value) {
          allPlaced = false;
          break;
        }
      }
      return { ok: true, isCorrect: allPlaced };
    }
  }
  return { ok: false, code: "interaction_unsupported", detail: `unknown interaction ${String(step.interaction)}` };
}

/** The learner-facing result vocabulary (kModel): a guided miss is support, never wrong. */
export function resultFor(phase: KPhase, isCorrect: boolean, interaction: KInteraction): KStepResultKind {
  if (interaction === "draw") return "support";
  if (isCorrect) return "correct";
  return phase === "guided_practice" ? "support" : "incorrect";
}

/* ------------------------------- routing ------------------------------ */

const RETEACH_ROUTED_PHASES: ReadonlySet<KPhase> = new Set(["guided_practice", "independent_practice", "formative_check"]);

export interface KRoutingHistory {
  /** Step ids already served (an answer or skip row exists) in this session. */
  servedStepIds: ReadonlySet<string>;
  /** The most recently answered MAIN-sequence step id (for resuming after a reteach). */
  lastMainStepId: string | null;
  /**
   * Missed attempts ("incorrect" or "support" rows) per step id in this
   * session. When given, the retry after a reteach is offered only while the
   * missed step has exactly one miss; when absent, the reteach being served
   * once per skill is the only cap.
   */
  missesByStepId?: ReadonlyMap<string, number>;
}

/**
 * Server-decided next step. Plan order, except a miss on practice / check
 * routes to the skill's reteach step when one exists and has not been
 * served yet; after the reteach, the learner gets one more try at the step
 * that missed (C-B4), and the sequence then resumes after it. The retry is
 * capped at one: a miss on the retry finds the reteach already served and
 * moves on. The last step → null.
 */
export function nextStepAfter(
  projection: Pick<KProjection, "sequence" | "reteachBySkill" | "byId">,
  current: KServedStep,
  result: KStoredResult,
  history: KRoutingHistory,
): string | null {
  const after = (served: KServedStep | null | undefined): string | null => {
    if (!served || served.order === null) return projection.sequence[0]?.step.stepId ?? null;
    return projection.sequence[served.order + 1]?.step.stepId ?? null;
  };
  if (current.order === null) {
    // A routed reteach: one more try at the step that missed, then resume after it.
    const missed = history.lastMainStepId ? projection.byId.get(history.lastMainStepId) : null;
    if (missed) {
      const misses = history.missesByStepId?.get(missed.step.stepId) ?? 1;
      return misses === 1 ? missed.step.stepId : after(missed);
    }
    const firstUnserved = projection.sequence.find((s) => !history.servedStepIds.has(s.step.stepId));
    return firstUnserved?.step.stepId ?? null;
  }
  if (
    (result === "incorrect" || result === "support") &&
    current.step.interaction !== "draw" &&
    current.step.interaction !== "narration"
  ) {
    if (
      current.segment.phase !== "prerequisite_check" &&
      current.segment.objectiveRole !== "prerequisite_probe" &&
      RETEACH_ROUTED_PHASES.has(current.step.phase) &&
      current.activity.phase !== "reteach"
    ) {
      const reteach = projection.reteachBySkill.get(current.skillId);
      if (reteach && reteach.step.stepId !== current.step.stepId && !history.servedStepIds.has(reteach.step.stepId)) {
        return reteach.step.stepId;
      }
    }
  }
  return after(current);
}

/** Canonical JSON digest of the learner's response (only identity-free work). */
export function responseDigestOf(body: KAnswerBody): string {
  const canonical = JSON.stringify({
    choiceId: body.choiceId ?? null,
    placements: body.placements
      ? Object.fromEntries(Object.entries(body.placements).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : null,
    touchTrace: body.touchTrace ?? null,
  });
  return sha256Hex(canonical);
}

/** The setting part of a K lesson title ("Skill: on the gym floor" → "on the gym floor"). */
export function titleSettingPart(title: string): string {
  const idx = title.lastIndexOf(": ");
  return idx >= 0 ? title.slice(idx + 2).trim() || title : title;
}
