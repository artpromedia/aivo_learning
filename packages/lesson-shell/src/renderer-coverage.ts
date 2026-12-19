import type { P4ActivityKind } from "@aivo/content-pack";
import {
  SCENE_PRIMITIVE_TO_STEP_KIND,
  type SceneBandActivity,
  type ScenePrimitive,
} from "@aivo/content-pack/scene-spec";
import {
  ACTIVITY_CARRIER_CAPABILITIES,
  ACTIVITY_TEMPLATES,
  STUDIO_ACTION_BY_TEMPLATE,
  carrierAvailable,
} from "./generated-activity.js";
import { STUDIO_ACTIONS, type StudioAction } from "./generated-activity-contract.js";
import { LEARNER_WORK_RESPONSE_MODES, type LearnerWorkResponseMode } from "./learner-work.js";
import { STEP_KINDS, type StepKind } from "./types.js";

export const SAFE_FALLBACKS = [
  "unknown_activity",
  "studio_unsupported",
  "starter_unsupported",
] as const;
export type SafeFallback = (typeof SAFE_FALLBACKS)[number];
export type RendererRoute =
  | { renderer: string }
  | { fallback: SafeFallback; reason: string };

export interface RendererCoverageEntry {
  check: string;
  projection: string;
  response: string;
  generated: boolean;
  web: RendererRoute;
  mobile: RendererRoute;
}

export interface LearnerWorkModeCoverageEntry {
  status: "accepted" | "partial" | "declared_never_sent";
  note: string;
}

const render = (renderer: string): RendererRoute => ({ renderer });
const STEP_PROJECTION =
  "projectStepForClient strips keyed fields such as choices[].correct and answer; no answer key is sent.";
const SCENE_PROJECTION =
  "projectSceneForClient strips the server-held scene answer; no answer key is sent.";
const STUDIO_PROJECTION =
  "learnerStudioTask projects the task without key-bearing fields; no answer key is sent.";

function stepEntry(
  check: string,
  response: string,
  generated: boolean,
  web: string,
  mobile: string,
): RendererCoverageEntry {
  return {
    check,
    projection: STEP_PROJECTION,
    response,
    generated,
    web: render(web),
    mobile: render(mobile),
  };
}

const plannedTemplates = ACTIVITY_TEMPLATES.filter(
  (template) =>
    Object.prototype.hasOwnProperty.call(ACTIVITY_CARRIER_CAPABILITIES, template.carrier) &&
    carrierAvailable(template.carrier, "standard", "nova", true) === null,
);
const plannedTemplateIds = new Set(plannedTemplates.map((template) => `${template.id}@${template.version}`));

const generatedStepKinds = new Set<StepKind>([
  "welcome",
  "teach",
  ...plannedTemplates.map((template) => template.carrier),
]);

