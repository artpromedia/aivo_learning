"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AudioLines, Lightbulb, ScanLine, UsersRound } from "lucide-react";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import {
  GALLERY_CARD_SKILL_IDS,
  DOMAIN_TASK_GALLERY_FIXTURES,
  P4_PATTERN_GALLERY_FIXTURES,
  SCIENCE_GALLERY_FIXTURES,
  P5_SCIENCE_SCENES,
  LITERACY_GALLERY_FIXTURES,
  LITERACY_SCENES,
  PATTERN_COVERAGE,
  projectSceneForClient,
  type ClientSceneSpec,
  type SceneSpec,
} from "@aivo/content-pack";
import {
  numericAnswerCorrect,
  SCIENCE_MODEL_IDS,
  type ClientStep,
  type Step,
  type TutorShellIdentity,
} from "@aivo/lesson-shell";
import { DomainTaskPanel } from "@/components/learner/lesson-shell/domain";
import {
  WorkbenchFrame,
  InteractiveCanvas,
  ScanSlider,
  Stepper,
  LocaleNumberInput,
  DataTableChart,
  SimControls,
  SortBins,
  Sequencer,
} from "@/components/learner/stage/kit";
import { BandActivity } from "@/components/learner/stage/band";
import { ScienceActivity } from "@/components/learner/stage/band/science";
import { StageScene } from "@/components/learner/stage/StageScene";
import { applySensory } from "@/lib/sensory";
import { P3Gallery } from "./P3Gallery";
import { P3Messages } from "@/components/learner/stage/band/P3Messages";

const registers = ["prek2", "g35", "g68", "g912"] as const;
const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;
const localeOptions = SUPPORTED_LOCALES;
const kitCards = [
  "kit-frame",
  "kit-canvas",
  "kit-slider",
  "kit-stepper",
  "kit-number",
  "kit-data",
  "kit-sim",
  "kit-sort",
  "kit-sequence",
] as const;
const bandCards = [
  "band-fracline",
  "band-angle",
  "band-balance",
  "band-coordplot",
  "band-evidence",
  "band-funcgraph",
] as const;
const p4Cards = P4_PATTERN_GALLERY_FIXTURES.map(({ cardId }) => cardId);
const p4DensityOrder = ["prek2", "g35", "g68", "g912"] as const;
const stageCards = ["stage-register"] as const;
const domainCards = DOMAIN_TASK_GALLERY_FIXTURES.map(({ cardId }) => cardId);
const scienceCards = SCIENCE_GALLERY_FIXTURES.map(({ cardId }) => cardId);
const sciencePatternByCard: Record<string, string> = {
  "sci-scilab": "P-SCILAB",
  "sci-scilab-ideal-gas": "P-SCILAB",
  "sci-scilab-logistic-population": "P-SCILAB",
  "sci-scilab-plate-spreading": "P-SCILAB",
  "sci-atom": "P-ATOM",
  "sci-periodic": "P-PERIODIC",
  "sci-bonding": "P-BONDING",
  "sci-balance-eq": "P-BALANCEEQ",
  "sci-stoich": "P-STOICH",
  "sci-genetics": "P-GENETICS",
  "sci-genetics-punnett": "P-GENETICS",
  "sci-genetics-punnett-dihybrid": "P-GENETICS",
  "sci-genetics-pedigree": "P-GENETICS",
  "sci-genetics-codon": "P-GENETICS",
  "sci-vectors": "P-VECTORS",
  "sci-datasets": "P-DATASETS",
};
const literacyCards = LITERACY_GALLERY_FIXTURES.map(({ cardId }) => cardId);
const cardGroups = {
  kit: kitCards,
  band: bandCards,
  p4: p4Cards,
  stage: stageCards,
  domain: domainCards,
  science: scienceCards,
  literacy: literacyCards,
} as const;
const cardPaths: Record<string, string[]> = {
  "kit-frame": ["WorkbenchFrame.tsx", "Stepper.tsx", "LocaleNumberInput.tsx"],
  "kit-canvas": ["InteractiveCanvas.tsx"],
  "kit-slider": ["ScanSlider.tsx"],
  "kit-stepper": ["Stepper.tsx"],
  "kit-number": ["LocaleNumberInput.tsx"],
  "kit-data": ["DataTableChart.tsx"],
  "kit-sim": ["SimControls.tsx"],
  "kit-sort": ["SortBins.tsx"],
  "kit-sequence": ["Sequencer.tsx"],
  "band-fracline": ["FractionLine.tsx"],
  "band-angle": ["AngleTool.tsx"],
  "band-balance": ["BalanceAlgebra.tsx"],
  "band-coordplot": ["CoordinatePlane.tsx"],
  "band-evidence": ["EvidenceHighlighter.tsx"],
  "band-funcgraph": ["FunctionGrapher.tsx"],
  ...Object.fromEntries(P4_PATTERN_GALLERY_FIXTURES.map(({ cardId, kind }) => [cardId, [`${kind}.tsx`]])),
  ...Object.fromEntries(LITERACY_GALLERY_FIXTURES.map(({ cardId, sceneId }) => {
    const scene = LITERACY_SCENES.find((item) => item.sceneId === sceneId);
    return [cardId, [scene?.bandActivity?.kind === "compose" ? "literacy/Compose.tsx" : scene?.bandActivity?.kind === "organizer" ? "literacy/Organizer.tsx" : scene?.bandActivity?.kind === "trace" ? "literacy/Trace.tsx" : "literacy/Reading.tsx"]];
  })),
  "stage-register": ["StageScene.tsx"],
  ...Object.fromEntries(
    DOMAIN_TASK_GALLERY_FIXTURES.map(({ cardId, schema }) => [
      cardId,
      [
        schema.startsWith("LANG-") || schema === "NOVA-WP@v1"
          ? "domain/comprehension.tsx"
          : "domain/surfaces.tsx",
      ],
    ]),
  ),
  "sci-scilab": ["band/science/ScilabActivity.tsx"],
  "sci-atom": ["band/science/AtomBuilder.tsx"],
  "sci-periodic": ["band/science/PeriodicTable.tsx"],
  "sci-bonding": ["band/science/BondingBuilder.tsx"],
  "sci-balance-eq": ["band/science/EquationBalancer.tsx"],
  "sci-stoich": ["band/science/ConversionChain.tsx"],
  "sci-genetics": ["band/science/PunnettSquare.tsx"],
  "sci-genetics-punnett": ["band/science/PunnettSquare.tsx"],
  "sci-genetics-punnett-dihybrid": ["band/science/PunnettSquare.tsx"],
  "sci-genetics-pedigree": ["band/science/PedigreeChart.tsx"],
  "sci-genetics-codon": ["band/science/CodonChain.tsx"],
  "sci-vectors": ["band/science/FreeBodyDiagram.tsx"],
  "sci-datasets": ["band/science/DataClaim.tsx"],
  "sci-scilab-ideal-gas": ["band/science/ScilabActivity.tsx"],
  "sci-scilab-logistic-population": ["band/science/ScilabActivity.tsx"],
  "sci-scilab-plate-spreading": ["band/science/ScilabActivity.tsx"],
};

