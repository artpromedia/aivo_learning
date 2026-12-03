/**
 * AIVO_LESSON_SCRIPT_MODE — the honest source-of-content switch for the
 * Lesson Shell (ADR 0014 Decision 6).
 *
 * TARGET STATE (product-owner direction, C10): every lesson is generated for
 * the learner, so the target mode for every deployment is `llm_required` —
 * a generated lesson, or an honest typed "not available right now" state.
 * An authored template is never a substitute for a generated lesson.
 *
 *   llm_required   — every normal lesson plan is served an LLM-generated
 *                    script; generation failure returns an explicit typed
 *                    503 ("preparing") — an authored template is NEVER
 *                    silently substituted.
 *   llm_preferred  — LOCAL DEVELOPMENT AND TESTS ONLY. Generation is
 *                    attempted first; on failure the authored template
 *                    serves WITH contentSource=authored_fallback and a
 *                    mandatory fallbackReason. Because it substitutes
 *                    authored content, production/staging REFUSE TO BOOT
 *                    with it (assertLessonScriptModeBoot).
 *   authored_only  — authored templates only. NOT a steady state: it is what
 *                    a deployment serves while it is PENDING CERTIFICATION
 *                    (no sealed generated-lesson scorecard is mounted yet,
 *                    so an llm mode would refuse to boot). The boot log and
 *                    `lessonServingDecision().pendingCertification` say so.
 *
 * Incident kill switch: `AIVO_KILL_GENERATED_LESSONS` truthy, or back-compat
 * `AIVO_FEATURE_GENERATED_LESSONS` EXPLICITLY falsy ("0"/"false"/"no"/"off"/
 * ""). One env flip stops all generation without touching the mode. What the
 * learner then gets depends on what the deployment is CONFIGURED to serve:
 *
 *   configured llm mode   → serving state `paused`: a start that generation
 *                           would have written answers 503
 *                           `lesson_generation_paused`. No model call, no
 *                           session row, nothing charged or scored, and NO
 *                           authored substitute. Saved sessions stay
 *                           resumable on the version they were served.
 *                           Under `llm_required` that is EVERY lesson-mode
 *                           start (CR-E), a concept request included.
 *                           Homework mode is not a lesson and is not paused
 *                           (see HOMEWORK_STAGE_KIND below).
 *   configured authored_only (or unset) → unchanged: the switch has nothing
 *                           to stop.
 *
 * (The flag can only force generation OFF; it never turns an llm mode on by
 * itself.)
 *
 * Two readings of the same env, for two different questions:
 *   - lessonScriptMode()      "may this process GENERATE?" — the generation
 *                             gate every generator call site reads. It is
 *                             `authored_only` whenever the kill switch is
 *                             engaged, so no code path reaches the model.
 *   - lessonServingDecision() "what does a learner GET?" — the three modes
 *                             plus `paused`, with the configured mode, the
 *                             switch that decided and the precedence applied.
 *
 * Unknown mode values fail closed: production/staging REFUSES TO BOOT
 * (assertLessonScriptModeBoot throws); dev logs a boot warning and runs
 * authored_only.
 */

import { killSwitchEnvVar, readBooleanFromSource } from "@aivo/feature-flags";

export const LESSON_SCRIPT_MODE_ENV = "AIVO_LESSON_SCRIPT_MODE";
export const GENERATED_LESSONS_FLAG_ENV = "AIVO_FEATURE_GENERATED_LESSONS";
export const GENERATED_LESSONS_KILL_ENV = killSwitchEnvVar("generatedLessons");
/** Optional label of the isolated candidate this process belongs to (receipts only; it selects nothing). */
export const LESSON_CANDIDATE_ID_ENV = "AIVO_LESSON_CANDIDATE_ID";

/** Interim Anthropic test bridge env keys (Prompt T0 / D7). */
const TEST_BRIDGE_ENABLED_ENV = "AIVO_TEST_BRIDGE_ENABLED";
const TEST_BRIDGE_TENANTS_ENV = "AIVO_TEST_BRIDGE_TENANTS";
const TEST_BRIDGE_CUTOVER_TENANTS_ENV = "AIVO_TEST_BRIDGE_CUTOVER_TENANTS";
const TEST_BRIDGE_KILL_SWITCH_ENV = "AIVO_TEST_BRIDGE_KILL_SWITCH";
/** `*` in AIVO_TEST_BRIDGE_TENANTS lists every tenant (matches ai-svc's bridge). */
const TEST_BRIDGE_TENANT_WILDCARD = "*";