export const STEP_KIND_COVERAGE = {
  welcome: stepEntry("Acknowledgment only; never graded.", "AnswerRequest.acknowledged", generatedStepKinds.has("welcome"), "WelcomeCard", "WelcomeCard"),
  checkin: stepEntry("Unscored choice; recorded as participation.", "AnswerRequest.choiceIndex; checkin is ungraded", generatedStepKinds.has("checkin"), "ChoiceGrid", "ChoiceList"),
  teach: stepEntry("Acknowledgment only; never graded.", "AnswerRequest.acknowledged", generatedStepKinds.has("teach"), "TeachPanel / DeferredTeachingStudio", "TeachCard / ServerTeachingStudio"),
  guided: stepEntry("Keyed choice against the server-held choices[].correct === true.", "AnswerRequest.choiceIndex; guided step outcome", generatedStepKinds.has("guided"), "ChoiceGrid", "ChoiceList"),
  mcq: stepEntry("Keyed choice against the server-held choices[].correct === true.", "AnswerRequest.choiceIndex", generatedStepKinds.has("mcq"), "ChoiceGrid", "ChoiceList"),
  speak: stepEntry("Qualified speech scoring only; typed or tap-attested responses are recorded without learning credit.", "AnswerRequest speech fields; speech response interpretation", generatedStepKinds.has("speak"), "SpeakPanel", "SpeakCard"),
  order: stepEntry("Submitted order is checked against the server-held answer indexes; code scenes use their deterministic scene answer.", "AnswerRequest.order or sceneResponse", generatedStepKinds.has("order"), "OrderList / CodeGrid / RhythmPads", "OrderPicker / CodeGridNative"),
  reflect: stepEntry("Unscored reflection; recorded as participation.", "AnswerRequest.choiceIndex; reflect is ungraded", generatedStepKinds.has("reflect"), "ChoiceGrid", "ChoiceList"),
  exit: stepEntry("Only a response with a server-held correct choice is graded; choice-less or unkeyed exits are accepted unscored.", "AnswerRequest.choiceIndex", generatedStepKinds.has("exit"), "ChoiceGrid", "ChoiceList"),
  intake: stepEntry("Unscored intake; no mastery verdict.", "AnswerRequest.text or choiceIndex", generatedStepKinds.has("intake"), "IntakePanel", "IntakeCard"),
  move: stepEntry("Self-reported movement is participation only; no correctness verdict.", "AnswerRequest.count or acknowledgment", generatedStepKinds.has("move"), "MovePanel", "MoveCard"),
  manipulate: stepEntry("Scene answers are evaluated server-side; answer.kind === none is accepted without a verdict.", "AnswerRequest.sceneResponse", generatedStepKinds.has("manipulate"), "StageScene / BandActivity / ScienceActivity", "StageSceneNative / BandActivityNative / ScienceActivityNative"),
  pads: stepEntry("Echo responses check against the server-held rhythm; answer.kind === none is accepted ungraded.", "AnswerRequest.sceneResponse or order", generatedStepKinds.has("pads"), "RhythmPads / OrderList", "RhythmPadsNative / SceneFallbackCard"),
  ink: stepEntry("Generated open-canvas ink has answer.kind === none and is accepted without mastery credit.", "AnswerRequest scene acknowledgment", generatedStepKinds.has("ink"), "InkPanel", "StageInkActivityNative / InkCanvasNative"),
  story: stepEntry("Unscored retell or choice; no mastery verdict.", "AnswerRequest.text or choiceIndex", generatedStepKinds.has("story"), "StoryStepPanel", "StoryStepPanelNative"),
  game: stepEntry("Choice or ordering checked against the server-held answer.", "AnswerRequest.choiceIndex or order", generatedStepKinds.has("game"), "GameStepPanel", "GameStepPanelNative"),
} satisfies Record<StepKind, RendererCoverageEntry>;

const generatedStudioActions = new Set<StudioAction>(
  plannedTemplates.flatMap((template) => {
    const action = STUDIO_ACTION_BY_TEMPLATE[template.id];
    return action ? [action] : [];
  }),
);

const studioEntry = (
  check: string,
  generated: boolean,
  web: RendererRoute,
  mobile: RendererRoute,
): RendererCoverageEntry => ({
  check,
  projection: STUDIO_PROJECTION,
  response: "aivo.studio-response.v1 / studioResponseSchema",
  generated,
  web,
  mobile,
});

export const STUDIO_ACTION_COVERAGE = {
  mark: studioEntry("Selected option ids are mapped to the server-held keyed choice.", generatedStudioActions.has("mark"), render("StudioWorkSurface"), render("StudioWorkSurface")),
  order: studioEntry("Ordered option ids are checked against the server-held sequence.", generatedStudioActions.has("order"), render("StudioWorkSurface"), render("StudioWorkSurface")),
  model: studioEntry("Numeric model values are checked against the server-held model; on web only place-on-a-line and split-into-parts v2 tasks render, and any other model task exits without substitution.", generatedStudioActions.has("model"), render("StudioWorkSurface"), { fallback: "studio_unsupported", reason: "The native generated workspace shows an unsupported summary and an exit; native v2 model templates render through lessonShellV2Templates, not this workspace." }),
  compose: studioEntry("Typed composition is recorded as work; it is not a deterministic correctness check.", generatedStudioActions.has("compose"), render("StudioWorkSurface"), render("StudioWorkSurface")),
  sketch: studioEntry("Sketch artifacts are retained as unscored work; no visual correctness is inferred.", generatedStudioActions.has("sketch"), render("StudioWorkSurface"), render("StudioWorkSurface")),
  board: studioEntry("Server maps unordered placement work back to the held scene categories.", generatedStudioActions.has("board"), render("GroupedBoard"), render("GroupedBoardNative")),
  observe: studioEntry("Observation is recorded without a keyed correctness verdict; no template maps to this action.", generatedStudioActions.has("observe"), render("StudioWorkSurface"), render("StudioWorkSurface")),
} satisfies Record<StudioAction, RendererCoverageEntry>;

