/**
 * D02/D03 mobile domain surfaces — parity with web components/learner/
 * lesson-shell/domain/index.tsx. Registry keyed by step.domainTask.schema;
 * unknown schema → honest "general practice" note (domain.genericFallback).
 */
import * as React from "react";
import { View, Text, Pressable, TextInput, StyleSheet } from "react-native";
import type { ClientStep as Step } from "@aivo/lesson-shell";
import {
  SageSurface, EchoCommSurface, PixelCodeSurface, MuseProcessSurface,
  SparkPoeSurface, ChronoSequenceSurface, ChronoSourceSurface, AtlasMapSurface,
  CadenceBeatSurface, CadenceNoteSurface, VigorHealthSurface, ForgeSurface,
  CompassSeqSurface, HarmonyFeelingsSurface, RatioTableSurface,
} from "./lessonShellDomainSurfaces";
import { C as TC } from "@mobile/theme";
import { CL_SCHEMAS, parseTaskSupport, type SupportKind } from "@/lib/comprehension-language/contract";
import { SentenceBuilderSurface, TaskSupportBar, TenseTimeSurface, WordProblemSurface } from "./lessonShellComprehension";

export interface DomainTaskCtx {
  step: Step;
  /** Resolves with the shared hook's outcome for receipt-rendering surfaces. */
  onRespond: (value: unknown) => void | Promise<unknown>;
  /** Access support: the lesson's TTS (never lowers independence). */
  readAloud?: (text: string, opts?: { lang?: string }) => void;
  /** Server-recorded content support; absent = not offered. */
  requestSupport?: (kind: SupportKind) => Promise<{ text: string } | null>;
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

export function GenericDomainTask({ onRespond, t }: DomainTaskCtx & { t: (k: string) => string }) {
  return (
    <View testID="domain-generic" style={s.generic}>
      <Text style={s.genericTxt}>{t("domain.genericFallback")}</Text>
      <Pressable accessibilityRole="button" onPress={() => onRespond({ acknowledged: true })} style={s.btn}>
        <Text style={s.btnTxt}>{t("domain.continue")}</Text>
      </Pressable>
    </View>
  );
}

function LinguaSurface({ step, onRespond, t }: DomainTaskCtx & { t: (k: string) => string }) {
  const p = step.domainTask!.payload as { prompt?: string; rubricNote?: string };
  const track =
    step.domainTask!.schema === "LING-L@v1" ? "listen" : step.domainTask!.schema === "LING-R@v1" ? "read"
    : step.domainTask!.schema === "LING-S@v1" ? "speak" : "write";
  const [text, setText] = React.useState("");
  return (
    <View testID="lingua-surface" style={[s.generic, { borderColor: TC.successAccentMint, backgroundColor: C.emeraldBg }]}>
      <Text style={s.prompt}>{p.prompt ?? t(`lingua.prompt.${track}`)}</Text>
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
        disabled={!text.trim()}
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
  "CAD-BEAT@v1": CadenceBeatSurface,
  "CAD-NOTE@v1": CadenceNoteSurface,
  "VIG-HLTH@v1": VigorHealthSurface,
  "FRG-OUT@v1": ForgeSurface,
  "FRG-PROC@v1": ForgeSurface,
  "COMP-SEQ@v1": CompassSeqSurface,
  "HAR-ID@v1": HarmonyFeelingsSurface,
  [CL_SCHEMAS.wordProblem]: WordProblemSurface,
  [CL_SCHEMAS.sentence]: SentenceBuilderSurface,
  [CL_SCHEMAS.tense]: TenseTimeSurface,
};

function supportReadText(step: Step): string {
  const p = (step.domainTask?.payload ?? {}) as { problem?: { text?: unknown }; scenario?: unknown; prompt?: unknown };
  const fromPayload = [p.problem?.text, p.scenario, p.prompt].find((x): x is string => typeof x === "string" && x.length > 0);
  return fromPayload ?? step.prompt ?? "";
}

export function DomainTaskPanel(props: DomainTaskCtx & { t: (k: string) => string }) {
  const Surface = props.step.domainTask ? DOMAIN_SURFACE_REGISTRY[props.step.domainTask.schema] : undefined;
  if (!props.step.domainTask) return null;
  const payload = props.step.domainTask.payload as { taskSupport?: unknown; problem?: { language?: { targetLanguage?: unknown } } };
  const support = parseTaskSupport(payload.taskSupport);
  const lang = payload.problem?.language?.targetLanguage;
  return (
    <>
      {support ? (
        <TaskSupportBar support={support} readText={supportReadText(props.step)} lang={typeof lang === "string" ? lang : null} readAloud={props.readAloud} requestSupport={props.requestSupport} t={props.t} />
      ) : null}
      {Surface ? <Surface {...props} /> : <GenericDomainTask {...props} />}
    </>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  chipTxt: { fontSize: 12, fontWeight: "800", color: TC.infoInkSky },
  trackRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  trackTxt: { fontSize: 13, fontWeight: "700", color: C.slate },
  swap: { borderRadius: 12, backgroundColor: TC.warnWashAmber, paddingHorizontal: 12, paddingVertical: 8 },
  swapTxt: { fontSize: 12.5, fontWeight: "700", color: TC.warnInk },
  generic: { borderRadius: 12, borderWidth: 1, borderColor: TC.slateBorder, backgroundColor: TC.slateSurface, padding: 14 },
  genericTxt: { fontSize: 13, fontWeight: "700", color: C.slate },
  prompt: { fontSize: 14, fontWeight: "800", color: C.ink },
  note: { fontSize: 12, fontWeight: "700", color: C.soft, marginTop: 4 },
  input: { marginTop: 8, borderWidth: 1, borderColor: TC.successAccentMint, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, backgroundColor: "#fff" },
  btn: { marginTop: 10, alignSelf: "flex-start", borderRadius: 999, backgroundColor: C.slate, paddingHorizontal: 16, paddingVertical: 9 },
  btnTxt: { color: "#fff", fontWeight: "800", fontSize: 13 },
});