export const LESSON_SCRIPT_MODES = ["llm_required", "llm_preferred", "llm_test_bridge", "authored_only"] as const;
export type LessonScriptMode = (typeof LESSON_SCRIPT_MODES)[number];

/** The mode every deployment is headed for (product-owner direction). */
export const LESSON_SERVING_TARGET_MODE = "llm_required" as const satisfies LessonScriptMode;
/** The modes production/staging may be configured with. `llm_preferred` is not one. */
export const DEPLOYABLE_LESSON_SCRIPT_MODES = [
  "llm_required",
  "llm_test_bridge",
  "authored_only",
] as const satisfies readonly LessonScriptMode[];

/** What a learner gets from this process: one of the modes, or `paused`. */
export type LessonServingState = LessonScriptMode | "paused";

/** Typed 503 a paused deployment answers a fresh lesson with (distinct from the "preparing" 503). */
export const LESSON_GENERATION_PAUSED_CODE = "lesson_generation_paused";
export const LESSON_GENERATION_PAUSED_REASON = "generation_paused";

const FALSY = new Set(["0", "false", "no", "off", ""]);
const TRUTHY = new Set(["1", "true", "yes", "on"]);

export type EnvSource = Record<string, string | undefined>;

function defaultEnv(): EnvSource {
  return typeof process !== "undefined" && process?.env
    ? (process.env as EnvSource)
    : {};
}

function parseCsvSet(raw: string | undefined): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

/** Active (allow-listed and not cut over) test-bridge tenants. Empty when disabled or killed. */
function activeTestBridgeTenants(env: EnvSource = defaultEnv()): Set<string> {
  const enabledRaw = String(env[TEST_BRIDGE_ENABLED_ENV] ?? "").trim().toLowerCase();
  if (!TRUTHY.has(enabledRaw)) return new Set();
  const killedRaw = String(env[TEST_BRIDGE_KILL_SWITCH_ENV] ?? "").trim().toLowerCase();
  if (TRUTHY.has(killedRaw)) return new Set();
  const tenants = parseCsvSet(env[TEST_BRIDGE_TENANTS_ENV]);
  const cutover = parseCsvSet(env[TEST_BRIDGE_CUTOVER_TENANTS_ENV]);
  for (const id of cutover) tenants.delete(id);
  return tenants;
}

/** True when `tenantId` is allow-listed (or `*` lists every tenant) for the interim test bridge and not cut over. */
export function isTestBridgeTenant(
  tenantId: string | null | undefined,
  env: EnvSource = defaultEnv(),
): boolean {
  if (!tenantId || !tenantId.trim()) return false;
  const id = tenantId.trim();
  if (parseCsvSet(env[TEST_BRIDGE_CUTOVER_TENANTS_ENV]).has(id)) return false;
  const active = activeTestBridgeTenants(env);
  return active.has(TEST_BRIDGE_TENANT_WILDCARD) || active.has(id);
}

/** True when the interim test bridge is enabled and has at least one active tenant. */
function hasActiveTestBridgeTenants(env: EnvSource = defaultEnv()): boolean {
  return activeTestBridgeTenants(env).size > 0;
}

/**
 * Whether a test-bridge tenant may still be served an AUTHORED template when
 * its generated lesson cannot be served (generation failed with no reserve
 * lesson ready, or the served-lesson gate refused the generated lesson).
 *
 * Default false (owner direction 2026-12-03, Phase A): lessons are generated,
 * never authored. A bridge tenant then gets the learner's reserve of lessons
 * generated earlier, and after that the typed 503
 * `lesson_generation_unavailable` — exactly what `llm_required` answers.
 * "true" keeps the earlier bridge behaviour (reserve, then authored) for a
 * deployment that has not yet shown generated lessons holding up.
 */
export const TEST_BRIDGE_AUTHORED_FALLBACK_ENV = "AIVO_TEST_BRIDGE_AUTHORED_FALLBACK";

