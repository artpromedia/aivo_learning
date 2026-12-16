import * as React from "react";
import { AccessibilityInfo, findNodeHandle, ScrollView, View, useWindowDimensions } from "react-native";
import { Text } from "../ApprovedType";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { stageWorkspaceRegistered, stageInputKind, stageDraftEvidence, type LearnerStageExtensionSlots } from "@aivo/stage-runtime/learner";
import { useTranslations } from "@mobile/i18n";
import { RADIUS } from "@mobile/theme";
import type { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { LearnerStageFrame } from "./LearnerStageFrame.native";
import { StageAction } from "./StageAction.native";
import { resolveCapturePolicy, stageAudioGuidance } from "@aivo/stage-runtime/learner";
import { readAloudPermitted } from "@/lib/comprehension-language/contract";
import { stageReadAloudScope } from "@/lib/lesson-shell/read-aloud";
import { getStageSpeechCapabilities, type StageSpeechCapabilities } from "@/lib/api/stage-speech";
import { StageAudioButtonNative, StageAudioStatusNative, StageCaptionNative, StageSpeechCaptureNative, useNativeStageMedia } from "./StageAudioControlsNative";
import { CompanionGuidanceNative } from "./CompanionGuidanceNative";
import { bindStageSpeechRoutes } from "./nativeMediaPort";
import { ScaffoldCoach } from "./ScaffoldCoach.native";
import { StageSpeechAlternativesNative } from "./StageSpeechAlternativesNative";

function SpatialWorkspaceNative(props: React.ComponentProps<typeof import("./SpatialWorkspaceNative").SpatialWorkspaceNative>) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { SpatialWorkspaceNative: Workspace } = require("./SpatialWorkspaceNative") as typeof import("./SpatialWorkspaceNative");
  return <Workspace {...props} />;
}

