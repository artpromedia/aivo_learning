"use client";

/**
 * D02/D03 domain surfaces (§15/§17): the registry keyed by
 * `step.domainTask.schema`. A step with no domainTask renders nothing here;
 * a schema the registry doesn't know renders the honest "general practice"
 * note (domain.genericFallback) — never labelled evaluated-limited.
 *
 * The submitted response travels as `answer.domainResponse {schema, value}`;
 * scoring is the server's job (scorer pending → verdict unscored, never
 * marked wrong client-side).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import {
  registerFallbackForContentBand,
  type AgeBand,
  type LearnerPresentationMode,
} from "@aivo/learner-ui/presentation";
import {
  type ClientStep,
  type DomainSurfaceVariant,
  type TaskBinding,
  type TaskSupportResumeState,
} from "@aivo/lesson-shell/client";
import type { SpatialScene, WorkspaceDraft } from "@aivo/stage-runtime/learner";
import { TS_SCHEMAS } from "@/lib/comprehension-language/contract";
import type { LessonSessionActions } from "@/lib/lesson-shell/useLessonSession";
import type { ReadAloudOptions } from "@/lib/lesson-shell/read-aloud";
import { SentenceBuilderSurface, TenseTimeSurface, WordProblemSurface } from "./comprehension";
import { DomainCapabilityNote, DomainEvidenceLine, useDomainSubmit } from "./honesty";
import { useSurfaceSubmission } from "@/lib/tutor-stage/useSurfaceSubmission";
import { domainResponseArtifact, scoringTarget, type SurfaceScope } from "@/lib/tutor-stage/surfaceScoring";
import { SurfaceReceiptReview } from "../../SurfaceReceiptReview";
import { controlStyle, registerSurface, targetStyle } from "../../stage/kit/kitStyles";
import { LocaleNumberInput } from "../../stage/kit/LocaleNumberInput";
import { useLocale } from "next-intl";
import { DomainFrame, DomainTextField, HearButton, useDomainVariant } from "./domainKit";
import { WHOLE_LEARNER_SURFACES } from "./wholeLearner";

export { useDomainVariant };
/** task-support@v1 wiring from the session (absent → supports/drafts not offered, answers unbound). */
export interface TaskSupportCtx {
  planVersion: number | null;
  resume: TaskSupportResumeState | null;
  requestSupport: LessonSessionActions["requestTaskSupport"];
  saveDraft: LessonSessionActions["saveTaskDraft"];
}

export interface DomainTaskCtx {
  step: ClientStep;
  register?: AgeBand;
  presentationMode?: LearnerPresentationMode;
  variant?: DomainSurfaceVariant;
  surfaceScope?: SurfaceScope;
  /** Send {schema, value} back — travels as answer.domainResponse. Resolves
   *  with the shared hook's outcome (verdict · null offline · not-sent) for
   *  surfaces that render the server receipt. */
  onRespond: (value: unknown, opts?: { taskBinding?: TaskBinding }) => void | Promise<unknown>;
  /** Access support: speak text with the lesson's TTS (never lowers independence). */
  readAloud?: (text: string, opts?: ReadAloudOptions) => void;
  task?: TaskSupportCtx;
  /** Reduced-motion rendering (switch/keyboard always work). */
  reducedMotion?: boolean;
  /** Low-stimulation mode (CS3): disables decorative motion and calming ground. */
  lowStimulation?: boolean;
  /** Learner requested haptic feedback on supported devices (CS7). */
  hapticsEnabled?: boolean;
  /** Uncommitted Learner Stage V1 draft carried over when stageEnabled flips mid-step. */
  preservedStageDraft?: WorkspaceDraft | null;
}