/** AIVO_TEST_BRIDGE_AUTHORED_FALLBACK, default false. */
export function testBridgeAuthoredFallbackEnabled(env: EnvSource = defaultEnv()): boolean {
  return readBooleanFromSource(env, TEST_BRIDGE_AUTHORED_FALLBACK_ENV, false);
}

/**
 * True when a lesson-mode start served under `mode` gets a generated lesson
 * or a typed unavailable state, never an authored template. `mode` is the
 * tenant's effective mode (effectiveLessonScriptModeForTenant), so a tenant
 * the bridge does not list (authored_only) is not generated-only.
 *
 *   llm_required    → always.
 *   llm_test_bridge → unless AIVO_TEST_BRIDGE_AUTHORED_FALLBACK is on.
 *   anything else   → never.
 */
export function servesGeneratedLessonsOnly(mode: LessonScriptMode, env: EnvSource = defaultEnv()): boolean {
  if (mode === "llm_required") return true;
  return mode === "llm_test_bridge" && !testBridgeAuthoredFallbackEnabled(env);
}

export type ParsedLessonScriptMode =
  | { ok: true; mode: LessonScriptMode; source: "env" | "default" }
  | { ok: false; raw: string };

/** Parse AIVO_LESSON_SCRIPT_MODE without applying the kill switch. */
export function parseLessonScriptMode(env: EnvSource = defaultEnv()): ParsedLessonScriptMode {
  const raw = env[LESSON_SCRIPT_MODE_ENV];
  if (raw === undefined || raw === null || raw.trim() === "") {
    return { ok: true, mode: "authored_only", source: "default" };
  }
  const normalized = raw.trim().toLowerCase();
  if ((LESSON_SCRIPT_MODES as readonly string[]).includes(normalized)) {
    return { ok: true, mode: normalized as LessonScriptMode, source: "env" };
  }
  return { ok: false, raw };
}

export type GeneratedLessonsKillSwitchSource =
  | typeof GENERATED_LESSONS_KILL_ENV
  | typeof GENERATED_LESSONS_FLAG_ENV;

/**
 * Which switch is holding generation off, or null. The standard incident
 * switch outranks the back-compat flag when both are set.
 */
export function generatedLessonsKillSwitchSource(
  env: EnvSource = defaultEnv(),
): GeneratedLessonsKillSwitchSource | null {
  if (readBooleanFromSource(env, GENERATED_LESSONS_KILL_ENV, false)) {
    return GENERATED_LESSONS_KILL_ENV;
  }
  const raw = env[GENERATED_LESSONS_FLAG_ENV];
  if (raw === undefined || raw === null) return null;
  return FALSY.has(String(raw).trim().toLowerCase()) ? GENERATED_LESSONS_FLAG_ENV : null;
}

/**
 * True when the standard incident kill switch `AIVO_KILL_GENERATED_LESSONS` is
 * truthy OR back-compat `AIVO_FEATURE_GENERATED_LESSONS` is EXPLICITLY set falsy.
 */
export function generatedLessonsKillSwitchEngaged(env: EnvSource = defaultEnv()): boolean {
  return generatedLessonsKillSwitchSource(env) !== null;
}

/**
 * The GENERATION GATE for this process: the parsed mode with the kill switch
 * applied. `authored_only` here means "this process generates nothing" — it
 * does NOT by itself mean "serve authored templates": under a configured llm
 * mode the kill switch PAUSES lesson serving (see lessonServingDecision).
 * Unknown values resolve to authored_only (the boot assertion has already
 * failed loudly by then — this runtime resolver only ever fails SAFE, never
 * louder than the boot check).
 */
export function lessonScriptMode(env: EnvSource = defaultEnv()): LessonScriptMode {
  if (generatedLessonsKillSwitchEngaged(env)) return "authored_only";
  const parsed = parseLessonScriptMode(env);
  return parsed.ok ? parsed.mode : "authored_only";
}

/**
 * Resolve the effective lesson script mode for one tenant (Prompt T0 item 4).
 * Under `llm_test_bridge`, explicitly allow-listed test-bridge tenants generate
 * through ai-svc and fall back to the learner's reserve of earlier generated
 * lessons, then to the typed 503 (or, only with
 * AIVO_TEST_BRIDGE_AUTHORED_FALLBACK on, to the authored template; see
 * servesGeneratedLessonsOnly). Every other tenant receives `authored_only`
 * with zero Anthropic traffic.
 */
