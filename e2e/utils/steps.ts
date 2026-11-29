/**
 * Golden-learner answers for lesson-shell steps, shared by the API journey
 * specs. Mirrors the server's scoring rules (`@aivo/lesson-shell` score.ts):
 * scene-backed steps are answered through the scene's own deterministic
 * answer rule (the server gives `sceneResponse` priority for ANY step kind),
 * everything else through the per-kind logic.
 *
 * SOURCE OF TRUTH: `correctAnswerFor` in
 * packages/lesson-shell/src/answer-key.ts. Every other consumer imports it;
 * this file is the one deliberate copy, because `e2e/` sits outside the pnpm
 * workspace and cannot import workspace packages. When a step kind or scene
 * answer kind is added, the canonical version fails to COMPILE — this copy
 * will not, so update it here too.
 *
 * Since audit A06 the wire lesson carries NO answer key: `choices[].correct`,
 * non-scene `step.answer` and `masteryDelta` are stripped before a learner
 * client (or this suite) ever sees them, and since C03 the same is true of
 * the scene scoring rule (`scene.answer.correct` / `target` (count) /
 * `tolerance` / `expected` and `bandActivity.missing` are server-held;
 * `projectSceneForClient` in @aivo/content-pack is the canonical split).
 * `correctResponseFor` therefore only knows the right answer where the wire
 * legitimately carries a VISIBLE teaching target (an echo pattern the
 * learner hears, a range's named target, a placement's zones, a goal's
 * board) and for acknowledgement kinds; for every keyed step — scored
 * mcq/guided/exit/order/pads AND keyed scenes (choice / count / values) —
 * the specs read the key from the gated fixture through `stepAnswerer`
 * below, and fall back to this copy (which then scores wrong and follows
 * the honest ladder) when the fixture is dark.
 */

/**
 * The scene answer AS IT TRAVELS: shape + visible stimulus only. The
 * optional `correct` / `target` (count) / `tolerance` / `expected` /
 * `proofGraph` / `solution` / `accept` / `allowExtra` / `accepted` / `from` /
 * `to` / `maxSteps` / `mustVisit` / `hiddenTests` members are SERVER-HELD
 * keys that must never be present; they are typed here so
 * `wireStepKeyLeaks` can name them, never so an answer can be read off them.
 */
type SceneAnswer =
  | { kind: "none" }
  | {
      kind: "choice";
      options: Array<number | string>;
      question?: string;
      reduced?: number[];
      /** SERVER-HELD (C03): present on the wire == a leak. */
      correct?: number | string;
    }
  | {
      kind: "count";
      /** SERVER-HELD (C03): present on the wire == a leak. */
      target?: number;
    }
  | { kind: "placement" }
  | { kind: "echo"; pattern: number[] }
  | { kind: "goal" }
  | {
      kind: "range";
      /** Visible teaching target ("make a 90° angle"): kept on the wire on purpose. */
      target: number;
      /** SERVER-HELD (C03): present on the wire == a leak. */
      tolerance?: number;
    }
  | {
      kind: "values";
      /** SERVER-HELD (C03): present on the wire == a leak. */
      expected?: Record<string, number | string>;
      /** SERVER-HELD (P3): present on the wire == a leak. */
      proofGraph?: unknown;
      /** SERVER-HELD (P4 band config for the authorized reveal): present on the wire == a leak. */
      solution?: unknown;
    }
  | {
      kind: "sequence";
      /** SERVER-HELD (P6): present on the wire == a leak. */
      accept?: string[][];
    }
  | {
      kind: "assignments";
      /** SERVER-HELD (P6): present on the wire == a leak. */
      accept?: Record<string, string[]>;
      allowExtra?: boolean;
    }
  | {
      kind: "assign";
      /** SERVER-HELD (P7): present on the wire == a leak. */
      accepted?: Record<string, (string | number)[]>;
    }
  | {
      kind: "path";
      /** SERVER-HELD (P7): present on the wire == a leak. */
      from?: string;
      to?: string;
      maxSteps?: number;
      mustVisit?: string[];
    }
  | {
      kind: "program";
      /** SERVER-HELD (P7): present on the wire == a leak. */
      hiddenTests?: unknown[];
      solution?: unknown;
    };

export interface LessonScene {
  answer: SceneAnswer;
  /** SERVER-HELD copy (C03 fix-3): the win / nudge / another lines state the value for the band scenes; present on the wire == a leak. */
  win?: string;
  nudge?: string;
  another?: string;
  sources?: Array<{ label: string; category: string }>;
  zones?: Array<{ label: string; accepts: string; capacity?: number }>;
  /** Code scenes: the authored board ([col,row], origin top-left); absent = the shared 5×4 default. */
  code?: { grid?: { w: number; h: number; start: [number, number]; goal: [number, number] } };
  /** 6–12 band payloads; a coordplot's `missing` corner is SERVER-HELD (C03). */
  bandActivity?: { kind: string; missing?: unknown };
}