const templateProjection =
  "projectLessonForClient and learnerStudioTask send the task and response options without key-bearing fields; no answer key is sent.";
const templateEntry = (
  templateTag: string,
  check: string,
  response: string,
): RendererCoverageEntry => {
  const [templateId, versionText] = templateTag.split("@");
  const template = ACTIVITY_TEMPLATES.find(
    (candidate) => candidate.id === templateId && candidate.version === Number(versionText),
  );
  const action = template ? STUDIO_ACTION_BY_TEMPLATE[template.id] ?? null : null;
  const actionRoute = action ? STUDIO_ACTION_COVERAGE[action] : null;
  const carrier = template?.carrier;
  const carrierEntry = carrier ? STEP_KIND_COVERAGE[carrier] : null;
  return {
    check,
    projection: templateProjection,
    response,
    generated: plannedTemplateIds.has(templateTag),
    web: actionRoute?.web ?? carrierEntry?.web ?? {
      fallback: "unknown_activity",
      reason: "No generated carrier is available; the client uses its non-scoring unknown-activity exit.",
    },
    mobile: actionRoute?.mobile ?? carrierEntry?.mobile ?? {
      fallback: "unknown_activity",
      reason: "No generated carrier is available; the client uses its non-scoring unknown-activity exit.",
    },
  };
};

export const ACTIVITY_TEMPLATE_COVERAGE: Readonly<
  Record<string, RendererCoverageEntry>
> = {
  "choose-answer@1": templateEntry("choose-answer@1", "Exactly one choice.correct === true is checked by the server.", "aivo.studio-response.v1 mark selection"),
  "work-it-together@1": templateEntry("work-it-together@1", "Exactly one choice.correct === true is checked by the server; guided stage remains guided practice.", "aivo.studio-response.v1 mark selection"),
  "sort-into-groups@1": templateEntry("sort-into-groups@1", "Placements are checked against the server-held scene placement answer.", "aivo.studio-response.v1 board placement"),
  "put-in-order@1": templateEntry("put-in-order@1", "Item order is checked against the server-held answer indexes.", "aivo.studio-response.v1 order"),
  "draw-to-show@1": templateEntry("draw-to-show@1", "Unscored drawing work is accepted without a correctness claim.", "learner-work/v1 artifact or typed_step"),
  "find-the-evidence@1": templateEntry("find-the-evidence@1", "Exactly one passage choice is keyed and checked server-side.", "aivo.studio-response.v1 mark selection"),
  "predict-first@1": templateEntry("predict-first@1", "Prediction is recorded without correctness or mastery credit.", "aivo.studio-response.v1 mark selection"),
  "read-the-results@1": templateEntry("read-the-results@1", "Exactly one results choice is keyed and checked server-side.", "aivo.studio-response.v1 mark selection"),
  "explain-your-thinking@1": templateEntry("explain-your-thinking@1", "Explanation is saved as unscored work; no semantic score is inferred.", "learner-work/v1 typed_step or artifact"),
  "build-the-model@1": templateEntry("build-the-model@1", "Placements are checked against the server-held model categories.", "aivo.studio-response.v1 board placement"),
  "look-back@1": templateEntry("look-back@1", "Reflection is recorded without correctness or mastery credit.", "aivo.studio-response.v1 mark selection"),
};