export function effectiveLessonScriptModeForTenant(
  tenantId: string | null | undefined,
  env: EnvSource = defaultEnv(),
): LessonScriptMode {
  const mode = lessonScriptMode(env);
  if (mode !== "llm_test_bridge") return mode;
  return isTestBridgeTenant(tenantId, env) ? "llm_test_bridge" : "authored_only";
}

/**
 * The mode a READINESS projection describes (CR-E): what `/prepare` serves
 * under the CONFIGURED mode. It differs from `lessonScriptMode()` in one
 * case: a pause. The generation gate then reads `authored_only` so that no
 * code path reaches the model, but a paused llm deployment does not serve
 * authored templates, so its hub is not projected as authored inventory.
 */
export function readinessScriptMode(env: EnvSource = defaultEnv()): LessonScriptMode {
  const decision = lessonServingDecision(env);
  return decision.state === "paused" ? decision.configuredMode : decision.generationMode;
}

/**
 * The order the serving state is resolved in. The first rule that applies
 * decides; recorded on every serving receipt so an audit can see why a
 * learner got what they got.
 */
export const LESSON_SERVING_PRECEDENCE = [
  `kill_switch:${GENERATED_LESSONS_KILL_ENV}`,
  `kill_switch:${GENERATED_LESSONS_FLAG_ENV}=false`,
  `configured_mode:${LESSON_SCRIPT_MODE_ENV}`,
  "default_mode:authored_only",
] as const;

export interface LessonServingDecision {
  /** What a learner gets from this process right now. */
  state: LessonServingState;
  /** What the deployment is configured to serve (kill switch NOT applied). */
  configuredMode: LessonScriptMode;
  /** Where the configured mode came from; "invalid" = unknown value, failed safe to authored_only. */
  configuredSource: "env" | "default" | "invalid";
  /** The generation gate (lessonScriptMode): authored_only whenever nothing may be generated. */
  generationMode: LessonScriptMode;
  /** The switch holding generation off, or null. Recorded even when it changes nothing. */
  killSwitch: GeneratedLessonsKillSwitchSource | null;
  /** Which precedence rule decided the state. */
  decidedBy: "kill_switch" | "configured_mode" | "default_mode" | "invalid_mode";
  /** The mode this deployment is headed for. */
  targetMode: typeof LESSON_SERVING_TARGET_MODE;
  /**
   * True while authored templates are being served only because the
   * deployment is not yet certified for generated lessons. Never a steady
   * state.
   */
  pendingCertification: boolean;
}

/**
 * What a learner gets from this process, and why. A configured llm mode with
 * the kill switch engaged is `paused` — never authored serving.
 */
export function lessonServingDecision(env: EnvSource = defaultEnv()): LessonServingDecision {
  const parsed = parseLessonScriptMode(env);
  const configuredMode: LessonScriptMode = parsed.ok ? parsed.mode : "authored_only";
  const configuredSource = parsed.ok ? parsed.source : "invalid";
  const killSwitch = generatedLessonsKillSwitchSource(env);
  const paused = killSwitch !== null && configuredMode !== "authored_only";
  const state: LessonServingState = paused ? "paused" : configuredMode;
  return {
    state,
    configuredMode,
    configuredSource,
    generationMode: lessonScriptMode(env),
    killSwitch,
    decidedBy: paused
      ? "kill_switch"
      : configuredSource === "env"
        ? "configured_mode"
        : configuredSource === "default"
          ? "default_mode"
          : "invalid_mode",
    targetMode: LESSON_SERVING_TARGET_MODE,
    pendingCertification: state === "authored_only",
  };
}

/**
 * OmniEdu Homework's dedicated Socratic path is NOT a lesson, in any mode.
 *
 * A homework-mode start serves a typed homework STAGE compiled from the
 * learner's own confirmed question (`homework-step/v1`, order C19; released
 * by `homework-release/1`, order C3). The product owner keeps it on that
 * path: "Keep OmniEdu Homework on its dedicated Socratic path". It is never
 * routed through lesson generation, `AIVO_LESSON_SCRIPT_MODE` does not govern
 * it, and a pause does not stop it.
 *
 * The persisted `content_source` of such a session is still `authored` (a
 * closed union that clients and reports read; nothing generated the stage).
 * That value alone would read as "an authored lesson was served", so the
 * serving receipt names the stage explicitly (`stage.kind`), and that is the
 * field to read first.
 */