function DomainVariantFrame({
  variant,
  step,
  readAloud,
  children,
}: {
  variant: DomainSurfaceVariant;
  step: ClientStep;
  readAloud?: DomainTaskCtx["readAloud"];
  children: React.ReactNode;
}) {
  const t = useTranslations("learningPatterns.domain");
  const [typingOpen, setTypingOpen] = React.useState(variant.typingDefault === "shown");
  const register = variant.register;
  const schema = step.domainTask?.schema;
  const surfaceHasAudioControl = ["SAGE-DEC@v1", "SAGE-FLU@v1", "ECHO-COMM@v1", "LING-L@v1"].includes(schema ?? "");
  const surfaceHasTypingControl = ["SAGE-DEC@v1", "SAGE-FLU@v1", "ECHO-COMM@v1"].includes(schema ?? "");
  const target = `var(--register-${register}-target)`;
  const payload = step.domainTask?.payload as Record<string, unknown> | undefined;
  const problem = payload?.problem as { text?: unknown } | undefined;
  const prompt =
    step.prompt ??
    (typeof payload?.prompt === "string" ? payload.prompt : undefined) ??
    (typeof payload?.audioScript === "string" ? payload.audioScript : undefined) ??
    (typeof payload?.passage === "string" ? payload.passage : undefined) ??
    (typeof problem?.text === "string" ? problem.text : "");
  return (
    <div
      data-domain-surface
      data-register={variant.register}
      data-level={variant.level}
      data-domain-level={variant.level}
      data-domain-audio-first={variant.audioFirst}
      data-domain-chunked={variant.chunked}
      data-domain-single-switch={variant.singleSwitch}
      data-domain-typing={variant.typingDefault}
      data-domain-typing-open={typingOpen}
      data-domain-prompt-length={variant.promptLength}
      style={registerSurface(register)}
    >
      <style>{`[data-domain-surface] button,[data-domain-surface] input,[data-domain-surface] textarea,[data-domain-surface] select { box-sizing:border-box; min-height:${target}; min-width:${target}; border:1px solid var(--border-default); border-radius:var(--radius-row); background:var(--card); color:var(--ink); font-size:var(--register-${register}-type-body); padding:var(--space-2) var(--space-3); } [data-domain-surface] [aria-pressed="true"] { background:var(--brand-wash); border-color:var(--brand-600); } [data-domain-surface] button:focus-visible,[data-domain-surface] input:focus-visible,[data-domain-surface] textarea:focus-visible,[data-domain-surface] select:focus-visible { outline:var(--focus-ring-width) solid var(--focus-ring-color); outline-offset:var(--focus-ring-offset); } [data-domain-surface][data-domain-typing="behindToggle"][data-domain-typing-open="false"] input[type="text"],[data-domain-surface][data-domain-typing="behindToggle"][data-domain-typing-open="false"] input:not([type]),[data-domain-surface][data-domain-typing="behindToggle"][data-domain-typing-open="false"] textarea { display:none; } [data-domain-surface] [data-domain-chunk] { display:block; margin-block:var(--space-2); }`}</style>
      {variant.audioFirst && !surfaceHasAudioControl && readAloud && prompt ? (
        <button type="button" data-testid="domain-audio-first" onClick={() => readAloud(prompt)}>
          {t("listen")}
        </button>
      ) : null}
      {variant.typingDefault === "behindToggle" && !surfaceHasTypingControl && schema !== "CHR-SEQ@v1" ? (
        <button
          type="button"
          aria-expanded={typingOpen}
          data-testid="domain-typing-toggle"
          onClick={() => setTypingOpen((open) => !open)}
        >
          {t(typingOpen ? "hideTyping" : "showTyping")}
        </button>
      ) : null}
      {children}
    </div>
  );
}

