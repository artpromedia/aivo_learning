/**
 * D02/D03 mobile domain surfaces — parity with web components/learner/
 * lesson-shell/domain/index.tsx. Registry keyed by step.domainTask.schema;
 * unknown schema → honest "general practice" note (domain.genericFallback).
 */
import * as React from "react";
import { View, StyleSheet } from "react-native";
import type { AnswerResponse, ClientStep as Step, TaskBinding, TaskSupportResumeState } from "@aivo/lesson-shell/client";
import type { LessonSessionActions } from "@/lib/lesson-shell/useLessonSession";
import type { ReadAloudOptions } from "@/lib/lesson-shell/read-aloud";
import { isAnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import {
  SageSurface, EchoCommSurface, PixelCodeSurface, MuseProcessSurface,
  SparkPoeSurface, ChronoSequenceSurface, ChronoSourceSurface, AtlasMapSurface,
  CadenceNoteSurface, VigorHealthSurface, ForgeSurface,
  CompassSeqSurface, HarmonyFeelingsSurface, RatioTableSurface,
} from "./lessonShellDomainSurfaces";
import { wholeLearnerSurfaceFor } from "./lessonShellWholeLearner";
import { WholeLearnerBeatSurface } from "./lessonShellWholeLearnerCadence";
import { C as TC } from "@mobile/theme";
import { TS_SCHEMAS } from "@/lib/comprehension-language/contract";
import { SentenceBuilderSurface, TenseTimeSurface, WordProblemSurface } from "./lessonShellComprehension";
import { type SurfaceScope } from "@/lib/tutor-stage/surfaceScoring";
import type { DomainSurfaceVariant } from "@aivo/lesson-shell/client";
import {
  type AgeBand,
  type LearnerPresentationMode,
} from "@aivo/learner-ui/presentation";
import { DomainFrame, DomainPressable as Pressable, DomainText as Text, DomainTextInput as TextInput, HearButton, useDomainVariant } from "./lessonShellDomainKit";

export { useDomainVariant } from "./lessonShellDomainKit";

/** task-support@v1 wiring from the session (absent → supports/drafts not offered, answers unbound). */
export interface TaskSupportCtx {
  planVersion: number | null;
  resume: TaskSupportResumeState | null;
  requestSupport: LessonSessionActions["requestTaskSupport"];
  saveDraft: LessonSessionActions["saveTaskDraft"];
}

export interface DomainTaskCtx {
  step: Step;
  register?: AgeBand;
  presentationMode?: LearnerPresentationMode;
  variant?: DomainSurfaceVariant;
  surfaceScope?: SurfaceScope;
  /** Resolves with the shared hook's outcome for receipt-rendering surfaces. */
  onRespond: (value: unknown, opts?: { taskBinding?: TaskBinding }) => void | Promise<unknown>;
  /** Access support: the lesson's TTS (never lowers independence). */
  readAloud?: (text: string, opts?: ReadAloudOptions) => void;
  task?: TaskSupportCtx;
  submissionPending?: boolean;
  reducedMotion?: boolean;
  lowStimulation?: boolean;
  hapticsEnabled?: boolean;
}

export type DomainPresentation = Pick<DomainTaskCtx, "register" | "presentationMode" | "reducedMotion" | "lowStimulation" | "hapticsEnabled">;

export const DomainPresentationContext = React.createContext<DomainPresentation>({
  presentationMode: "safe_unknown",
});

function DomainVariantFrame({
  ...props
}: DomainTaskCtx & { t: (key: string) => string; children: React.ReactNode }) {
  const computedVariant = useDomainVariant(props);
  const variant = props.variant ?? computedVariant;
  const schema = props.step.domainTask?.schema;
  const surfaceHasAudioControl = ["SAGE-DEC@v1", "ECHO-COMM@v1", "LING-L@v1"].includes(schema ?? "");
  const payload = props.step.domainTask?.payload as Record<string, unknown> | undefined;
  const sensitiveBlocked = schema === "VIG-LIT@v1" && payload?.sensitivity === "sensitive" && payload.districtApproved !== true;
  const problem = payload?.problem as { text?: unknown } | undefined;
  const listedTarget =
    props.step.domainTask?.schema === "SAGE-DEC@v1" &&
    variant.audioFirst &&
    typeof payload?.target === "string" &&
    Array.isArray(payload.words) &&
    (payload.words as unknown[]).includes(payload.target);
  const prompt = listedTarget
    ? props.t("learningPatterns.domain.listenThenTapWord")
    : props.step.prompt ??
      (typeof payload?.prompt === "string" ? payload.prompt : undefined) ??
      (typeof payload?.audioScript === "string" ? payload.audioScript : undefined) ??
      (typeof payload?.passage === "string" ? payload.passage : undefined) ??
      (typeof problem?.text === "string" ? problem.text : "");
  const shortPrompt = listedTarget
    ? prompt
    : typeof payload?.shortPrompt === "string"
      ? payload.shortPrompt
      : undefined;
  return (
    <DomainFrame
      variant={variant}
      title={props.t("learningPatterns.domain.group")}
      prompt={sensitiveBlocked ? undefined : prompt}
      shortPrompt={sensitiveBlocked ? undefined : shortPrompt}
      testID="domain-variant-frame"
    >
      {variant.audioFirst && !surfaceHasAudioControl && props.readAloud && prompt ? (
        <HearButton
          readAloud={props.readAloud}
          text={prompt}
          label={props.t("learningPatterns.domain.listen")}
          testID="domain-audio-first"
        />
      ) : null}
      {props.children}
    </DomainFrame>
  );
}

const C = { ink: TC.warmInk, soft: TC.warmInkSoft, emerald: TC.successInk, emeraldBg: TC.successWash, indigo: TC.indigoMid, slate: TC.slateInkMid };

export function LanguagePairChips({ instruction, target, t }: { instruction: string; target: string | null; t: (k: string, v?: Record<string, string>) => string }) {
  return (
    <View style={s.chips} accessibilityRole="none" testID="lingua-pair-chips">
      <View style={[s.chip, { backgroundColor: TC.infoWashSky }]}>
        <Text style={s.chipTxt}>{t("lingua.instructionsIn", { lang: instruction })}</Text>
      </View>
      {target ? (
        <View style={[s.chip, { backgroundColor: C.emeraldBg }]}>
          <Text style={s.chipTxt}>{t("lingua.practisingIn", { lang: target })}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function FourTrackProgress({ tracks, t }: { tracks: Record<"listen" | "read" | "speak" | "write", number | null>; t: (k: string) => string }) {
  return (
    <View testID="lingua-four-track" accessibilityLabel={t("lingua.tracksAria")}>
      {(["listen", "read", "speak", "write"] as const).map((k) => (
        <View key={k} style={s.trackRow} testID={`track-${k}`}>
          <Text style={s.trackTxt}>{t(`lingua.track.${k}`)}</Text>
          <Text style={s.trackTxt}>{tracks[k] == null ? t("lingua.trackNone") : `${tracks[k]}%`}</Text>
        </View>
      ))}
    </View>
  );
}

export function ConstructSwapBanner({ from, to, t }: { from: string; to: string; t: (k: string, v?: Record<string, string>) => string }) {
  return (
    <View accessibilityRole="alert" testID="lingua-construct-swap" style={s.swap}>
      <Text style={s.swapTxt}>{t("lingua.constructSwap", { from, to })}</Text>
    </View>
  );
}

export function GenericDomainTask({ onRespond, submissionPending, t }: DomainTaskCtx & { t: (k: string) => string }) {
  return (
    <View testID="domain-generic" style={s.generic}>
      <Text style={s.genericTxt}>{t("domain.genericFallback")}</Text>
      <Pressable accessibilityRole="button" disabled={submissionPending} onPress={() => onRespond({ acknowledged: true })} style={s.btn}>
        <Text style={s.btnTxt}>{t("domain.continue")}</Text>
      </Pressable>
    </View>
  );
}

function LinguaSurface(ctx: DomainTaskCtx & { t: (k: string) => string }) {
  const { step, onRespond, submissionPending, t } = ctx;
  const p = step.domainTask!.payload as { prompt?: string; rubricNote?: string };
  const track =
    step.domainTask!.schema === "LING-L@v1" ? "listen" : step.domainTask!.schema === "LING-R@v1" ? "read"
    : step.domainTask!.schema === "LING-S@v1" ? "speak" : "write";
  const [text, setText] = React.useState("");
  return (
    <View testID="lingua-surface" style={[s.generic, { borderColor: TC.successAccentMint, backgroundColor: C.emeraldBg }]}>
      <Text style={s.prompt}>{p.prompt ?? t(`lingua.prompt.${track}`)}</Text>
      {track === "listen" ? (
        <HearButton
          readAloud={ctx.readAloud}
          text={(p as { targetUtterance?: string }).targetUtterance ?? p.prompt ?? ""}
          label={t("learningPatterns.domain.hearWord")}
          testID="lingua-hear"
        />
      ) : null}
      {track === "read" ? <Text style={s.note}>{t("lingua.readNoAloud")}</Text> : null}
      {track === "speak" ? <Text style={s.note}>{p.rubricNote ?? t("lingua.speakRubric")}</Text> : null}
      <TextInput
        value={text}
        onChangeText={setText}
        testID="lingua-answer"
        accessibilityLabel={t(`lingua.answerAria.${track}`)}
        style={s.input}
      />
      <Pressable
        accessibilityRole="button"
        disabled={!text.trim() || Boolean(submissionPending)}
        onPress={() => onRespond({ text })}
        style={[s.btn, { backgroundColor: C.emerald }, !text.trim() && { opacity: 0.5 }]}
      >
        <Text style={s.btnTxt}>{t("lingua.check")}</Text>
      </Pressable>
    </View>
  );
}

export const DOMAIN_SURFACE_REGISTRY: Partial<Record<string, React.ComponentType<DomainTaskCtx & { t: (k: string) => string }>>> = {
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
  "CAD-BEAT@v1": WholeLearnerBeatSurface,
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

export function DomainTaskPanel(props: DomainTaskCtx & { t: (k: string) => string }) {
  const presentation = React.useContext(DomainPresentationContext);
  const effectiveProps: DomainTaskCtx & { t: (k: string) => string } = {
    ...props,
    register: props.register ?? presentation.register,
    reducedMotion: props.reducedMotion ?? presentation.reducedMotion,
    lowStimulation: props.lowStimulation ?? presentation.lowStimulation,
    hapticsEnabled: props.hapticsEnabled ?? presentation.hapticsEnabled,
    presentationMode:
      props.presentationMode ?? presentation.presentationMode ?? "safe_unknown",
  };
  const variant = useDomainVariant(effectiveProps);
  if (!effectiveProps.step.domainTask) return null;
  // Served pin unused until P8b canonical apply: canonical answer is the only write.
  return <CanonicalDomainTask {...effectiveProps} variant={variant} />;
}

function CanonicalDomainTask(props: DomainTaskCtx & { t: (k: string) => string }) {
  const Surface = DOMAIN_SURFACE_REGISTRY[props.step.domainTask!.schema] ?? wholeLearnerSurfaceFor(props.step.domainTask!.schema);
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
    const Renderer = Surface ?? GenericDomainTask;
    return (
      <DomainVariantFrame {...props}>
        <Renderer {...props} />
      </DomainVariantFrame>
    );
  }
  return (
    <DomainSubmitPanel key={taskIdentity} Renderer={Surface ?? GenericDomainTask} {...props} />
  );
}

type MobileEvidenceTier =
  | "participation"
  | "insufficient_evidence"
  | "access_barrier"
  | "supported"
  | "independent"
  | "practice";

function evidenceTierForAnswer(response: AnswerResponse): MobileEvidenceTier | null {
  if (response.validity === "unscored" || response.result === "recorded" || response.result === "accepted") {
    return "participation";
  }
  if (response.validity === "inconclusive") return "insufficient_evidence";
  if (response.validity === "access_barrier") return "access_barrier";
  if (response.result !== "correct") return null;
  if (response.independence === "guided" || response.independence === "supported") return "supported";
  if (response.independence === "independent" && response.countsTowardMastery === true) return "independent";
  if (response.countsTowardMastery === false) return "practice";
  return null;
}

const CAPABILITIES: Record<string, string> = {
  "CAD-BEAT@v1": "cadenceTapTiming",
  "CAD-NOTE@v1": "cadenceNoteNames",
  "MUSE-PROC@v1": "museTypedOnly",
  "VIG-HLTH@v1": "vigorProposed",
  "FRG-OUT@v1": "forgeReported",
  "FRG-PROC@v1": "forgeReported",
  "SPARK-POE@v1": "sparkObsInference",
};

function DomainSubmitPanel({
  Renderer,
  ...props
}: DomainTaskCtx & { t: (k: string) => string } & {
  Renderer: React.ComponentType<DomainTaskCtx & { t: (k: string) => string }>;
}) {
  const [outcome, setOutcome] = React.useState<
    { kind: "idle" | "pending" | "unconfirmed" } | { kind: "verdict"; response: AnswerResponse }
  >({ kind: "idle" });
  const inflight = React.useRef(false);
  const attemptGeneration = React.useRef(0);
  const identity = JSON.stringify([
    props.step.id,
    props.step.domainTask!.schema,
    props.step.domainTask!.itemRef ?? null,
    props.task?.planVersion ?? null,
  ]);
  React.useEffect(
    () => () => {
      attemptGeneration.current += 1;
      inflight.current = false;
    },
    [identity],
  );
  const { onRespond } = props;
  const submit = React.useCallback(
    async (value: unknown, opts?: { taskBinding?: TaskBinding }) => {
      if (inflight.current) return;
      inflight.current = true;
      const attempt = ++attemptGeneration.current;
      setOutcome({ kind: "pending" });
      try {
        const response: unknown = opts ? await onRespond(value, opts) : await onRespond(value);
        if (attemptGeneration.current !== attempt) return;
        if (isAnswerNotSent(response)) {
          setOutcome({ kind: "idle" });
        } else if (response === null) {
          setOutcome({ kind: "unconfirmed" });
        } else if (typeof response === "object" && response !== null && "result" in response) {
          setOutcome({ kind: "verdict", response: response as AnswerResponse });
        } else {
          setOutcome({ kind: "unconfirmed" });
        }
      } catch {
        if (attemptGeneration.current !== attempt) return;
        setOutcome({ kind: "unconfirmed" });
      } finally {
        if (attemptGeneration.current === attempt) inflight.current = false;
      }
    },
    [onRespond],
  );
  const schema = props.step.domainTask!.schema;
  const capability = CAPABILITIES[schema];
  const tier = outcome.kind === "verdict" ? evidenceTierForAnswer(outcome.response) : null;
  return (
    <DomainVariantFrame {...props}>
    <View testID="domain-submit-surface">
      <Renderer {...props} onRespond={submit} submissionPending={outcome.kind === "pending"} />
      {capability ? (
        <Text testID="d02-capability-note" accessibilityRole="text" style={s.note}>
          {props.t(`redteamD02.capability.${capability}`)}
        </Text>
      ) : null}
      {outcome.kind === "pending" ? (
        <Text testID="d02-submit-pending" accessibilityRole="text" accessibilityLiveRegion="polite" style={s.note}>
          {props.t("redteamD02.sending")}
        </Text>
      ) : null}
      {outcome.kind === "unconfirmed" ? (
        <Text testID="d02-submit-unconfirmed" accessibilityRole="text" accessibilityLiveRegion="polite" style={s.note}>
          {props.t("redteamD02.unconfirmed")}
        </Text>
      ) : null}
      {tier ? (
        <Text testID="d02-evidence-tier" accessibilityRole="text" accessibilityLiveRegion="polite" style={s.note}>
          {props.t(`redteamD02.evidence.${tier}`)}
        </Text>
      ) : null}
    </View>
    </DomainVariantFrame>
  );
}
const s = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  chipTxt: { fontWeight: "800", color: TC.infoInkSky },
  trackRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  trackTxt: { fontWeight: "700", color: C.slate },
  swap: { borderRadius: 12, backgroundColor: TC.warnWashAmber, paddingHorizontal: 12, paddingVertical: 8 },
  swapTxt: { fontWeight: "700", color: TC.warnInk },
  generic: { borderRadius: 12, borderWidth: 1, borderColor: TC.slateBorder, backgroundColor: TC.slateSurface, padding: 14 },
  genericTxt: { fontWeight: "700", color: C.slate },
  prompt: { fontWeight: "800", color: C.ink },
  note: { fontWeight: "700", color: C.soft, marginTop: 4 },
  input: { marginTop: 8, borderWidth: 1, borderColor: TC.successAccentMint, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: TC.card },
  btn: { marginTop: 10, alignSelf: "flex-start", borderRadius: 999, backgroundColor: C.slate, paddingHorizontal: 16, paddingVertical: 9 },
  btnTxt: { color: TC.white, fontWeight: "800", },
});