export const HOMEWORK_STAGE_KIND = "homework_socratic_stage" as const;
export const LESSON_STAGE_KIND = "lesson" as const;
export type ServedStageKind = typeof LESSON_STAGE_KIND | typeof HOMEWORK_STAGE_KIND;

/** What kind of thing a start serves: a lesson, or the homework Socratic stage. */
export function servedStageKind(mode: "lesson" | "homework"): ServedStageKind {
  return mode === "homework" ? HOMEWORK_STAGE_KIND : LESSON_STAGE_KIND;
}

/**
 * Typed unavailable state of a lesson-mode start for which no plan could be
 * built (CR-E). The planner returns no plan in exactly one case: the grade
 * target for the subject cannot be resolved from the learner's curriculum
 * alignment or grade level. Under `llm_required` nothing can be generated
 * without a grade target and no objective is invented, so the start is
 * refused with this reason instead of serving an authored template.
 */
export const LESSON_PLAN_UNAVAILABLE_REASON = "lesson_plan_unavailable";
export const LESSON_PLAN_MISSING_GRADE_TARGET = "grade_target_unresolvable";
/**
 * Typed reason of the last-line guard in the prepare route: under
 * `llm_required` a lesson-mode start reached the end of content selection
 * without a generated lesson. It is refused, never served authored.
 */
export const NO_GENERATED_LESSON_REASON = "no_generated_lesson";

/**
 * Whether GENERATION writes the lesson this start asks for under the
 * configured mode. It mirrors the content-source decision in
 * routes/lesson-shell.ts. A paused deployment refuses exactly the starts
 * this returns true for.
 *
 *   - homework mode: never. It is the homework Socratic stage, not a lesson.
 *   - a lesson-mode start: always, under any llm mode.
 *   - a reviewed concept bundle's lesson: under `llm_required` it is
 *     GENERATED (CR-E: the bundle's reviewed content is grounding and source
 *     material, never the lesson), so it is generation's and a pause stops
 *     it. Under `llm_preferred` (development and tests only) the bundle's
 *     bound authored lesson still serves, as before, and a pause does not
 *     change it. `configuredMode` omitted reads as `llm_required`, the
 *     target mode.
 */
export function generationOwnsLessonStart(start: {
  mode: "lesson" | "homework";
  reviewedConceptLesson: boolean;
  configuredMode?: LessonScriptMode;
}): boolean {
  if (start.mode !== "lesson") return false;
  if (!start.reviewedConceptLesson) return true;
  return (start.configuredMode ?? LESSON_SERVING_TARGET_MODE) === "llm_required";
}

/** The one-line statement of the serving state for the boot log. */
export function describeLessonServing(decision: LessonServingDecision, env: EnvSource = defaultEnv()): string {
  switch (decision.state) {
    case "paused":
      return (
        `lesson serving: PAUSED — configured ${decision.configuredMode}, kill switch ${decision.killSwitch} engaged. ` +
        `Fresh lessons answer 503 ${LESSON_GENERATION_PAUSED_CODE}: no model call, no session, no authored substitute; ` +
        "saved sessions stay resumable on the version they were served."
      );
    case "llm_required":
      return (
        "lesson serving: llm_required — a generated lesson, or a typed unavailable state (never an authored substitute). " +
        "Homework mode is the dedicated Socratic stage, not a lesson, and is not governed by this mode."
      );
    case "llm_test_bridge":
      return (
        "lesson serving: llm_test_bridge — interim Anthropic test bridge (D7 / Prompt T0). " +
        (testBridgeAuthoredFallbackEnabled(env)
          ? "Allow-listed bridge tenants generate through ai-svc (falling back to reserve, then authored: " +
            `${TEST_BRIDGE_AUTHORED_FALLBACK_ENV} is on); `
          : "Allow-listed bridge tenants generate through ai-svc, falling back to the learner's reserve of " +
            "generated lessons, then a typed unavailable state (never an authored substitute); ") +
        "every non-bridge tenant receives authored templates with zero Anthropic traffic."
      );
    case "llm_preferred":
      return (
        "lesson serving: llm_preferred — DEVELOPMENT/TEST ONLY (authored fallback on generation failure); " +
        `not deployable to production/staging. Target: ${decision.targetMode}.`
      );
    case "authored_only":
    default:
      return (
        `lesson serving: authored_only — PENDING CERTIFICATION, target ${decision.targetMode}. ` +
        "Authored templates are served only until a sealed generated-lesson scorecard is mounted for this image " +
        `and the pin moves to ${decision.targetMode}; this is not a steady state` +
        (decision.killSwitch ? ` (kill switch ${decision.killSwitch} is also engaged).` : ".")
      );
  }
}