type GalleryState = {
  pattern: string;
  register: (typeof registers)[number];
  level: (typeof levels)[number];
  rm: boolean;
  ls: boolean;
  locale: (typeof localeOptions)[number];
};

function readInitialState(initial: Record<string, string> = {}): GalleryState {
  return {
    pattern: initial.pattern ?? "all",
    register: registers.includes(initial.register as AgeBand)
      ? (initial.register as GalleryState["register"])
      : "g35",
    level: levels.includes(initial.level as GalleryState["level"])
      ? (initial.level as GalleryState["level"])
      : "STANDARD",
    rm: initial.rm === "1",
    ls: initial.ls === "1",
    locale: localeOptions.includes(initial.locale as GalleryState["locale"])
      ? (initial.locale as GalleryState["locale"])
      : "en",
  };
}

function sceneFor(
  kind: string,
  activity: unknown,
  prompt: string,
): ClientSceneSpec {
  const answer =
    kind === "fracline"
      ? { kind: "range", target: 0.5, tolerance: 0.05 }
      : kind === "angle"
        ? { kind: "range", target: 90, tolerance: 2 }
        : kind === "balance"
          ? { kind: "values", expected: { x: 3 } }
          : kind === "coordplot"
            ? { kind: "values", expected: { x: 4, y: 3, area: 12 } }
            : kind === "funcgraph"
              ? { kind: "values", expected: { slope: 2, intercept: 1 } }
              : { kind: "none" };
  return projectSceneForClient({
    sceneId: `gallery-${kind}`,
    tutor: "nova",
    band: "k5",
    theme: "nova-world",
    skill: (
      GALLERY_CARD_SKILL_IDS[`p4-${kind}` as keyof typeof GALLERY_CARD_SKILL_IDS] ??
      GALLERY_CARD_SKILL_IDS[`band-${kind}` as keyof typeof GALLERY_CARD_SKILL_IDS] ??
      []
    )[0] ?? "p4.synthetic",
    primitive: "manipulate",
    variant: "tile",
    prompt,
    greet: prompt,
    sources: [],
    zones: [],
    answer,
    scaffolds: [],
    bandActivity: activity,
  } as unknown as SceneSpec);
}

function p4SceneForRegister(
  fixture: (typeof P4_PATTERN_GALLERY_FIXTURES)[number],
  register: GalleryState["register"],
) {
  const exact = fixture.scenes.find((candidate) => candidate.density === register);
  const target = p4DensityOrder.indexOf(register);
  const scene = exact ?? fixture.scenes.reduce((closest, candidate) => {
    const distance = Math.abs(p4DensityOrder.indexOf(candidate.density) - target);
    const closestDistance = Math.abs(p4DensityOrder.indexOf(closest.density) - target);
    return distance < closestDistance ? candidate : closest;
  });
  return {
    scene,
    exact: Boolean(exact),
    servedDensities: [...new Set(fixture.scenes.map(({ density }) => density))],
  };
}

const galleryTutor: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  emoji: "N",
  subject: "Math",
  color: "var(--brand-600)",
  tint: "var(--brand-wash)",
  border: "var(--border-default)",
  promise: "",
  shell: "default",
};

const scienceTutor: TutorShellIdentity = {
  slug: "spark",
  name: "Spark",
  emoji: "S",
  subject: "Science",
  color: "var(--brand-600)",
  tint: "var(--brand-wash)",
  border: "var(--border-default)",
  promise: "",
  shell: "default",
};

export default function LearningPatternsGallery({
  initialState,
  p7Scenes = [],
}: {
  initialState?: Record<string, string>;
  p7Scenes?: ClientSceneSpec[];
}) {
  return (
    <P3Messages>
      <LearningPatternsGalleryInner initialState={initialState} p7Scenes={p7Scenes} />
    </P3Messages>
  );
}

