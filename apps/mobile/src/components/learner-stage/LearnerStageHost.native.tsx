import * as React from "react";
import { Text, View } from "react-native";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { stageInputKind, stageDraftEvidence, type LearnerStageExtensionSlots } from "@aivo/stage-runtime/learner";
import { useTranslations } from "@mobile/i18n";
import { RADIUS } from "@mobile/theme";
import type { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { LearnerStageFrame } from "./LearnerStageFrame.native";
import { StageAction } from "./StageAction.native";
import { SpatialWorkspaceNative } from "./SpatialWorkspaceNative";

const ExtensionSlots = React.createContext<LearnerStageExtensionSlots<React.ReactNode>>({});
export function LearnerStageHost({ authority, extensions = {}, ...frame }: React.ComponentProps<typeof LearnerStageFrame> & { authority: ReturnType<typeof useLessonSession>; extensions?: LearnerStageExtensionSlots<React.ReactNode> }) {
  const t = useTranslations("learnerStageRuntime");
  const tf = useTranslations("learnerStage");
  const presentation = authority.stagePresentation;
  if (!presentation?.eligible) return <LearnerStageFrame {...frame} />;
  const { state } = presentation;
  const snapshot = state.snapshot;
  const pending = !!state.pending;
  const next = !!state.outcome?.advance;
  const ready = snapshot ? !!stageDraftEvidence(snapshot.workspace, state.draft) && !state.interactions.length : false;
  const palette = T.themes[frame.preferences.theme];
  const text = { color: palette.ink, fontFamily: "DMSans_400Regular", fontSize: T.type.body, lineHeight: T.type.bodyLine };
  const context = { state, updateDraft: presentation.updateDraft, submit: presentation.submit, dispatch: presentation.dispatch };
  const coach = extensions.coach?.(context);
  return <ExtensionSlots.Provider value={extensions}><LearnerStageFrame {...frame} slots={{ ...frame.slots,
    prompt: snapshot ? <Text style={{ ...text, fontSize: frame.preferences.band === "early" ? T.type.earlyPrompt : T.type.prompt, lineHeight: frame.preferences.band === "early" ? T.type.earlyPromptLine : T.type.promptLine }}>{snapshot.prompt.map((cue) => cue.text).join(" ")}</Text> : frame.slots.prompt,
    coach: pending || state.interactions.length || !(frame.slots.coach || coach) ? null : <>{frame.slots.coach}{coach}</>,
    actions: <>{frame.slots.actions}<StageAction actionId="stage-submit" label={next ? tf("next") : t("submit")} primary preferences={frame.preferences} busy={pending} disabled={!next && (!ready || !authority.online)} minimumTarget={frame.preferences.band === "early" ? Math.max(64, frame.minimumTarget ?? 0) : frame.minimumTarget} onPress={next ? presentation.next : presentation.submit}>{next ? tf("next") : t("submit")}</StageAction>{state.recoveryAvailable && <StageAction preferences={frame.preferences} actionId="stage-recover" label={t("recover")} onPress={presentation.recover}>{t("recover")}</StageAction>}</>,
  }} /></ExtensionSlots.Provider>;
}

export function LearnerStageWorkspace({ authority, preferences, minimumTarget }: { authority: ReturnType<typeof useLessonSession>; preferences: React.ComponentProps<typeof LearnerStageFrame>["preferences"]; minimumTarget?: number }) {
  const t = useTranslations("learnerStageRuntime");
  const extensions = React.useContext(ExtensionSlots);
  const presentation = authority.stagePresentation!;
  const { state } = presentation;
  const snapshot = state.snapshot;
  const pending = !!state.pending;
  const next = !!state.outcome?.advance;
  const ready = snapshot ? !!stageDraftEvidence(snapshot.workspace, state.draft) && !state.interactions.length : false;
  const context = { state, updateDraft: presentation.updateDraft, submit: presentation.submit, dispatch: presentation.dispatch };
  const inputKind = snapshot ? stageInputKind(snapshot.workspace) : null;
  const choice = state.draft?.kind === "selection" ? state.draft.ids[0] : null;
  const palette = T.themes[preferences.theme];
  const text = { color: palette.ink, fontFamily: "DMSans_400Regular", fontSize: T.type.body, lineHeight: T.type.bodyLine };
  const status = !authority.online ? t("offline") : state.recoveryAvailable ? t("recovery") : state.checkingVisible ? t("checking") : state.outcome ? authority.feedback ?? t(state.outcome.verdict) : "";
  return <View testID="learner-stage-runtime" accessibilityState={{ busy: pending }} style={{ gap: T.geometry.gap }}>
    {snapshot && extensions.workspaces?.[snapshot.workspace.kind]?.(context) || (snapshot && (snapshot.workspace.kind === "spatial" || snapshot.workspace.kind === "fraction-bar") && snapshot.workspace.scene ? <SpatialWorkspaceNative key={`${snapshot.ref.sessionId}:${snapshot.ref.problemId}`} context={context} scene={snapshot.workspace.scene} preferences={preferences} /> : <View accessibilityLabel={t("workspace")} style={{ gap: T.geometry.gap }}>
      {snapshot?.workspace.kind === "choices" && snapshot.workspace.options.map((option) => <View key={option.id} style={{ padding: 4, borderWidth: 1, borderRadius: RADIUS.lg, borderColor: choice === option.id ? palette.accent : palette.card }}>
        <StageAction actionId={`stage-choice-${option.id}`} label={option.label} selected={choice === option.id} preferences={preferences} minimumTarget={minimumTarget} busy={pending || next || !authority.online} onPress={() => presentation.updateDraft({ kind: "selection", surfaceId: snapshot.workspace.surfaceId, ids: [option.id] })}>{option.label}</StageAction>
      </View>)}
    </View>)}
    {inputKind && extensions.inputKinds?.[inputKind]?.(context)}
    {authority.learnerStageCapabilities?.responseModes.map((mode) => <React.Fragment key={mode}>{extensions.responseModes?.[mode]?.(context)}</React.Fragment>)}
    {extensions.audio?.(context)}
    <Text style={text} accessibilityLiveRegion="polite" testID="stage-status">{status}</Text>
    {!!state.parkedDrafts.length && <Text style={text}>{t("parked")}</Text>}
    {state.patches.length > 0 && !pending && <StageAction preferences={preferences} actionId="stage-accept-patch" label={t("park")} onPress={() => presentation.dispatch({ type: "PATCH_ACCEPTED", patchId: state.patches[0].patchId })}>{t("park")}</StageAction>}
  </View>;
}