export class LessonScriptModeBootError extends Error {}

function isProdLike(env: EnvSource): boolean {
  const values = new Set([env.NODE_ENV, env.ENV]);
  return values.has("production") || values.has("staging");
}

/**
 * Boot-time validation of the mode env var.
 *   - unknown value: production/staging → throws LessonScriptModeBootError
 *     (boot FAILS — a typo'd mode must never silently run authored_only in
 *     prod); dev → logs a boot warning and forces the env var to
 *     authored_only in-process.
 *   - llm_preferred: production/staging → throws LessonScriptModeBootError.
 *     The authored fallback is not a deployable learner mode, with or without
 *     the kill switch; dev and tests may still use it.
 *   - llm_test_bridge: production/staging → requires AIVO_TEST_BRIDGE_ENABLED=true
 *     and at least one active tenant in AIVO_TEST_BRIDGE_TENANTS (minus cutover),
 *     failing closed otherwise.
 * Returns the GENERATION GATE mode (kill switch applied): `authored_only`
 * when nothing may be generated. Under a configured llm mode that is a
 * PAUSE, not authored serving — the log line says which.
 */
export function assertLessonScriptModeBoot(
  env: EnvSource = defaultEnv(),
  log: (msg: string) => void = (msg) => console.warn(msg),
): LessonScriptMode {
  const parsed = parseLessonScriptMode(env);
  if (!parsed.ok) {
    const detail =
      `${LESSON_SCRIPT_MODE_ENV}=${JSON.stringify(parsed.raw)} is not a valid lesson script mode ` +
      `(expected one of: ${LESSON_SCRIPT_MODES.join(" | ")})`;
    if (isProdLike(env)) {
      throw new LessonScriptModeBootError(
        `learning-svc refusing to boot: ${detail}. Fix the env value — a misconfigured mode ` +
          "must fail loudly in production/staging, never silently serve authored_only.",
      );
    }
    log(`[lesson-script-mode] ${detail} — forcing authored_only for this dev process`);
    env[LESSON_SCRIPT_MODE_ENV] = "authored_only";
    return "authored_only";
  }
  if (parsed.mode === "llm_preferred" && isProdLike(env)) {
    throw new LessonScriptModeBootError(
      `learning-svc refusing to boot: ${LESSON_SCRIPT_MODE_ENV}=llm_preferred is not a deployable learner mode ` +
        "in production/staging — it substitutes an authored template when generation fails. " +
        `Deployable values: ${DEPLOYABLE_LESSON_SCRIPT_MODES.join(" | ")}. Use ${LESSON_SERVING_TARGET_MODE} ` +
        "(a generated lesson or an honest typed unavailable state), or keep authored_only while the " +
        "deployment is pending certification.",
    );
  }
  if (parsed.mode === "llm_test_bridge" && isProdLike(env) && !hasActiveTestBridgeTenants(env)) {
    throw new LessonScriptModeBootError(
      `learning-svc refusing to boot: ${LESSON_SCRIPT_MODE_ENV}=llm_test_bridge requires ` +
        `${TEST_BRIDGE_ENABLED_ENV}=true and a non-empty ${TEST_BRIDGE_TENANTS_ENV} list (from Vault) ` +
        "in production/staging.",
    );
  }
  const killSwitch = generatedLessonsKillSwitchSource(env);
  if (killSwitch !== null && parsed.mode !== "authored_only") {
    log(
      `[lesson-script-mode] ${killSwitch} kill switch is engaged over ${LESSON_SCRIPT_MODE_ENV}=${parsed.mode} — ` +
        `lesson serving is PAUSED (503 ${LESSON_GENERATION_PAUSED_CODE}); no generation and no authored substitute`,
    );
    return "authored_only";
  }
  return lessonScriptMode(env);
}