export function LanguagePairChips({
  instruction,
  target,
}: {
  instruction: string;
  target: string | null;
}) {
  const t = useTranslations("lingua");
  const register = registerFallbackForContentBand("k5");
  return (
    <div data-testid="lingua-pair-chips" style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${register}-gap)` }} role="note" aria-label={t("pairAria")}>
      <span style={{ ...targetStyle(register), ...controlStyle }}>
        {t("instructionsIn", { lang: instruction })}
      </span>
      {target ? (
        <span style={{ ...targetStyle(register), ...controlStyle }}>
          {t("practisingIn", { lang: target })}
        </span>
      ) : null}
    </div>
  );
}

/** Four-track progress: listen / read / speak / write stay SEPARATE — never
 *  one blended score (§16 D02). */
export function FourTrackProgress({
  tracks,
}: {
  tracks: { listen: number | null; read: number | null; speak: number | null; write: number | null };
}) {
  const t = useTranslations("lingua");
  const register = registerFallbackForContentBand("k5");
  const keys = ["listen", "read", "speak", "write"] as const;
  return (
    <ul data-testid="lingua-four-track" style={{ display: "grid", gap: `var(--register-${register}-gap)`, padding: 0, listStyle: "none" }} aria-label={t("tracksAria")}>
      {keys.map((k) => (
        <li key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: `var(--register-${register}-type-body)` }} data-track={k}>
          <span>{t(`track.${k}`)}</span>
          <span>{tracks[k] == null ? t("trackNone") : `${tracks[k]}%`}</span>
        </li>
      ))}
    </ul>
  );
}

/** Construct swap: typing on a speak task practises writing — say so. */
export function ConstructSwapBanner({ from, to }: { from: string; to: string }) {
  const t = useTranslations("lingua");
  const register = registerFallbackForContentBand("k5");
  return (
    <p role="status" data-testid="lingua-construct-swap" style={{ padding: "var(--space-2) var(--space-3)", border: "1px solid var(--border-default)", borderRadius: "var(--radius-card)", color: "var(--ink)", fontSize: `var(--register-${register}-type-label)` }}>
      {t("constructSwap", { from, to })}
    </p>
  );
}

/** Honest fallback: this tutor's own activity isn't built — general practice. */
export function GenericDomainTask({ step, onRespond }: DomainTaskCtx) {
  const t = useTranslations("domain");
  const variant = useDomainVariant({ step, onRespond });
  return (
    <DomainFrame variant={variant} title={t("genericFallback")} prompt={step.prompt} testId="domain-generic">
      <p>{t("genericFallback")}</p>
      <button type="button" data-register-target={variant.register} style={{ ...targetStyle(variant.register), ...controlStyle }} onClick={() => onRespond({ acknowledged: true })}>
        {t("continue")}
      </button>
    </DomainFrame>
  );
}

/* ---- Schema-keyed surfaces (the first drawn set; more land as Claude
   Code's scorers do — an unregistered schema falls back honestly). ---- */

function LinguaSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("lingua");
  const domainT = useTranslations("learningPatterns.domain");
  const dt = ctx.step.domainTask!;
  const p = dt.payload as { prompt?: string; targetUtterance?: string; rubricNote?: string; instructionLanguage?: string; targetLanguage?: string };
  const contextVariant = useDomainVariant(ctx);
  const variant = ctx.variant ?? contextVariant;
  const track =
    dt.schema === "LING-L@v1" ? "listen" : dt.schema === "LING-R@v1" ? "read"
    : dt.schema === "LING-S@v1" ? "speak" : "write";
  const [text, setText] = React.useState("");
  const prompt = p.prompt ?? t(`prompt.${track}`);
  return (
    <DomainFrame variant={variant} title={t(`track.${track}`)} prompt={prompt} testId="lingua-surface" dataTrack={track}>
      {p.instructionLanguage ? <LanguagePairChips instruction={p.instructionLanguage} target={p.targetLanguage ?? null} /> : null}
      {track === "listen" ? <HearButton readAloud={ctx.readAloud} text={p.targetUtterance ?? prompt} label={domainT("hearWord")} register={variant.register} testId="lingua-hear" /> : null}
      {track === "read" ? (
        <p>{t("readNoAloud")}</p>
      ) : null}
      {track === "speak" ? (
        <p>{p.rubricNote ?? t("speakRubric")}</p>
      ) : null}
      <DomainTextField
        register={variant.register}
        label={t(`answerAria.${track}`)}
        type="text"
        testId="lingua-answer"
        value={text}
        onChange={setText}
      />
      <button
        type="button"
        data-register-target={variant.register}
        style={{ ...targetStyle(variant.register), ...controlStyle }}
        onClick={() => ctx.onRespond({ text })}
        disabled={!text.trim()}
      >
        {t("check")}
      </button>
    </DomainFrame>
  );
}

function RatioTableSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const locale = useLocale();
  const contextVariant = useDomainVariant(ctx);
  const variant = ctx.variant ?? contextVariant;
  const p = ctx.step.domainTask!.payload as { rows: { cells: (string | number | null)[] }[]; prompt?: string };
  const [cells, setCells] = React.useState<Record<string, string>>({});
  return (
    <DomainFrame variant={variant} title={p.prompt ?? ctx.step.prompt ?? t("genericFallback")} prompt={p.prompt ?? ctx.step.prompt} testId="nova-ratio">
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <tbody>
          {p.rows.map((row, ri) => (
            <tr key={ri}>
              {row.cells.map((c, ci) => (
                <td key={ci} style={{ padding: "var(--space-2)", textAlign: "center", border: "1px solid var(--border-default)" }}>
                  {c == null ? (
                    <LocaleNumberInput
                      register={variant.register}
                      locale={locale}
                      label={t("cellAria", { row: ri + 1, col: ci + 1 })}
                      value={cells[`${ri}:${ci}`] ?? ""}
                      onChange={(value) => setCells((s) => ({ ...s, [`${ri}:${ci}`]: value }))}
                    />
                  ) : (
                    c
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <button
        type="button"
        data-register-target={variant.register}
        style={{ ...targetStyle(variant.register), ...controlStyle }}
        onClick={() => ctx.onRespond({ cells })}
      >
        {t("check")}
      </button>
    </DomainFrame>
  );
}

function LearnerSpatialFallbackSurface(ctx: DomainTaskCtx) {
  const t = useTranslations("domain");
  const tCanvas = useTranslations("learnerStageCanvas");
  const contextVariant = useDomainVariant(ctx);
  const variant = ctx.variant ?? contextVariant;
  const payload = ctx.step.domainTask?.payload as { scene?: SpatialScene; prompt?: string } | undefined;
  const scene = payload?.scene;
  const surfaceId = `${ctx.step.id}:spatial`;
  const initialSpatialDraft =
    ctx.preservedStageDraft?.kind === "spatial" && ctx.preservedStageDraft.surfaceId === surfaceId
      ? ctx.preservedStageDraft
      : null;
  const [operations, setOperations] = React.useState(() =>
    initialSpatialDraft ? [...initialSpatialDraft.operations] : [],
  );
  const [answerText, setAnswerText] = React.useState(() => initialSpatialDraft?.answerText ?? "");

  React.useEffect(() => {
    if (!initialSpatialDraft) return;
    setOperations((prev) => (prev.length > 0 ? prev : [...initialSpatialDraft.operations]));
    if (initialSpatialDraft.answerText) {
      setAnswerText((prev) => prev || initialSpatialDraft.answerText || "");
    }
  }, [initialSpatialDraft]);

  const objectLabels = new Map<string, string>((scene?.objects ?? []).map((obj) => [obj.id, obj.label]));
  const targetLabels = new Map<string, string>((scene?.targets ?? []).map((tgt) => [tgt.id, tgt.label]));

  return (
    <DomainFrame
      variant={variant}
      title={scene?.name ?? payload?.prompt ?? ctx.step.prompt ?? t("genericFallback")}
      prompt={scene?.description ?? payload?.prompt ?? ctx.step.prompt}
      testId="learner-spatial-fallback"
    >
      {operations.some((op) => op.kind === "place") ? (
        <ul data-testid="spatial-fallback-placements" style={{ listStyle: "none", padding: 0, margin: "0 0 var(--space-2) 0" }}>
          {operations.map((op, index) =>
            op.kind === "place" ? (
              <li key={op.operationId ?? `${op.objectId}-${op.targetId}-${index}`}>
                {tCanvas("placed", {
                  object: objectLabels.get(op.objectId) ?? op.objectId,
                  target: targetLabels.get(op.targetId) ?? op.targetId,
                })}
              </li>
            ) : null,
          )}
        </ul>
      ) : null}
      <DomainTextField
        register={variant.register}
        label={tCanvas("answer")}
        type="text"
        testId="spatial-fallback-answer"
        value={answerText}
        onChange={setAnswerText}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
        {operations.length > 0 ? (
          <button
            type="button"
            style={{ ...targetStyle(variant.register), ...controlStyle }}
            onClick={() => setOperations((prev) => prev.slice(0, -1))}
          >
            {tCanvas("undo")}
          </button>
        ) : null}
        <button
          type="button"
          data-register-target={variant.register}
          style={{ ...targetStyle(variant.register), ...controlStyle }}
          disabled={operations.length === 0 && !answerText.trim()}
          onClick={() =>
            ctx.onRespond({
              version: 1,
              surfaceId,
              operations,
              ...(answerText.trim() ? { answerText: answerText.trim() } : {}),
            })
          }
        >
          {t("check")}
        </button>
      </div>
    </DomainFrame>
  );
}

import {
  SageSurface, EchoCommSurface, PixelCodeSurface, MuseProcessSurface,
  SparkPoeSurface, ChronoSequenceSurface, ChronoSourceSurface, AtlasMapSurface,
  CadenceBeatSurface, CadenceNoteSurface, VigorHealthSurface, ForgeSurface,
  CompassSeqSurface, HarmonyFeelingsSurface,
} from "./surfaces";

export const DOMAIN_SURFACE_REGISTRY: Partial<Record<string, React.ComponentType<DomainTaskCtx>>> = {
  "learner-spatial@v1": LearnerSpatialFallbackSurface,
  "LING-L@v1": LinguaSurface,
  "LING-R@v1": LinguaSurface,
  "LING-S@v1": LinguaSurface,
  "LING-W@v1": LinguaSurface,
  "NOVA-RATIO@v1": RatioTableSurface,
  "SAGE-DEC@v1": SageSurface,
  "SAGE-FLU@v1": SageSurface,
  "SAGE-COMP@v1": SageSurface,
  "SAGE-WRI@v1": SageSurface,
  "ECHO-COMM@v1": EchoCommSurface,
  "PIXEL-CODE@v1": PixelCodeSurface,
  "MUSE-PROC@v1": MuseProcessSurface,
  "SPARK-POE@v1": SparkPoeSurface,
  "CHR-SEQ@v1": ChronoSequenceSurface,
  "CHR-SRC@v1": ChronoSourceSurface,
  "ATL-MAP@v1": AtlasMapSurface,
  "CAD-BEAT@v1": CadenceBeatSurface,
  "CAD-NOTE@v1": CadenceNoteSurface,
  "VIG-HLTH@v1": VigorHealthSurface,
  "FRG-OUT@v1": ForgeSurface,
  "FRG-PROC@v1": ForgeSurface,
  "COMP-SEQ@v1": CompassSeqSurface,
  "HAR-ID@v1": HarmonyFeelingsSurface,
  [TS_SCHEMAS.wordProblem]: WordProblemSurface,
  [TS_SCHEMAS.sentence]: SentenceBuilderSurface,
  [TS_SCHEMAS.tense]: TenseTimeSurface,
};

export function DomainTaskPanel(props: DomainTaskCtx) {
  if (!props.step.domainTask) return null;
  // A served pin stays unused here until canonical receipt→learning apply
  // (P8b) exists: the canonical lesson answer is the only authoritative write.
  return <CanonicalDomainTask {...props} />;
}

function CanonicalDomainTask(props: DomainTaskCtx) {
  const variant = useDomainVariant(props);
  const variantProps = { ...props, variant };
  const WholeLearner = WHOLE_LEARNER_SURFACES[
    props.step.domainTask!.schema as keyof typeof WHOLE_LEARNER_SURFACES
  ];
  const Surface = WholeLearner ?? DOMAIN_SURFACE_REGISTRY[props.step.domainTask!.schema];
  const Renderer = Surface ?? GenericDomainTask;
  const taskIdentity = JSON.stringify([
    props.step.id,
    props.step.domainTask!.schema,
    props.step.domainTask!.itemRef ?? null,
    props.task?.planVersion ?? null,
  ]);
  if (
    props.step.domainTask!.schema === TS_SCHEMAS.wordProblem ||
    props.step.domainTask!.schema === TS_SCHEMAS.sentence ||
    props.step.domainTask!.schema === TS_SCHEMAS.tense
  ) {
    return (
      <DomainVariantFrame variant={variant} step={props.step} readAloud={props.readAloud}>
        <Renderer {...variantProps} />
      </DomainVariantFrame>
    );
  }
  return <DomainSubmitPanel key={taskIdentity} {...variantProps} Renderer={Renderer} omitVariantFrame={Boolean(WholeLearner)} />;
}

function DomainSubmitPanel({
  Renderer,
  omitVariantFrame = false,
  ...props
}: DomainTaskCtx & { Renderer: React.ComponentType<DomainTaskCtx>; omitVariantFrame?: boolean }) {
  const contextVariant = useDomainVariant(props);
  const variant = props.variant ?? contextVariant;
  const t = useTranslations("redteamD02");
  const identity = JSON.stringify([
    props.step.id,
    props.step.domainTask!.schema,
    props.step.domainTask!.itemRef ?? null,
    props.task?.planVersion ?? null,
  ]);
  const submission = useDomainSubmit(props.onRespond, identity);
  const schema = props.step.domainTask!.schema;
  const surface = (
    <div data-testid="domain-submit-surface">
      <fieldset disabled={submission.pending && !omitVariantFrame} className="m-0 min-w-0 border-0 p-0">
        <Renderer {...props} onRespond={submission.submit} />
      </fieldset>
      <DomainCapabilityNote schema={schema} register={variant.register} />
      {submission.pending ? (
        <p role="status" aria-live="polite" data-testid="d02-submit-pending" style={{ marginTop: "var(--space-2)", color: "var(--ink)", fontSize: `var(--register-${variant.register}-type-body)`, fontWeight: 700 }}>
          {t("sending")}
        </p>
      ) : null}
      {submission.unconfirmed ? (
        <p role="status" data-testid="d02-submit-unconfirmed" style={{ marginTop: "var(--space-2)", border: "1px solid var(--border-default)", borderRadius: "var(--radius-row)", padding: "var(--space-2) var(--space-3)", background: "var(--brand-wash)", color: "var(--ink)", fontSize: `var(--register-${variant.register}-type-body)`, fontWeight: 600 }}>
          {t("unconfirmed")}
        </p>
      ) : null}
      <DomainEvidenceLine response={submission.response} register={variant.register} />
    </div>
  );
  return omitVariantFrame
    ? surface
    : <DomainVariantFrame variant={variant} step={props.step} readAloud={props.readAloud}>{surface}</DomainVariantFrame>;
}
