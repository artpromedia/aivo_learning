import * as React from "react";
import { AccessibilityInfo, findNodeHandle, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { stageInputKind, type LearnerStageExtensionSlots } from "@aivo/stage-runtime/learner";
import { useTranslations } from "@mobile/i18n";
import { RADIUS } from "@mobile/theme";
import type { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { LearnerStageFrame } from "./LearnerStageFrame.native";
import { StageAction } from "./StageAction.native";
import { ScaffoldCoach } from "./ScaffoldCoach.native";

const ExtensionSlots = React.createContext<LearnerStageExtensionSlots<React.ReactNode>>({});
const WorkspaceFocus = React.createContext<React.RefObject<View | null> | null>(null);
export function LearnerStageHost({ authority, extensions = {}, ...frame }: React.ComponentProps<typeof LearnerStageFrame> & { authority: ReturnType<typeof useLessonSession>; extensions?: LearnerStageExtensionSlots<React.ReactNode> }) {
  const t = useTranslations("learnerStageRuntime");
  const tf = useTranslations("learnerStage");
  const ts = useTranslations("learnerScaffold");
  const workspace = React.useRef<View>(null);
  const announced = React.useRef(new Set<string>());
  const { width, height, fontScale } = useWindowDimensions();
  const insets = React.useContext(SafeAreaInsetsContext);
  const shortLandscape = width > height && height < T.geometry.tall && fontScale < 2;
  const presentation = authority.stagePresentation;
  if (!presentation?.eligible) return <LearnerStageFrame {...frame} />;
  const { state } = presentation;
  const snapshot = state.snapshot;
  const pending = !!state.pending || !!presentation.returning;
  const next = !!state.outcome?.advance;
  const choice = state.draft?.kind === "selection" ? state.draft.ids[0] : undefined;
  const palette = T.themes[frame.preferences.theme];
  const text = { color: palette.ink, fontFamily: "DMSans_400Regular", fontSize: T.type.body, lineHeight: T.type.bodyLine };
  const context = { state, updateDraft: presentation.updateDraft, submit: presentation.submit, dispatch: presentation.dispatch };
  const coach = extensions.coach?.(context);
  const scaffold = !!state.originalView || state.announcementId?.startsWith("original-view:") || state.walkthrough.length > 0 || state.patches.length > 0 || state.checkingVisible || state.support.status === "unavailable" || state.recheckRequired || (state.recoveryAvailable && state.pending?.command.payload.kind === "request-support");
  const coachPanel = scaffold || (!pending && !state.interactions.length && (frame.slots.coach || coach)) ? <>{scaffold && <ScaffoldCoach presentation={presentation} preferences={frame.preferences} announcedIds={announced.current} onReturnFocus={() => { const node = findNodeHandle(workspace.current); if (node != null) AccessibilityInfo.setAccessibilityFocus(node); }} />}{!pending && !state.interactions.length && <>{frame.slots.coach}{coach}</>}</> : null;
  const sideCoach = shortLandscape && coachPanel != null;
  return <WorkspaceFocus.Provider value={workspace}><ExtensionSlots.Provider value={extensions}><View testID="stage-host-layout" style={{ flex: 1, width: "100%", minWidth: 0, minHeight: 0, flexDirection: sideCoach ? "row" : "column", direction: frame.preferences.dir, backgroundColor: palette.background }}><View testID="stage-host-workspace" style={{ minWidth: 0, minHeight: 0, width: sideCoach ? `${T.geometry.workspacePercent}%` : "100%", flexBasis: sideCoach ? `${T.geometry.workspacePercent}%` : 0, flexGrow: sideCoach ? 0 : 1, flexShrink: 1 }}><LearnerStageFrame {...frame} slots={{ ...frame.slots,
    prompt: snapshot ? <Text style={{ ...text, fontSize: frame.preferences.band === "early" ? T.type.earlyPrompt : T.type.prompt, lineHeight: frame.preferences.band === "early" ? T.type.earlyPromptLine : T.type.promptLine }}>{snapshot.prompt.map((cue) => cue.text).join(" ")}</Text> : frame.slots.prompt,
    coach: sideCoach ? null : coachPanel,
    actions: <>{frame.slots.actions}{snapshot?.allowedActions.includes("help") && <StageAction actionId="stage-help" label={ts("help")} preferences={frame.preferences} minimumTarget={frame.preferences.band === "early" ? 64 : 56} disabled={pending || !authority.online || state.phase === "walkthrough"} onPress={presentation.requestSupport}>{ts("help")}</StageAction>}<StageAction actionId="stage-submit" label={next ? tf("next") : t("submit")} primary preferences={frame.preferences} busy={pending} disabled={state.phase === "walkthrough" || (!next && (!choice || !authority.online))} minimumTarget={frame.preferences.band === "early" ? Math.max(64, frame.minimumTarget ?? 0) : frame.minimumTarget} onPress={next ? presentation.next : presentation.submit}>{next ? tf("next") : t("submit")}</StageAction>{state.recoveryAvailable && state.pending?.command.payload.kind !== "request-support" && <StageAction preferences={frame.preferences} actionId="stage-recover" label={t("recover")} onPress={presentation.recover}>{t("recover")}</StageAction>}</>,
  }} /></View>{sideCoach && <ScrollView testID="stage-host-coach" keyboardShouldPersistTaps="handled" style={{ width: `${T.geometry.coachPercent}%`, flexBasis: `${T.geometry.coachPercent}%`, flexGrow: 0, flexShrink: 0, minWidth: T.geometry.target * 4 }} contentContainerStyle={{ padding: T.geometry.compactInset, paddingTop: Math.max(T.geometry.compactInset, insets?.top ?? 0), paddingBottom: Math.max(T.geometry.compactInset, insets?.bottom ?? 0), paddingRight: Math.max(T.geometry.compactInset, insets?.right ?? 0) }}>{coachPanel}</ScrollView>}</View></ExtensionSlots.Provider></WorkspaceFocus.Provider>;
}

export function LearnerStageWorkspace({ authority, preferences, minimumTarget }: { authority: ReturnType<typeof useLessonSession>; preferences: React.ComponentProps<typeof LearnerStageFrame>["preferences"]; minimumTarget?: number }) {
  const t = useTranslations("learnerStageRuntime");
  const extensions = React.useContext(ExtensionSlots);
  const workspace = React.useContext(WorkspaceFocus);
  const presentation = authority.stagePresentation!;
  const { state } = presentation;
  const snapshot = state.snapshot;
  const pending = !!state.pending;
  const next = !!state.outcome?.advance;
  const choice = state.draft?.kind === "selection" ? state.draft.ids[0] : undefined;
  const context = { state, updateDraft: presentation.updateDraft, submit: presentation.submit, dispatch: presentation.dispatch };
  const inputKind = snapshot ? stageInputKind(snapshot.workspace) : null;
  const palette = T.themes[preferences.theme];
  const text = { color: palette.ink, fontFamily: "DMSans_400Regular", fontSize: T.type.body, lineHeight: T.type.bodyLine };
  const status = !authority.online ? t("offline") : state.recoveryAvailable ? t("recovery") : state.checkingVisible ? t("checking") : state.outcome ? authority.feedback ?? t(state.outcome.verdict) : "";
  return <View testID="learner-stage-runtime" accessibilityState={{ busy: pending }} style={{ gap: T.geometry.gap }}>
    <View ref={workspace} collapsable={false} accessible accessibilityRole="header" accessibilityLabel={t("workspace")} testID="stage-workspace-anchor"><Text style={text}>{t("workspace")}</Text></View>
    {snapshot && extensions.workspaces?.[snapshot.workspace.kind]?.(context) || <View accessibilityLabel={t("workspace")} style={{ gap: T.geometry.gap }}>
      {snapshot?.workspace.kind === "choices" && snapshot.workspace.options.map((option) => <View key={option.id} style={{ padding: 4, borderWidth: 1, borderRadius: RADIUS.lg, borderColor: choice === option.id ? palette.accent : palette.card }}>
        <StageAction actionId={`stage-choice-${option.id}`} label={option.label} selected={choice === option.id} preferences={preferences} minimumTarget={minimumTarget} busy={pending || next || !authority.online} onPress={() => presentation.updateDraft({ kind: "selection", surfaceId: snapshot.workspace.surfaceId, ids: [option.id] })}>{option.label}</StageAction>
      </View>)}
    </View>}
    {inputKind && extensions.inputKinds?.[inputKind]?.(context)}
    {authority.learnerStageCapabilities?.responseModes.map((mode) => <React.Fragment key={mode}>{extensions.responseModes?.[mode]?.(context)}</React.Fragment>)}
    {extensions.audio?.(context)}
    <Text style={text} accessibilityLiveRegion="polite" testID="stage-status">{status}</Text>
    {!!state.parkedDrafts.length && <Text style={text}>{t("parked")}</Text>}
    {state.patches.length > 0 && !pending && <StageAction preferences={preferences} actionId="stage-accept-patch" label={t("park")} onPress={() => presentation.dispatch({ type: "PATCH_ACCEPTED", patchId: state.patches[0].patchId })}>{t("park")}</StageAction>}
  </View>;
}