/**
 * Field names that are a scoring key INSIDE a scene answer, per kind — the
 * one deliberate copy of `SCENE_SERVER_HELD_ANSWER_FIELDS` in
 * packages/content-pack/src/scene-client.ts (the lesson-shell answer-key
 * suite reads this file's source and fails when the two tables differ).
 * Kind-aware on purpose: a `range` answer's `target` is the visible
 * instruction, a `count` answer's `target` is the key.
 */
const SCENE_SERVER_HELD_ANSWER_FIELDS: Record<SceneAnswer["kind"], readonly string[]> = {
  choice: ["correct"],
  count: ["target"],
  placement: [],
  echo: [],
  range: ["tolerance"],
  values: ["expected", "proofGraph", "solution"],
  goal: [],
  none: [],
  sequence: ["accept"],
  assignments: ["accept", "allowExtra"],
  assign: ["accepted"],
  path: ["from", "to", "maxSteps", "mustVisit"],
  program: ["hiddenTests", "solution"],
};

/**
 * Since C03 a goal scene is graded from the RAW PLAN (the server simulates
 * it on the board); a client-asserted `reachedGoal` is a self-report and
 * scores incorrect. Mirrors `shortestCodePlan` in @aivo/content-pack: walk
 * the column difference, then the row difference, on the scene's board or
 * the shared default (5×4, start [0,3], goal [2,1]).
 */
function shortestPlan(scene: LessonScene): Array<"u" | "d" | "l" | "r"> {
  const grid = scene.code?.grid ?? { w: 5, h: 4, start: [0, 3] as [number, number], goal: [2, 1] as [number, number] };
  const plan: Array<"u" | "d" | "l" | "r"> = [];
  const dx = grid.goal[0] - grid.start[0];
  const dy = grid.goal[1] - grid.start[1];
  for (let i = 0; i < Math.abs(dx); i++) plan.push(dx > 0 ? "r" : "l");
  for (let i = 0; i < Math.abs(dy); i++) plan.push(dy > 0 ? "d" : "u");
  return plan;
}

export interface LessonStep {
  id: string;
  kind: string;
  stage?: string;
  /** `correct` is a SERVER-HELD key: absent on the wire since A06. */
  choices?: Array<{ t?: string; correct?: boolean }>;
  /** SERVER-HELD scaffold copy (C03 fix-3): served on the verdict / through the support ladder; present on the wire == a leak. */
  feedbackRight?: string;
  anotherWay?: string;
  hints?: string[];
  /** What the wire carries instead: the rung count and whether another way exists. */
  hintCount?: number;
  hasAnotherWay?: boolean;
  /** Non-scene order/pads key: absent on the wire since A06. */
  answer?: number[];
  micSeed?: string;
  moves?: number;
  /** The wire scene: stimulus + affordances; its scoring rule is server-held (C03). */
  scene?: LessonScene;
}

/** Greedy correct placement for topic-dialect scenes: each non-distractor
 * source goes to the first matching zone with capacity left. */
function correctPlacements(scene: LessonScene): number[] {
  const sources = scene.sources ?? [];
  const zones = scene.zones ?? [];
  const load = new Array<number>(zones.length).fill(0);
  return sources.map((source) => {
    if (source.category === "x") return -1; // distractors stay home
    const zi = zones.findIndex(
      (zone, i) => (zone.accepts === "*" || zone.accepts === source.category) && load[i] < (zone.capacity ?? 1),
    );
    if (zi >= 0) load[zi] += 1;
    return zi;
  });
}

/**
 * The response for a scene derived from what is ON THE WIRE. Kinds whose
 * key is server-held (choice / count / values / sequence / assignments /
 * assign / path / program) degrade to an honest first
 * guess — never a read of a leaked key, which `wireStepKeyLeaks` reports
 * as a test failure instead — and score wrong through the real ladder.
 */
function sceneResponseFor(scene: LessonScene): Record<string, unknown> {
  const answer = scene.answer;
  switch (answer.kind) {
    case "choice":
      return { value: answer.options[0] };
    case "count":
      return { value: 0 };
    case "echo":
      return { echoed: [...answer.pattern] };
    case "goal":
      return { plan: shortestPlan(scene) };
    case "range":
      return { value: answer.target };
    case "values":
      return { values: {} };
    case "sequence":
      return { sequence: [] };
    case "assignments":
      return { assignments: {} };
    case "assign":
      return { assigned: {} };
    case "path":
      return { path: [] };
    case "program":
      return { program: [{ op: "say", value: { bin: "/", l: 1, r: 0 } }] };
    case "placement":
      return { placements: correctPlacements(scene) };
    case "none":
    default:
      return {};
  }
}