export const SCENE_PRIMITIVE_COVERAGE = {
  manipulate: {
    ...stepEntry("Deterministic scene placement is checked against server-held categories.", "SceneResponse through AnswerRequest.sceneResponse", plannedTemplates.some((template) => template.carrier === "manipulate"), "StageScene", "StageSceneNative"),
    carrierStepKind: SCENE_PRIMITIVE_TO_STEP_KIND.manipulate as StepKind,
  },
  order: {
    ...stepEntry("Ordering is checked against the server-held item indexes.", "AnswerRequest.order", false, "OrderList", "OrderPicker"),
    carrierStepKind: SCENE_PRIMITIVE_TO_STEP_KIND.order as StepKind,
  },
  pads: {
    ...stepEntry("Echo response is checked against the server-held rhythm.", "SceneResponse through AnswerRequest.sceneResponse", false, "RhythmPads", "RhythmPadsNative"),
    carrierStepKind: SCENE_PRIMITIVE_TO_STEP_KIND.pads as StepKind,
  },
  move: {
    ...stepEntry("Self-reported movement is accepted as participation only.", "AnswerRequest.count or acknowledgment", false, "MovePanel", "MoveCard"),
    carrierStepKind: SCENE_PRIMITIVE_TO_STEP_KIND.move as StepKind,
  },
  speak: {
    ...stepEntry("Qualified speech is checked only by its authorized scorer; fallback is recorded.", "AnswerRequest speech fields", false, "SpeakPanel", "SpeakCard"),
    carrierStepKind: SCENE_PRIMITIVE_TO_STEP_KIND.speak as StepKind,
  },
  checkin: {
    ...stepEntry("Feelings choice is never graded.", "AnswerRequest.choiceIndex", false, "ChoiceGrid", "ChoiceList"),
    carrierStepKind: SCENE_PRIMITIVE_TO_STEP_KIND.checkin as StepKind,
  },
  ink: {
    ...stepEntry("Open-canvas work is unscored and accepted without a correctness verdict.", "AnswerRequest scene acknowledgment", plannedTemplates.some((template) => template.carrier === "ink"), "InkPanel", "InkCanvasNative"),
    carrierStepKind: SCENE_PRIMITIVE_TO_STEP_KIND.ink as StepKind,
  },
  code: {
    ...stepEntry("Code sequence is evaluated against the server-held deterministic scene answer.", "SceneResponse through AnswerRequest.sceneResponse", false, "CodeGrid", "CodeGridNative"),
    carrierStepKind: SCENE_PRIMITIVE_TO_STEP_KIND.code as StepKind,
  },
} satisfies Record<
  ScenePrimitive,
  RendererCoverageEntry & { carrierStepKind: StepKind }
>;

const BAND_RENDERERS = {
  mathlab: { web: "MathBandActivity", mobile: "MathBandActivityNative" },
  novaMath: { web: "NovaMathBand", mobile: "NovaMathBandNative" },
  fracline: { web: "FractionLine", mobile: "FractionLineNative" },
  angle: { web: "AngleTool", mobile: "AngleToolNative" },
  balance: { web: "BalanceAlgebra", mobile: "BalanceAlgebraNative" },
  coordplot: { web: "CoordinatePlane", mobile: "CoordinatePlaneNative" },
  evidence: { web: "EvidenceHighlighter", mobile: "EvidenceHighlighterNative" },
  funcgraph: { web: "FunctionGrapher", mobile: "FunctionGrapherNative" },
  timeline: { web: "Timeline", mobile: "TimelineNative" },
  casefile: { web: "Casefile", mobile: "CasefileNative" },
  classify: { web: "Classify", mobile: "ClassifyNative" },
  mapgrid: { web: "MapGrid", mobile: "MapGridNative" },
  datachart: { web: "DataChartTask", mobile: "DataChartTaskNative" },
  flow: { web: "FlowDiagram", mobile: "FlowDiagramNative" },
  program: { web: "PixelProgram", mobile: "PixelProgramNative" },
  algoviz: { web: "AlgoViz", mobile: "AlgoVizNative" },
  fairtest: { web: "FairTestLab", mobile: "FairTestLabNative" },
  particles: { web: "Particles", mobile: "ParticlesNative" },
  atoms: { web: "Atoms", mobile: "AtomsNative" },
  forces: { web: "Forces", mobile: "ForcesNative" },
  wave: { web: "Wave", mobile: "WaveNative" },
  circuit: { web: "Circuit", mobile: "CircuitNative" },
  linkdiagram: { web: "LinkDiagram", mobile: "LinkDiagramNative" },
  labeldiagram: { web: "LabelDiagram", mobile: "LabelDiagramNative" },
  design: { web: "DesignLoop", mobile: "DesignLoopNative" },
  lever: { web: "Lever", mobile: "LeverNative" },
  orbit: { web: "Orbit", mobile: "OrbitNative" },
  punnett: { web: "Punnett", mobile: "PunnettNative" },
  observe: { web: "Observe", mobile: "ObserveNative" },
  compose: { web: "Compose", mobile: "ComposeNative" },
  organizer: { web: "Organizer", mobile: "OrganizerNative" },
  trace: { web: "Trace", mobile: "TraceNative" },
  soundbox: { web: "Soundbox", mobile: "SoundboxNative" },
  reader: { web: "Reader", mobile: "ReaderNative" },
  annotate: { web: "Annotate", mobile: "AnnotateNative" },
  listen: { web: "Listen", mobile: "ListenNative" },
  rehearse: { web: "Rehearse", mobile: "RehearseNative" },
  converse: { web: "Converse", mobile: "ConverseNative" },
} satisfies Record<SceneBandActivity["kind"], { web: string; mobile: string }>;