const ExtensionSlots = React.createContext<LearnerStageExtensionSlots<React.ReactNode>>({});
const WorkspaceFocus = React.createContext<React.RefObject<View | null> | null>(null);
export function LearnerStageHost({ authority, extensions = {}, captureConsented = false, helpFocusRef, ...frame }: React.ComponentProps<typeof LearnerStageFrame> & { authority: ReturnType<typeof useLessonSession>; extensions?: LearnerStageExtensionSlots<React.ReactNode>; captureConsented?: boolean; helpFocusRef?: React.RefObject<View | null> }) {
  const t = useTranslations("learnerStageRuntime");
  const tf = useTranslations("learnerStage");
  const ta = useTranslations("stageAudio");
  const media = useNativeStageMedia();
  const ts = useTranslations("learnerScaffold");
  const workspace = React.useRef<View>(null);
  const announced = React.useRef(new Set<string>());
  const { width, height, fontScale } = useWindowDimensions();
  const insets = React.useContext(SafeAreaInsetsContext);
  const shortLandscape = width > height && height < T.geometry.tall && fontScale < 2;
  const presentation = authority.stagePresentation;
  const supported = !!presentation?.state.snapshot && stageWorkspaceRegistered(presentation.state.snapshot.workspace);
  const snapshot = presentation?.eligible && supported ? presentation.state.snapshot : null;
  const ref = snapshot?.ref ?? null;
  const permitted = readAloudPermitted(authority.step);
  const recordStageRead = (text: string) => authority.recordReadAloud?.(stageReadAloudScope(authority.step, text));
  const autoRead = !!authority.renderProfile?.readAloudAuto || !!authority.step?.presentation?.autoReadAloud;
  const guidance = React.useMemo(() => snapshot ? stageAudioGuidance(snapshot, { permitted, autoRead, label: (value) => ta("listenTo", { text: value }) }) : [], [snapshot, permitted, autoRead, ta]);
  const playContext = { quiet: frame.preferences.quiet || !!authority.renderProfile?.lowStimulation, assistive: media.assistive || !!authority.renderProfile?.switchScan };
  const binding = React.useRef({ ref, permitted, guidance, playContext });
  binding.current = { ref, permitted, guidance, playContext };
  React.useEffect(() => {
    if (!presentation?.eligible) return;
    bindStageSpeechRoutes((value, language) => {
      const current = binding.current;
      const textValue = value.trim().slice(0, 600);
      if (!current.ref || !textValue) return false;
      const authored = current.guidance.find((item) => item.segment.captionText === textValue);
      const locale = language && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(language) ? language : current.guidance[0]?.segment.locale ?? "en";
      media.audio.play(current.ref, authored ?? { cueId: "support", segment: { id: "support", locale, text: textValue, captionText: textValue, source: "tts" }, availability: current.permitted ? "manual" : "restricted", a11yLabel: textValue.slice(0, 300) }, { ...current.playContext, explicit: true });
      return true;
    });
    return () => bindStageSpeechRoutes(null);
  }, [presentation?.eligible, media]);
  const refKey = ref ? `${ref.sessionId}:${ref.problemId}:${ref.revision}` : "";
  React.useEffect(() => {
    media.audio.reset(ref);
    media.capture.reset(ref);
    const first = guidance[0];
    if (ref && first && !presentation?.state.interactions.length &&
        (authority.step?.readAloudScope !== "directions_only" || stageReadAloudScope(authority.step, first.segment.captionText) === "directions")) {
      media.audio.play(ref, first, { explicit: false, ...binding.current.playContext });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one automatic read per served problem revision
  }, [refKey, media]);
  const speechStep = snapshot?.workspace.kind === "speech";
  const [capabilities, setCapabilities] = React.useState<StageSpeechCapabilities | null>(null);
  React.useEffect(() => {
    // The server reads org flag + per-learner speech_capture consent; the Expo screen has no other consent signal.
    if (!speechStep) return;
    let live = true;
    void getStageSpeechCapabilities().then((value) => { if (live) setCapabilities(value); });
    return () => { live = false; };
  }, [speechStep]);
  const consented = captureConsented || capabilities?.consented === true;
  React.useEffect(() => { if (!authority.online) media.capture.revoke("offline"); else media.capture.restore("offline"); }, [authority.online, media]);
  if (!presentation?.eligible || !supported) return <LearnerStageFrame {...frame} />;
  const { state } = presentation;
  const pending = !!state.pending || !!presentation.returning;
  const next = !!state.outcome?.advance;
  const ready = snapshot ? !!stageDraftEvidence(snapshot.workspace, state.draft) && !state.interactions.length : false;
  const palette = T.themes[frame.preferences.theme];
  const text = { color: palette.ink, fontFamily: "DMSans_400Regular", fontSize: T.type.body, lineHeight: T.type.bodyLine };
  const context = { state, updateDraft: presentation.updateDraft, submit: presentation.submit, dispatch: presentation.dispatch };
  const coach = extensions.coach?.(context);
  const scaffold = !!state.originalView || state.announcementId?.startsWith("original-view:") || state.walkthrough.length > 0 || state.patches.length > 0 || state.checkingVisible || state.support.status === "unavailable" || state.recheckRequired || (state.recoveryAvailable && state.pending?.command.payload.kind === "request-support");
  const target = frame.preferences.band === "early" ? Math.max(64, frame.minimumTarget ?? 0) : frame.minimumTarget;
  const policy = snapshot ? resolveCapturePolicy({ organizationEnabled: consented, consented, online: authority.online, engineSupported: media.port.capabilities(snapshot.locale).capture, workspace: snapshot.workspace, servedLocale: snapshot.locale, serviceLocales: capabilities?.languages ?? null, purpose: "assessed-speech", policyVersion: capabilities?.policyVersion ?? null }) : null;
  const capture = snapshot?.workspace.kind === "speech" && policy ? <StageSpeechCaptureNative capture={media.capture} stage={snapshot.ref} policy={policy} surfaceId={snapshot.workspace.surfaceId} preferences={frame.preferences} minimumTarget={frame.minimumTarget} style={text} onEvidence={(submission) => { void presentation.submitSpeech(submission).then((sent) => { if (!sent) media.capture.release(submission.commandId); }); }} /> : null;
  const alternatives = snapshot?.workspace.kind === "speech" ? <StageSpeechAlternativesNative key={refKey} surfaceId={snapshot.workspace.surfaceId} locale={snapshot.locale} draft={state.draft} disabled={pending || next} preferences={frame.preferences} minimumTarget={frame.minimumTarget} style={text} onDraft={presentation.updateDraft} /> : null;
  const companion = snapshot ? <CompanionGuidanceNative text={state.outcome ? ta("guidanceAfter") : state.phase === "paused" ? ta("guidancePaused") : ta("guidance")} allowedActions={snapshot.allowedActions} preferences={frame.preferences} minimumTarget={frame.minimumTarget} style={text}
    onRepeat={permitted && guidance[0] ? () => { recordStageRead(guidance[0].segment.captionText); media.audio.play(snapshot.ref, guidance[0], { explicit: true, ...playContext }); } : undefined}
    onShow={() => frame.onEvent({ type: "HELP_REQUESTED", actionId: "companion-show" })}
    onBreak={() => { media.audio.stop(); media.capture.cancel(); void authority.startBreak(); }}
    status={<StageAudioStatusNative audio={media.audio} style={text} />} /> : null;
  const promptStyle = { ...text, fontSize: frame.preferences.band === "early" ? T.type.earlyPrompt : T.type.prompt, lineHeight: frame.preferences.band === "early" ? T.type.earlyPromptLine : T.type.promptLine };
  const coachPanel = scaffold || (!pending && !state.interactions.length && (companion || frame.slots.coach || coach)) ? <>{scaffold && <ScaffoldCoach announcedIds={announced.current} presentation={presentation} onReplay={(cue) => { if (ref && permitted) { recordStageRead(cue.text); media.audio.play(ref, { cueId: cue.id, segment: { id: cue.id, locale: cue.lang, text: cue.text, captionText: cue.text, source: "tts" }, availability: "manual", a11yLabel: cue.text.slice(0, 300) }, { ...playContext, explicit: true }); } }} preferences={frame.preferences} onReturnFocus={() => { const node = findNodeHandle(workspace.current); if (node != null) AccessibilityInfo.setAccessibilityFocus(node); }} />}{!pending && !state.interactions.length && <>{companion}{frame.slots.coach}{coach}</>}</> : null;
  const sideCoach = shortLandscape && coachPanel != null;
  return <WorkspaceFocus.Provider value={workspace}><ExtensionSlots.Provider value={extensions}><View testID="stage-host-layout" style={{ flex: 1, width: "100%", minWidth: 0, minHeight: 0, flexDirection: sideCoach ? "row" : "column", direction: frame.preferences.dir, backgroundColor: palette.background }}><View testID="stage-host-workspace" style={{ minWidth: 0, minHeight: 0, width: sideCoach ? `${T.geometry.workspacePercent}%` : "100%", flexBasis: sideCoach ? `${T.geometry.workspacePercent}%` : 0, flexGrow: sideCoach ? 0 : 1, flexShrink: 1 }}><LearnerStageFrame {...frame} slots={{ ...frame.slots,
    prompt: snapshot ? <StageCaptionNative audio={media.audio} text={snapshot.prompt.map((cue) => cue.text).join(" ")} style={promptStyle} /> : frame.slots.prompt,
    promptAudio: <StageAudioButtonNative audio={media.audio} stage={ref} guidance={guidance[0] ?? null} preferences={frame.preferences} minimumTarget={target} context={playContext} onRequest={recordStageRead} />,
    workspace: <>{frame.slots.workspace}{capture}{alternatives}</>,
    coach: sideCoach ? null : coachPanel,
    actions: <>{frame.slots.actions}{snapshot?.allowedActions.includes("help") && <StageAction focusRef={helpFocusRef} actionId="stage-help" label={ts("help")} preferences={frame.preferences} minimumTarget={frame.preferences.band === "early" ? 64 : 56} disabled={pending || !authority.online || state.phase === "walkthrough"} onPress={presentation.requestSupport}>{ts("help")}</StageAction>}<View testID={next && authority.finishArmed ? "lesson-finish-armed" : undefined} collapsable={false} importantForAccessibility="no"><StageAction actionId="stage-submit" label={next ? tf("next") : t("submit")} primary preferences={frame.preferences} busy={pending} disabled={state.phase === "walkthrough" || (!next && (!ready || !authority.online))} minimumTarget={frame.preferences.band === "early" ? Math.max(64, frame.minimumTarget ?? 0) : frame.minimumTarget} onPress={next ? presentation.next : () => presentation.submit()}>{next ? tf("next") : t("submit")}</StageAction></View>{state.recoveryAvailable && state.pending?.command.payload.kind !== "request-support" && <StageAction preferences={frame.preferences} actionId="stage-recover" label={t("recover")} onPress={presentation.recover}>{t("recover")}</StageAction>}</>,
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
  const context = { state, updateDraft: presentation.updateDraft, submit: presentation.submit, dispatch: presentation.dispatch };
  const inputKind = snapshot ? stageInputKind(snapshot.workspace) : null;
  const choice = state.draft?.kind === "selection" ? state.draft.ids[0] : null;
  const palette = T.themes[preferences.theme];
  const text = { color: palette.ink, fontFamily: "DMSans_400Regular", fontSize: T.type.body, lineHeight: T.type.bodyLine };
  const status = !authority.online ? t("offline") : state.recoveryAvailable ? t("recovery") : state.checkingVisible ? t("checking") : state.outcome ? authority.feedback ?? t(state.outcome.verdict) : "";
  return <View testID="learner-stage-runtime" accessibilityState={{ busy: pending }} style={{ gap: T.geometry.gap }}>
    <View ref={workspace} collapsable={false} accessible accessibilityRole="header" accessibilityLabel={t("workspace")} testID="stage-workspace-anchor"><Text style={text}>{t("workspace")}</Text></View>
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