/**
 * The correct (or accepted) response for a step, as the shell client would
 * submit it, derived from what is ON THE WIRE. Acknowledgement kinds and
 * scenes with a visible target (echo / range / placement / goal / none) are
 * fully answerable; a projected scored step (no `correct` / `answer` key)
 * degrades to `{ choiceIndex: 0 }` / `{ order: [] }`, a keyed scene to its
 * first option / zero / no values — and scores honestly, never faked right.
 */
export function correctResponseFor(step: LessonStep): Record<string, unknown> {
  if (step.scene) return { sceneResponse: sceneResponseFor(step.scene) };
  switch (step.kind) {
    case "order":
    case "pads":
      return { order: [...(step.answer ?? [])] };
    case "speak":
      return { transcript: step.micSeed ?? "here is my whole answer out loud" };
    case "move":
      return { count: step.moves ?? 1 };
    default: {
      if (step.choices?.length) {
        const correct = step.choices.findIndex((c) => c.correct);
        return { choiceIndex: correct >= 0 ? correct : 0 };
      }
      return { acknowledged: true };
    }
  }
}

// ---------------------------------------------------------------------------
// Server-held keys through the gated fixture (A06)
// ---------------------------------------------------------------------------

/** Minimal Playwright `APIRequestContext` surface; kept structural so this
 * module stays dependency-free (the lesson-shell sync test reads its source). */
interface FixtureResponse {
  status(): number;
  json(): Promise<unknown>;
}
export interface FixtureApi {
  get(url: string, options?: { headers?: Record<string, string> }): Promise<FixtureResponse>;
  post(url: string, options?: { headers?: Record<string, string>; data?: unknown }): Promise<FixtureResponse>;
}

/** Shared secret header for the web app's `/api/__test__` fixture routes. */
export const FIXTURE_AUTH_HEADER = "x-fixture-auth";

/** Same resolution as utils/clerk-journey.ts: the run-scoped name first. */
function fixtureAuthToken(): string | undefined {
  return process.env.E2E_FIXTURE_AUTH_TOKEN ?? process.env.FIXTURE_AUTH_TOKEN;
}

export interface StepAnswerer {
  /**
   * True when the keyed fixture answered, i.e. the server runs with
   * WEB_TEST_MODE=1 (staging posture) and this process holds the matching
   * FIXTURE_AUTH_TOKEN. False = the fixture is dark (404): local runs
   * without WEB_TEST_MODE then score wrong on scored steps and follow the
   * honest ladder (hint on wrong #1, solve-together on wrong #2 advances).
   */
  keyed: boolean;
  /** The response to submit for `step`: the server-held key when keyed, else `correctResponseFor(step)`. */
  responseFor(step: LessonStep): Promise<Record<string, unknown>>;
}

async function fetchKeys(api: FixtureApi, sessionId: string): Promise<Record<string, Record<string, unknown>> | null> {
  const token = fixtureAuthToken();
  const res = await api.get(`/api/e2e-fixtures/lesson-shell/${encodeURIComponent(sessionId)}/keys`, {
    headers: token ? { [FIXTURE_AUTH_HEADER]: token } : {},
  });
  // 404 is the gate's one answer for "test mode off / token wrong / route
  // absent" (indistinguishable by design): fall back to the wire copy.
  if (res.status() === 404) return null;
  if (res.status() !== 200) {
    throw new Error(`lesson-shell keys fixture answered ${res.status()} for session ${sessionId}`);
  }
  const body = (await res.json()) as { steps?: Record<string, Record<string, unknown>> };
  return body.steps ?? {};
}

/**
 * Per-session answer source. One fixture read up front; a step the snapshot
 * does not know (an adaptive `replacementSteps` insert after the read)
 * re-reads once before degrading to the wire-derived fallback.
 */
export async function stepAnswerer(api: FixtureApi, sessionId: string): Promise<StepAnswerer> {
  let keys = await fetchKeys(api, sessionId);
  return {
    keyed: keys !== null,
    async responseFor(step) {
      if (keys && !keys[step.id]) keys = (await fetchKeys(api, sessionId)) ?? keys;
      return keys?.[step.id] ?? correctResponseFor(step);
    },
  };
}