function LearningPatternsGalleryInner({
  initialState,
  p7Scenes = [],
}: {
  initialState?: Record<string, string>;
  p7Scenes?: ClientSceneSpec[];
}) {
  const t = useTranslations("learningPatterns");
  const p3 = useTranslations("learningPatterns.p3");
  const p7t = useTranslations("learner.lesson.stage.band.p7");
  const kitText = useTranslations("learner.lesson.stage.kit");
  const groupLabel = (group: string) =>
  const groupLabel = (group: string): string =>
    group === "domain" ? t("domain.group") :
    group === "science" ? t("science.gallery.group") :
    group === "literacy" ? t("literacy.group") :
    group === "p4" ? t("p4.group") :
    group === "p7" ? p7t("gallery") : t(`groups.${group}`);
  const p7Cards = p7Scenes.map((scene) => scene.sceneId);
  const groups = { ...cardGroups, p7: p7Cards };
  const [state, setState] = React.useState(() => readInitialState(initialState));
  const [submissions, setSubmissions] = React.useState<Record<string, unknown>>({});
  const [step, setStep] = React.useState(0);
  const [sliderValue, setSliderValue] = React.useState(15);
  const [stepperValue, setStepperValue] = React.useState(3);
  const [number, setNumber] = React.useState("12");
  const [numberChecked, setNumberChecked] = React.useState(false);
  const [hint, setHint] = React.useState(0);
  const [frameCorrect, setFrameCorrect] = React.useState(false);
  const [frameChecked, setFrameChecked] = React.useState(false);
  const [sortSelection, setSortSelection] = React.useState<
    Record<string, string>
  >({});
  const [sequence, setSequence] = React.useState([
    "flower",
    "sprout",
    "seed",
    "fruit",
  ]);
  const [canvasSelection, setCanvasSelection] = React.useState("");
  const [scienceModel, setScienceModel] = React.useState("ideal-gas");
  const register = state.register;
  const preSymbolic = state.level === "PRE_SYMBOLIC";
  const supported = state.level === "SUPPORTED";
  const lowVerbal = state.level === "LOW_VERBAL";
  const nonVerbal = state.level === "NON_VERBAL";
  const optionCount = state.level === "SUPPORTED" ? 3 : preSymbolic ? 1 : 6;
  const selectedCards = state.pattern === "all"
    ? [...kitCards, ...bandCards, ...p4Cards, ...stageCards, ...domainCards, ...scienceCards, ...literacyCards, ...p7Cards]
      : [state.pattern];

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries({
      pattern: state.pattern,
      register: state.register,
      level: state.level,
      rm: state.rm ? "1" : "0",
      ls: state.ls ? "1" : "0",
      locale: state.locale,
    }))
      params.set(key, value);
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}?${params.toString()}`,
    );
    applySensory(state.ls ? "calm" : "standard");
  }, [state]);

  const bandItems = {
    "band-fracline": {
      kind: "fracline",
      activity: { kind: "fracline", denominator: 4, numerator: 2 },
    },
    "band-angle": { kind: "angle", activity: { kind: "angle", start: 0 } },
    "band-balance": {
      kind: "balance",
      activity: { kind: "balance", leftUnits: 2, rightUnits: 5 },
    },
    "band-coordplot": {
      kind: "coordplot",
      activity: {
        kind: "coordplot",
        given: [
          [0, 0],
          [4, 0],
          [0, 3],
        ],
        missing: [4, 3],
      },
    },
    "band-evidence": {
      kind: "evidence",
      activity: {
        kind: "evidence",
        claim: t("evidence.claim"),
        sentences: [t("evidence.one"), t("evidence.two"), t("evidence.three")],
      },
    },
    "band-funcgraph": {
      kind: "funcgraph",
      activity: {
        kind: "funcgraph",
        points: [
          [0, 1],
          [2, 5],
        ],
      },
    },
  } as const;

  const patternBadges = (cardId: string) => {
    const domainFixture = DOMAIN_TASK_GALLERY_FIXTURES.find(
      (entry) => entry.cardId === cardId,
    );
    if (domainFixture) {
      const coverage = PATTERN_COVERAGE.find((entry) =>
        (entry.subDomains as readonly string[]).includes(domainFixture.schema),
      );
      return coverage ? [coverage.id] : [];
    }
    if (sciencePatternByCard[cardId]) return [sciencePatternByCard[cardId]!];
    const literacyFixture = LITERACY_GALLERY_FIXTURES.find((entry) => entry.cardId === cardId);
    const literacyScene = literacyFixture && LITERACY_SCENES.find((entry) => entry.sceneId === literacyFixture.sceneId);
    if (literacyScene?.bandActivity) {
      const { kind } = literacyScene.bandActivity;
      if (kind === "compose") return [literacyScene.tutor === "lingua" ? "P-LIT-COMPOSE-WL" : "P-LIT-COMPOSE"];
      if (kind === "organizer") return [literacyScene.tutor === "lingua" ? "P-LIT-ORGANIZER-TIMELINE-WL" : "P-LIT-ORGANIZER"];
      if (kind === "trace") return ["P-LIT-TRACE"];
      if (kind === "reader") return ["P-LIT-READER"];
      if (kind === "soundbox") return ["P-LIT-SOUNDBOX"];
      if (kind === "annotate") return ["P-LIT-ANNOTATE"];
      if (kind === "listen") return [literacyScene.tutor === "lingua" ? "P-LIT-LISTEN-MATCH-WL" : "P-LIT-LISTEN"];
      if (kind === "rehearse") return [`P-LIT-REHEARSE-${literacyScene.bandActivity.mode.toUpperCase()}`];
      if (kind === "converse") return [`P-LIT-CONVERSE-${literacyScene.bandActivity.mode === "conversation" ? "CONVERSATION" : "TURNS"}`];
    }
    const paths = cardPaths[cardId] ?? [];
    return PATTERN_COVERAGE.filter(
      ({ web }) =>
        web?.some((path) => paths.some((name) => path.endsWith(name))) ?? false,
    ).map(({ id }) => id);
  };

  const renderCard = (cardId: string) => {
    const baseClass = "grid min-w-0 max-w-full content-start gap-3 rounded-xl border border-border-default bg-card p-4";
    const handleSubmission = (response: unknown) => setSubmissions((current) => ({ ...current, [cardId]: response }));
    const domainFixture = DOMAIN_TASK_GALLERY_FIXTURES.find((entry) => entry.cardId === cardId);
    const p7Scene = p7Scenes.find((scene) => scene.sceneId === cardId);
    const p4Fixture = P4_PATTERN_GALLERY_FIXTURES.find((entry) => entry.cardId === cardId);
    const p4Selection = p4Fixture ? p4SceneForRegister(p4Fixture, state.register) : null;
    const p4Scene = p4Selection?.scene ?? null;
    const selectedScilabScene = cardId === "sci-scilab"
      ? P5_SCIENCE_SCENES.find((scene) => scene.scienceActivity?.kind === "scilab" && scene.scienceActivity.model === scienceModel)
      : undefined;
    const literacyFixture = LITERACY_GALLERY_FIXTURES.find((entry) => entry.cardId === cardId);
    const literacyScene = literacyFixture ? LITERACY_SCENES.find((entry) => entry.sceneId === literacyFixture.sceneId) : undefined;
    const title = p7Scene
      ? p7Scene.title ?? p7Scene.prompt
      : domainFixture
        ? t(`domain.schemaTitles.${cardId}`)
        : p4Fixture
          ? t(`p4.kinds.${p4Fixture.kind}.title`)
          : literacyFixture
            ? t(`literacy.cards.${cardId}`)
            : cardId.startsWith("sci-")
              ? t(`science.gallery.cards.${cardId}`)
              : t(`cards.${cardId}`);
    const answerRule = p7Scene
      ? p7t("previewOnly")
      : domainFixture
        ? t("domain.answerRule")
        : p4Fixture
          ? t("p4.answerRule")
          : literacyScene
            ? t(`literacy.rules.${literacyScene.answer.kind}`)
            : cardId.startsWith("sci-")
              ? t("science.gallery.answerRule")
              : t(`rules.${cardId}`);
    const skillIds = p7Scene
      ? [p7Scene.skill]
      : p4Scene
        ? [p4Scene.code]
        : domainFixture
          ? [domainFixture.schema]
          : selectedScilabScene
            ? [selectedScilabScene.skill]
            : literacyScene
              ? [literacyScene.skill]
              : cardId === "stage-register"
                ? ["ccss-math.K.CC.B.5"]
                : GALLERY_CARD_SKILL_IDS[cardId as keyof typeof GALLERY_CARD_SKILL_IDS];
      ? [p4Scene.code]
      : domainFixture
        ? [domainFixture.schema]
        : selectedScilabScene
          ? [selectedScilabScene.skill]
          : literacyScene
            ? [literacyScene.skill]
            : cardId === "stage-register"
              ? ["ccss-math.K.CC.B.5"]
              : GALLERY_CARD_SKILL_IDS[cardId as keyof typeof GALLERY_CARD_SKILL_IDS];
    const localizedNumber = new Intl.NumberFormat(state.locale, { maximumFractionDigits: 1 }).format(0.5);
    const numberAnswer = number === "12" ? localizedNumber : number;
    const sequenceIds = ["seed", "sprout", "flower", "fruit"].slice(0, preSymbolic ? 2 : supported ? 3 : 4);
    const stateText = cardId === "kit-frame" ? frameChecked ? frameCorrect ? t("feedback.correct") : t("feedback.retry") : t("stateLabels.frameAnswer", { value: number }) :
      cardId === "kit-canvas" ? t("stateLabels.canvasSelection", { value: canvasSelection || t("canvasPosition", { row: 1, column: 1 }) }) :
      cardId === "kit-slider" ? t("stateLabels.sliderValue", { value: `${new Intl.NumberFormat(state.locale).format(sliderValue)}°` }) :
      cardId === "kit-stepper" ? t("stateLabels.stepperValue", { value: stepperValue }) :
      cardId === "kit-number" ? numberChecked ? numericAnswerCorrect(numberAnswer, { accepted: [0.5], locale: state.locale }) ? t("feedback.numberCorrect") : t("feedback.retry") : t("stateLabels.parsedValue", { value: numberAnswer }) :
      cardId === "kit-data" ? t("stateLabels.dataSummary", { dogs: 6, cats: 4, fish: 2, birds: 3 }) :
      cardId === "kit-sim" ? t("stateLabels.simulationStep", { value: t(`simulationSteps.${Math.min(step + 1, 4)}`) }) :
      cardId === "kit-sequence" ? t("stateLabels.sequence", { value: sequence.filter((item) => sequenceIds.includes(item)).map((item) => t(`sequence.${item}`)).join(" → ") }) :
      cardId === "kit-sort" ? t("stateLabels.sortPlaced", { placed: Object.keys(sortSelection).length, total: optionCount }) :
      cardId === "band-evidence" ? t("stateLabels.evidenceSelection") :
      cardId.startsWith("band-") ? t(`bandStates.${cardId}`) :
      cardId === "stage-register" ? t("stateLabels.register", { register: t(`registers.${register}`) }) : domainFixture || p4Fixture || literacyScene || p7Scene || cardId.startsWith("sci-") ? "" : t("answerRule");
    const content = (() => {
      if (p7Scene) return <BandActivity key={`${cardId}-${register}-${state.level}-${state.locale}`} scene={p7Scene} learnerAgeBand={register} level={state.level} prefersReducedMotion={state.rm} tutor={{ ...galleryTutor, slug: p7Scene.tutor }} awaitingNext={false} sound={{ cue: () => {}, count: () => {}, note: () => {} }} onSubmit={() => undefined} />;
      if (cardId === "kit-frame") {
        return (
          <WorkbenchFrame register={register}>
            <p>{t("prompts.frame")}</p>
            <section aria-label={t("toolRail")}>
              <Stepper
                register={register}
                value={stepperValue}
                min={0}
                max={10}
                onChange={setStepperValue}
              />
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label={t("prompts.frame")}
              >
                {Array.from(
                  { length: Math.min(stepperValue, 10) },
                  (_, group) => (
                    <div
                      key={group}
                      className="grid gap-1 rounded-lg border border-border-default p-2"
                      role="group"
                      aria-label={t("groupedApples", { group: group + 1 })}
                    >
                      {Array.from({ length: 4 }, (_, apple) => (
                        <span key={apple} aria-hidden>
                          ●
                        </span>
                      ))}
                    </div>
                  ),
                )}
              </div>
            </section>
            <section aria-label={t("response")}>
              <LocaleNumberInput
                register={register}
                locale={state.locale}
                value={number}
                onChange={(next) => {
                  setNumber(next);
                  setFrameChecked(false);
                }}
              />
            </section>
            <button
              className="min-h-11 rounded-lg border border-border-default px-3"
              onClick={() => {
                setFrameCorrect(
                  numericAnswerCorrect(number, {
                    accepted: [12],
                    locale: state.locale,
                  }),
                );
                setFrameChecked(true);
              }}
            >
              {kitText("check")}
            </button>
            {frameChecked && (
              <p role="status">
                {frameCorrect ? t("feedback.correct") : t("feedback.retry")}
              </p>
            )}
            <section aria-label={t("supportRail")}>
              <button
                className="min-h-11 rounded-lg border border-border-default px-3"
                onClick={() => setHint((current) => Math.min(2, current + 1))}
              >
                {t("hint")}
              </button>
              {hint > 0 && <p role="status">{t(`hints.${hint}`)}</p>}
            </section>
          </WorkbenchFrame>
        );
      }
      if (cardId === "kit-canvas") {
        const size = preSymbolic ? 1 : supported ? 3 : 5;
        const target = {
          row: size === 1 ? 1 : 2,
          column: size === 5 ? 4 : size === 3 ? 3 : 1,
        };
        return (
          <>
            <p>{t("prompts.canvas", target)}</p>
            <InteractiveCanvas
              register={register}
              rows={size}
              columns={size}
              targetCell={{
                ...target,
                glyph: "★",
                label: t("prompts.canvas", target),
              }}
              onCellSelect={(row, column) =>
                setCanvasSelection(
                  t("canvasPosition", { row: row + 1, column: column + 1 }),
                )
              }
              describeState={(row, column) =>
                t("canvasPosition", { row: row + 1, column: column + 1 })
              }
            />
          </>
        );
      }
      if (cardId === "kit-slider")
        return (
          <>
            <p>{t("prompts.slider")}</p>
            <ScanSlider
              register={register}
              value={sliderValue}
              min={0}
              max={100}
              step={5}
              label={t("prompts.slider")}
              locale={state.locale}
              onChange={setSliderValue}
            />
          </>
        );
      if (cardId === "kit-stepper")
        return (
          <>
            <p>{t("prompts.stepper")}</p>
            <Stepper
              register={register}
              value={stepperValue}
              min={0}
              max={10}
              onChange={setStepperValue}
            />
          </>
        );
      if (cardId === "kit-number") {
        return (
          <>
            <p>{t("prompts.number")}</p>
            <LocaleNumberInput
              register={register}
              locale={state.locale}
              value={numberAnswer}
              onChange={(next) => {
                setNumber(next);
                setNumberChecked(false);
              }}
            />
            <button
              className="min-h-11 rounded-lg border border-border-default px-3"
              onClick={() => setNumberChecked(true)}
            >
              {kitText("check")}
            </button>
          </>
        );
      }
      if (cardId === "kit-data")
        return (
          <>
            <p>{t("prompts.data")}</p>
            <DataTableChart
              register={register}
              rows={[
                { label: t("pets.dogs"), value: 6 },
                { label: t("pets.cats"), value: 4 },
                { label: t("pets.fish"), value: 2 },
                { label: t("pets.birds"), value: 3 },
              ]}
            />
          </>
        );
      if (cardId === "kit-sim")
        return (
          <>
            <p>{t("prompts.sim")}</p>
            <SimControls
              register={register}
              totalSteps={4}
              reducedMotion={state.rm}
              onStep={setStep}
            />
          </>
        );
      if (cardId === "kit-sort") {
        const animals = [
          {
            id: "dog",
            label: t("sortAnimals.dog"),
            glyph: lowVerbal ? "●" : undefined,
          },
          {
            id: "fish",
            label: t("sortAnimals.fish"),
            glyph: lowVerbal ? "■" : undefined,
          },
          {
            id: "eagle",
            label: t("sortAnimals.eagle"),
            glyph: lowVerbal ? "▲" : undefined,
          },
          {
            id: "frog",
            label: t("sortAnimals.frog"),
            glyph: lowVerbal ? "◆" : undefined,
          },
          {
            id: "cat",
            label: t("sortAnimals.cat"),
            glyph: lowVerbal ? "●" : undefined,
          },
          {
            id: "shark",
            label: t("sortAnimals.shark"),
            glyph: lowVerbal ? "■" : undefined,
          },
        ];
        const choices = supported
          ? animals.filter(({ id }) => id !== "eagle").slice(0, 3)
          : animals.slice(0, optionCount);
        return (
          <>
            <p>{t("prompts.sort")}</p>
            <SortBins
              register={register}
              items={choices}
              bins={[
                { id: "land", label: t("bins.land") },
                { id: "water", label: t("bins.water") },
                { id: "air", label: t("bins.air") },
              ].slice(0, preSymbolic ? 1 : supported ? 2 : 3)}
              singleSwitch={nonVerbal}
              onCheck={(_correct, assignments) => setSortSelection(assignments)}
              acceptedAssignments={[
                Object.fromEntries(
                  choices.map(({ id }) => [
                    id,
                    id === "dog" || id === "cat" || id === "frog"
                      ? "land"
                      : id === "fish" || id === "shark"
                        ? "water"
                        : "air",
                  ]),
                ),
              ]}
            />
            {lowVerbal && (
              <p>
                <span aria-hidden="true">●</span> {t("audioFirst")}
              </p>
            )}
          </>
        );
      }
      if (cardId === "kit-sequence") {
        const items = sequenceIds.map((id) => ({
          id,
          label: t(`sequence.${id}`),
        }));
        const currentOrder = sequence.filter((id) =>
          items.some((item) => item.id === id),
        );
        return (
          <>
            <p>{t("prompts.sequence")}</p>
            <Sequencer
              register={register}
              items={items}
              order={currentOrder}
              acceptedOrders={[items.map(({ id }) => id)]}
              onOrderChange={setSequence}
            />
          </>
        );
      }
      if (cardId.startsWith("band-")) {
        const fixture = bandItems[cardId as keyof typeof bandItems];
        return <BandActivity scene={sceneFor(fixture.kind, fixture.activity, t("prompts.band"))}
          learnerAgeBand={register} singleSwitch={nonVerbal} prefersReducedMotion={state.rm} tutor={galleryTutor}
          awaitingNext={false} sound={{ cue: () => {}, count: () => {}, note: () => {} }} onSubmit={handleSubmission} />;
      }
      if (cardId.startsWith("p4-")) {
        const servedBands = p4Selection!.servedDensities
          .map((density) => t(`registers.${density}`));
        const localizedBands = new Intl.ListFormat(state.locale, { style: "long", type: "conjunction" }).format(servedBands);
        return <>
          {!p4Selection!.exact && (
            <>
              <p>{t("p4.gallery.servedBands", { bands: localizedBands })}</p>
              <p><strong>{t("p4.gallery.nearestExemplar", { register: t(`registers.${p4Scene!.density}`) })}</strong></p>
            </>
          )}
          <BandActivity scene={projectSceneForClient(p4Scene!.scene)}
            learnerAgeBand={register} singleSwitch={nonVerbal} prefersReducedMotion={state.rm} tutor={galleryTutor}
            awaitingNext={false} sound={{ cue: () => {}, count: () => {}, note: () => {} }} onSubmit={() => undefined} />
        </>;
      }
      if (cardId.startsWith("sci-")) {
        const fixture = SCIENCE_GALLERY_FIXTURES.find(
          (entry) => entry.cardId === cardId,
        )!;
        const switchedScene =
          cardId === "sci-scilab" && selectedScilabScene
            ? projectSceneForClient(selectedScilabScene)
            : fixture.scene;
        return (
          <div className="grid gap-3">
            {cardId === "sci-scilab" && (
              <label className="grid gap-1">
                {t("science.gallery.model")}
                <select
                  className="min-h-11 rounded-md border border-border-default px-3"
                  value={scienceModel}
                  onChange={(event) => setScienceModel(event.target.value)}
                >
                  {SCIENCE_MODEL_IDS.map((id) => (
                    <option key={id} value={id}>
                      {t(`science.models.${id}.name`)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <ScienceActivity
              key={`${cardId}-${scienceModel}`}
              scene={switchedScene}
              learnerAgeBand={register}
              prefersReducedMotion={state.rm}
              presentationLevel={state.level}
              hideModelSelector={cardId === "sci-scilab"}
              tutor={scienceTutor}
              awaitingNext={false}
              sound={{ cue: () => {}, count: () => {}, note: () => {} }}
              onSubmit={() => undefined}
            />
          </div>
        );
      }
      if (literacyScene) {
        return <BandActivity
          scene={projectSceneForClient(literacyScene)}
          learnerAgeBand={register}
          singleSwitch={nonVerbal}
          prefersReducedMotion={state.rm}
          tutor={{ ...galleryTutor, slug: literacyScene.tutor }}
          awaitingNext={false}
          sound={{ cue: () => {}, count: () => {}, note: () => {} }}
          onSubmit={() => undefined}
        />;
      }
      if (cardId.startsWith("domain-")) {
        const fixture = DOMAIN_TASK_GALLERY_FIXTURES.find(
          (entry) => entry.cardId === cardId,
        )!;
        const domainStep = fixture.step as unknown as ClientStep;
        const presentationMode = {
          STANDARD: "standard",
          SUPPORTED: "supported",
          LOW_VERBAL: "low_verbal",
          NON_VERBAL: "non_verbal",
          PRE_SYMBOLIC: "pre_symbolic",
        }[state.level] as
          | "standard"
          | "supported"
          | "low_verbal"
          | "non_verbal"
          | "pre_symbolic";
        return (
          <DomainTaskPanel
            step={domainStep}
          register={register}
          presentationMode={presentationMode}
          onRespond={handleSubmission}
          readAloud={() => undefined}
          task={{
            planVersion: 1,
            resume: null,
            requestSupport: async () => ({ kind: "unavailable" }),
            saveDraft: async () => ({ kind: "unavailable" }),
          } as never}
        />
        );
      }
      const stagePrompt = t("prompts.stageQuestion");
      const stageScene = projectSceneForClient(
        {
          sceneId: "gallery-k5-register",
          tutor: "nova",
          band: "k5",
          theme: "nova-world",
          skill: "ccss-math.K.CC.B.5",
          primitive: "manipulate",
          variant: "tile",
          prompt: stagePrompt,
          greet: stagePrompt,
          sources: [
            { label: "★", category: "counter" },
            { label: "★", category: "counter" },
            { label: "★", category: "counter" },
          ],
          zones: [{ accepts: "*" }, { accepts: "*" }, { accepts: "*" }],
          answer: {
            kind: "choice",
            options: [2, 3, 4],
            correct: 3,
            question: stagePrompt,
            reduced: [1],
          },
          scaffolds: [
            t("stageHints.nudge"),
            t("stageHints.strategy"),
            t("stageHints.showMe"),
          ],
        } as unknown as SceneSpec,
        { reducedChoices: state.level !== "STANDARD" },
      );
      return (
        <div className="w-full min-w-0 overflow-hidden">
          <StageScene
            step={
              {
                id: "gallery-practice",
                stage: "practice",
                kind: "manipulate",
                prompt: stagePrompt,
                hints: [
                  t("stageHints.nudge"),
                  t("stageHints.strategy"),
                  t("stageHints.showMe"),
                ],
              } as Step
            }
            scene={stageScene}
            learnerAgeBand={register}
            prefersReducedMotion={state.rm}
            tutor={galleryTutor}
            awaitingNext={false}
            sound={{ cue: () => {}, count: () => {} }}
            onSubmit={() => undefined}
            reducedChoices={state.level !== "STANDARD"}
          />
        </div>
      );
    })();
    const badges = patternBadges(cardId);
    const scrollableSurface =
      cardId === "stage-register" || cardId === "kit-canvas";
    return (
      <article
        key={cardId}
        className={`${baseClass} ${domainFixture || literacyScene || p4Fixture || p7Scene ? "col-span-full w-full max-w-3xl min-w-0 justify-self-start" : cardId === "stage-register" || cardId.startsWith("sci-") ? "col-span-full w-full max-w-none min-w-0" : ""}`}
        data-pattern={cardId}
      >
        {!p4Fixture && (!p7Scene || p7Scene.title !== p7Scene.prompt) && <h3 className="min-w-0 max-w-full text-lg font-semibold">{title}</h3>}
        {badges.length > 0 && (
          <div
            className="flex min-w-0 max-w-full flex-wrap gap-2"
            role="group"
            aria-label={t("servedPatterns")}
          >
            {badges.map((id) => (
              <span
                key={id}
                className="max-w-full rounded-full border border-border-default px-2 py-1 [overflow-wrap:anywhere]"
              >
                {id}
              </span>
            ))}
          </div>
        )}
        <div
          className="flex min-w-0 max-w-full flex-wrap gap-2"
          role="group"
          aria-label={t("skill")}
        >
          {skillIds.map((id) => (
            <span
              key={id}
              className="max-w-full rounded-full border border-border-default px-2 py-1 [overflow-wrap:anywhere]"
            >
              {id}
            </span>
          ))}
        </div>
        </div>
        {!p4Fixture && <p className="min-w-0 max-w-full"><strong>{t("answerRule")}:</strong> {domainFixture ? t("domain.answerRule") : cardId.startsWith("sci-") ? t("science.gallery.answerRule") : answerRule}</p>}
        {state.level !== "STANDARD" && (
          <p className="flex items-center gap-2">
            {supported && <Lightbulb aria-hidden="true" size={16} />}
            {lowVerbal && <AudioLines aria-hidden="true" size={16} />}
            {nonVerbal && (
              <>
                <ScanLine aria-hidden="true" size={16} />
                <UsersRound aria-hidden="true" size={16} />
              </>
            )}
            {t(`levelGuidance.${state.level}`)}
          </p>
        )}
        {nonVerbal && !domainFixture && (
          <p>
            {t("partnerNote")}: {t("levelGuidance.partnerNote")}
          </p>
        )}
        {!p7Scene && stateText ? (
          <output className="min-w-0 max-w-full" aria-live="polite">
            {stateText}
          </output>
        ) : null}
        <div
          className={`min-w-0 max-w-full ${scrollableSurface ? "overflow-x-auto" : ""} ${cardId.startsWith("band-") ? "[contain:paint]" : ""}`}
          role={scrollableSurface ? "region" : undefined}
          tabIndex={scrollableSurface ? 0 : undefined}
          aria-label={scrollableSurface ? title : undefined}
        >
          {content}
        </div>
        {cardId in submissions ? <p role="status" className="text-sm text-muted">{t("submissionReceived")}</p> : null}
      </article>
    );
  };

  return (
    <main className={`mx-auto grid min-w-0 max-w-7xl grid-cols-1 gap-5 p-4${selectedCards.some((id) => p7Cards.includes(id)) ? " p7-gallery" : ""}`} style={{ overflowWrap: "anywhere" }} data-sensory={state.ls ? "calm" : "standard"}>
      <header className="grid gap-2">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p>{t("description")}</p>
        <Link
          className="text-link underline"
          href="/design-system/learning-patterns?nova=count-tag"
        >
          {t("nova.gallery")}
        </Link>
        <Link className="text-link underline" href="/design-system">
          {t("backToDesignSystem")}
        </Link>
      </header>
      <section
        className="flex flex-wrap items-end gap-3"
        aria-label={t("controls")}
      >
        <label className="grid min-w-0 max-w-full gap-1">
          {t("pattern")}
          <select
            className="min-h-11 w-full min-w-0 max-w-full"
            value={state.pattern}
            onChange={(event) =>
              setState({ ...state, pattern: event.target.value })
            }
          >
            <option value="all">{t("allPatterns")}</option>
            <option value="p3">Nova · 6–12</option>
            {[
              "ratio",
              "rational",
              "equation",
              "function",
              "geometry",
              "statistics",
              "probability",
              "trigonometry",
              "proof",
            ].map((mode) => (
              <option key={mode} value={`p3-${mode}`}>
                Nova · {p3(mode + "Title")}
              </option>
            ))}
            {Object.entries(groups).map(([group, ids]) => (
              <optgroup
                key={group}
                label={
                  group === "domain"
                    ? t("domain.group")
                    : group === "p4"
                      ? t("p4.group")
                      : group === "science"
                      ? t("science.gallery.group")
                      : t(`groups.${group}`)
                }
              >
                <option value={group}>
                  {group === "domain"
                    ? t("domain.group")
                    : group === "p4"
                      ? t("p4.group")
                      : group === "science"
                      ? t("science.gallery.group")
                      : t(`groups.${group}`)}
                </option>
                {ids.map((id) => {
                  const key = id.startsWith("sci-")
                    ? `science.gallery.cards.${id}`
                    : `cards.${id}`;
                  return (
                    <option key={id} value={id}>
                      {t.has(key) ? t(key) : id}
                    </option>
                  );
                })}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 max-w-full gap-1">
          {t("register")}
          <select
            className="min-h-11 w-full min-w-0 max-w-full"
            value={
              state.register === "prek2" || state.register === "g35"
                ? "k5"
                : state.register
            }
            onChange={(event) =>
              setState({
                ...state,
                register:
                  event.target.value === "k5"
                    ? "g35"
                    : (event.target.value as GalleryState["register"]),
              })
            }
          >
            <option value="k5">{t("registers.k5")}</option>
            <option value="g68">{t("registers.g68")}</option>
            <option value="g912">{t("registers.g912")}</option>
          </select>
        </label>
        {(state.register === "prek2" || state.register === "g35") && (
          <label className="grid min-w-0 max-w-full gap-1">
            {t("density")}
            <select
              className="min-h-11 w-full min-w-0 max-w-full"
              value={state.register}
              onChange={(event) =>
                setState({
                  ...state,
                  register: event.target.value as GalleryState["register"],
                })
              }
            >
              <option value="prek2">{t("densityNames.prek2")}</option>
              <option value="g35">{t("densityNames.g35")}</option>
            </select>
          </label>
        )}
        <label className="grid min-w-0 max-w-full gap-1">
          {t("level")}
          <select
            className="min-h-11 w-full min-w-0 max-w-full"
            value={state.level}
            onChange={(event) =>
              setState({
                ...state,
                level: event.target.value as GalleryState["level"],
              })
            }
          >
            {levels.map((level) => (
              <option key={level} value={level}>
                {t(`levels.${level}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={state.rm}
            onChange={(event) =>
              setState({ ...state, rm: event.target.checked })
            }
          />
          {t("reducedMotion")}
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={state.ls}
            onChange={(event) =>
              setState({ ...state, ls: event.target.checked })
            }
          />
          {t("lowStimulation")}
        </label>
        <label className="grid min-w-0 max-w-full gap-1">
          {t("locale")}
          <select
            className="min-h-11 w-full min-w-0 max-w-full"
            value={state.locale}
            onChange={(event) => {
              const params = new URLSearchParams(window.location.search);
              params.set("locale", event.target.value);
              window.location.assign(
                `/design-system/learning-patterns?${params.toString()}`,
              );
            }}
          >
            {localeOptions.map((locale) => (
              <option key={locale}>{locale}</option>
            ))}
          </select>
        </label>
      </section>
      {(state.pattern === "all" ||
        state.pattern === "p3" ||
        state.pattern.startsWith("p3-")) && (
        <P3Gallery
          register={register}
          level={state.level}
          pattern={state.pattern}
          locale={state.locale}
          reducedMotion={state.rm}
          lowStimulation={state.ls}
        />
      )}
      {Object.entries(groups).flatMap(([group, ids]) => {
        const cards = ids.filter((id) => selectedCards.includes(id));
        if (!cards.length) return [];
        return (
          <section
            key={group}
            className="grid gap-4"
            aria-labelledby={`group-${group}`}
          >
            <h2 id={`group-${group}`} className="text-xl font-semibold">
              {groupLabel(group)}
            </h2>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 min-[834px]:grid-cols-[repeat(2,minmax(0,1fr))] min-[1440px]:grid-cols-[repeat(3,minmax(0,1fr))]">
              {cards.map(renderCard)}
            </div>
          </section>
        );
      })}
    </main>
  );
}