const bandEntry = (web: string, mobile: string): RendererCoverageEntry => ({
  check: "Keyed band activity responses use the server-side scene rule; answer.kind === none is accepted ungraded.",
  projection: SCENE_PROJECTION,
  response: "SceneResponse evaluated against the stored scene answer",
  generated: false,
  web: render(web),
  mobile: render(mobile),
});

export const BAND_ACTIVITY_COVERAGE: Readonly<
  Record<SceneBandActivity["kind"], RendererCoverageEntry>
> = Object.fromEntries(
  Object.entries(BAND_RENDERERS).map(([kind, components]) => [
    kind,
    bandEntry(components.web, components.mobile),
  ]),
) as Record<SceneBandActivity["kind"], RendererCoverageEntry>;

const P4_RENDERERS = {
  fairtest: BAND_RENDERERS.fairtest,
  particles: BAND_RENDERERS.particles,
  atoms: BAND_RENDERERS.atoms,
  forces: BAND_RENDERERS.forces,
  wave: BAND_RENDERERS.wave,
  circuit: BAND_RENDERERS.circuit,
  linkdiagram: BAND_RENDERERS.linkdiagram,
  labeldiagram: BAND_RENDERERS.labeldiagram,
  design: BAND_RENDERERS.design,
  lever: BAND_RENDERERS.lever,
  orbit: BAND_RENDERERS.orbit,
  punnett: BAND_RENDERERS.punnett,
  observe: BAND_RENDERERS.observe,
} satisfies Record<P4ActivityKind, { web: string; mobile: string }>;

export const SCIENCE_ACTIVITY_COVERAGE: Readonly<
  Record<P4ActivityKind, RendererCoverageEntry>
> = Object.fromEntries(
  Object.entries(P4_RENDERERS).map(([kind, components]) => [
    kind,
    bandEntry(components.web, components.mobile),
  ]),
) as Record<P4ActivityKind, RendererCoverageEntry>;

export const LEARNER_WORK_MODE_COVERAGE = {
  tap: { status: "accepted", note: "The shared answer and learner-work contracts accept tap responses." },
  type: { status: "accepted", note: "Typed responses are supported by the web and native text controls." },
  voice: { status: "partial", note: "Web capture is consent-gated; native capture depends on the capture build, and Compose may record typed text." },
  aac: { status: "partial", note: "AAC response mode is accepted, but available generated choices are word-based and no licensed symbol set is shipped." },
  switch: { status: "accepted", note: "Switch scanning is registered on both clients without changing the task or its check." },
  partner: { status: "accepted", note: "Partner is an input label on both clients; it does not change the evidence or scoring rule." },
  look: { status: "accepted", note: "Dwell/eye-gaze input is implemented on both clients." },
  draw: { status: "partial", note: "Canvas responses are retained as unscored work; generated submissions send a stroke count or markers, not strokes." },
  pen: { status: "declared_never_sent", note: "The schema declares pen, but current client response methods do not emit it." },
  ink: { status: "declared_never_sent", note: "The schema declares ink, but current client response methods do not emit it." },
} satisfies Record<LearnerWorkResponseMode, LearnerWorkModeCoverageEntry>;