/** The answer verdict fields the journey specs assert on. */
export interface AnswerVerdict {
  result: string;
  feedback: string;
  advance: boolean;
  completed: boolean;
  nextStepIndex: number | null;
  replacementSteps: LessonStep[] | null;
  stars: number;
  masteryEst: number;
  masteryDelta: number;
  revealHint: string | null;
  /** Server-authorized solve-together reveal; null/absent on every other verdict. */
  reveal?: { choiceIndexes?: number[]; order?: number[]; sceneResponse?: unknown } | null;
}

async function postAnswer(
  api: FixtureApi,
  sessionId: string,
  headers: Record<string, string>,
  data: Record<string, unknown>,
): Promise<AnswerVerdict> {
  const res = await api.post(`/api/lesson-shell/${sessionId}/answer`, { headers, data });
  const body = (await res.json()) as { status: string; data?: AnswerVerdict; error?: unknown };
  if (res.status() !== 200 || body.status !== "success" || !body.data) {
    throw new Error(`answer ${data.stepId as string}: expected 200 success, got ${res.status()} ${JSON.stringify(body)}`);
  }
  return body.data;
}

/**
 * Submit `step` through the real answer route and resolve with the verdict
 * that moved the cursor. Keyed, that is the first verdict (correct/accepted).
 * Unkeyed, a scored step lands `incorrect` (advance:false) on the fallback,
 * and the SAME step is answered once more: the server's ladder then returns
 * `support` with advance:true, the honest solve-together path, never a
 * client-side pretence of correctness.
 */
export async function submitStep(
  api: FixtureApi,
  sessionId: string,
  step: LessonStep,
  answerer: StepAnswerer,
  opts: { headers: Record<string, string>; clientEventId: string },
): Promise<AnswerVerdict> {
  const response = await answerer.responseFor(step);
  const first = await postAnswer(api, sessionId, opts.headers, {
    stepId: step.id,
    response,
    hintsUsed: 0,
    inputMode: "tap",
    clientEventId: opts.clientEventId,
  });
  if (first.advance) return first;
  if (first.result !== "incorrect") {
    throw new Error(`answer ${step.id}: verdict "${first.result}" did not advance and was not the ladder's wrong #1`);
  }
  return postAnswer(api, sessionId, opts.headers, {
    stepId: step.id,
    response,
    hintsUsed: first.revealHint ? 1 : 0,
    inputMode: "tap",
    clientEventId: `${opts.clientEventId}-retry`,
  });
}

/**
 * Black-box A06 / C03 check for a wire step: no answer key travels with it,
 * and the scene subtree is scanned like everything else — there is no
 * exception for `scene.answer` any more (the Stage no longer grades
 * client-side; every check submits a raw snapshot and renders the server
 * verdict). Kind-aware, mirroring `sceneKeyPaths` in @aivo/content-pack:
 * a server-held field of the scene's answer kind, or a coordplot's
 * `bandActivity.missing`, is a leak; the visible stimulus is not.
 */
export function wireStepKeyLeaks(step: LessonStep & { masteryDelta?: unknown }): string[] {
  const leaks: string[] = [];
  if ((step.choices ?? []).some((c) => "correct" in c)) leaks.push("choices[].correct");
  if (!step.scene && "answer" in step && step.answer !== undefined) leaks.push("answer");
  if ("masteryDelta" in step && step.masteryDelta !== undefined) leaks.push("masteryDelta");
  // Scaffold copy is served on the verdict (`feedback`) or through the
  // support ladder (`hint_requested` / `another_way_requested`), never
  // before the answer — 73 authored lines name exactly the correct choice.
  if ("feedbackRight" in step) leaks.push("feedbackRight");
  if ("anotherWay" in step) leaks.push("anotherWay");
  if ("hints" in step) leaks.push("hints");
  const scene = step.scene;
  if (scene) {
    const answer = (scene.answer ?? {}) as { kind?: string } & Record<string, unknown>;
    const kind = typeof answer.kind === "string" ? answer.kind : "";
    const held = (SCENE_SERVER_HELD_ANSWER_FIELDS as Record<string, readonly string[]>)[kind] ?? [];
    for (const field of held) if (field in answer) leaks.push(`scene.answer.${field}`);
    if (scene.bandActivity?.kind === "coordplot" && "missing" in scene.bandActivity) leaks.push("scene.bandActivity.missing");
    // The scene's post-verdict / hint copy states the value the fields above hide (band scenes).
    if ("win" in scene) leaks.push("scene.win");
    if ("nudge" in scene) leaks.push("scene.nudge");
    if ("another" in scene) leaks.push("scene.another");
  }
  return leaks;
}