export interface RendererCoverageContract {
  stepKinds: Readonly<Record<string, RendererCoverageEntry>>;
  studioActions: Readonly<Record<string, RendererCoverageEntry>>;
  templates: Readonly<Record<string, RendererCoverageEntry>>;
  scenePrimitives: Readonly<Record<string, RendererCoverageEntry & { carrierStepKind?: string }>>;
  responseModes: Readonly<Record<string, LearnerWorkModeCoverageEntry>>;
  bandActivities?: Readonly<Record<string, RendererCoverageEntry>>;
  scienceActivities?: Readonly<Record<string, RendererCoverageEntry>>;
}

export const RENDERER_COVERAGE: RendererCoverageContract = {
  stepKinds: STEP_KIND_COVERAGE,
  studioActions: STUDIO_ACTION_COVERAGE,
  templates: ACTIVITY_TEMPLATE_COVERAGE,
  scenePrimitives: SCENE_PRIMITIVE_COVERAGE,
  responseModes: LEARNER_WORK_MODE_COVERAGE,
  bandActivities: BAND_ACTIVITY_COVERAGE,
  scienceActivities: SCIENCE_ACTIVITY_COVERAGE,
};

export function rendererCoverageProblems(
  registries: {
    stepKinds: readonly string[];
    studioActions: readonly string[];
    templates: readonly string[];
    scenePrimitives: readonly string[];
    responseModes: readonly string[];
    bandKinds?: readonly string[];
    scienceKinds?: readonly string[];
  },
  coverage: RendererCoverageContract = RENDERER_COVERAGE,
): string[] {
  const problems: string[] = [];
  const report = (item: string) => {
    problems.push(`${item}; add a renderer entry or a declared safe fallback`);
  };
  const checkItems = (
    category: string,
    registry: readonly string[],
    entries: Readonly<Record<string, unknown>> | undefined,
  ) => {
    if (!entries) {
      for (const item of registry) report(`${category} "${item}" has no coverage registry`);
      return;
    }
    const registered = new Set(registry);
    for (const item of registry) {
      if (!Object.prototype.hasOwnProperty.call(entries, item)) {
        report(`${category} "${item}" is missing`);
      }
    }
    for (const item of Object.keys(entries)) {
      if (!registered.has(item)) report(`${category} "${item}" is stale`);
    }
  };

  checkItems("step kind", registries.stepKinds, coverage.stepKinds);
  checkItems("Studio action", registries.studioActions, coverage.studioActions);
  checkItems("activity template", registries.templates, coverage.templates);
  checkItems("scene primitive", registries.scenePrimitives, coverage.scenePrimitives);
  checkItems("learner-work response mode", registries.responseModes, coverage.responseModes);
  if (registries.bandKinds) checkItems("band activity", registries.bandKinds, coverage.bandActivities);
  if (registries.scienceKinds) checkItems("science activity", registries.scienceKinds, coverage.scienceActivities);

  const routeMaps: Array<[string, Readonly<Record<string, unknown>>]> = [
    ["step kind", coverage.stepKinds],
    ["Studio action", coverage.studioActions],
    ["activity template", coverage.templates],
    ["scene primitive", coverage.scenePrimitives],
    ...(coverage.bandActivities ? [["band activity", coverage.bandActivities] as [string, Readonly<Record<string, unknown>>]] : []),
    ...(coverage.scienceActivities ? [["science activity", coverage.scienceActivities] as [string, Readonly<Record<string, unknown>>]] : []),
  ];
  const safeFallbackSet = new Set<string>(SAFE_FALLBACKS);
  for (const [category, entries] of routeMaps) {
    for (const [item, rawEntry] of Object.entries(entries)) {
      if (!rawEntry || typeof rawEntry !== "object") continue;
      const entry = rawEntry as { web?: unknown; mobile?: unknown };
      for (const client of ["web", "mobile"] as const) {
        const route = entry[client];
        if (!route || typeof route !== "object" || !("fallback" in route)) continue;
        const fallback = (route as { fallback?: unknown }).fallback;
        if (typeof fallback !== "string" || !safeFallbackSet.has(fallback)) {
          report(`${category} "${item}" has an undeclared ${client} fallback "${String(fallback)}"`);
        }
      }
    }
  }

  return problems;
}
