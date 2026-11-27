"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { stageWorkspaceRegistered, stageDraftEvidence, type LearnerStageExtensionSlots } from "@aivo/stage-runtime/learner";
import { LessonShellClient, type LessonShellClientProps } from "../lesson-shell/LessonShellClient";
import type { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { useLearnerStageSession } from "@/lib/lesson-shell/useLearnerStageSession";
import { LearnerStageFrame } from "./LearnerStageFrame";
import { StageAction } from "./StageAction";
import { ExtensionSlots } from "./LearnerStageWorkspace";
import { ScaffoldCoach } from "./ScaffoldCoach";
import styles from "./LearnerStageHost.module.css";
import { readAloudPermitted } from "@/lib/comprehension-language/contract";
import { stageReadAloudScope } from "@/lib/lesson-shell/read-aloud";
import { getStageSpeechCapabilities, type StageSpeechCapabilities } from "@/lib/api/stage-speech";
import { resolveCapturePolicy, stageAudioGuidance } from "@aivo/stage-runtime/learner";
import { CompanionGuidance } from "./CompanionGuidance";
import { StageAudioButton, StageAudioStatus, StageCaption, StageSpeechCapture, useStageMedia, type StageMedia } from "./StageAudioControls";
import { StageSpeechAlternatives } from "./StageSpeechAlternatives";
import type { AudioGuidance, StageIdentity } from "@aivo/tutor-surface-protocol";
import type { AudioPlayContext } from "@aivo/stage-runtime/learner";

type StageAudioBinding = { stage: StageIdentity | null; permitted: boolean; guidance: AudioGuidance[]; context: Omit<AudioPlayContext, "explicit"> };
const StageMediaContext = React.createContext<{ media: StageMedia; consented: boolean; binding: React.MutableRefObject<StageAudioBinding> } | null>(null);

export function LearnerStageHost({ extensions = {}, ...props }: LessonShellClientProps & { extensions?: LearnerStageExtensionSlots<React.ReactNode> }) {
  const media = useStageMedia();
  const binding = React.useRef<StageAudioBinding>({ stage: null, permitted: false, guidance: [], context: {} });
  // Every stage-path read-aloud (support tray, rephrase, representation, repeat) goes through the one stage owner and its guard.
  const stageSpeak = React.useCallback((text: string, opts?: { lang?: string }) => {
    const { stage, permitted, guidance, context } = binding.current;
    const value = text.trim().slice(0, 600);
    if (!stage || !value) return;
    const authored = guidance.find((item) => item.segment.captionText === value);
    const locale = opts?.lang && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(opts.lang) ? opts.lang : guidance[0]?.segment.locale ?? "en";
    media.audio.play(stage, authored ?? { cueId: "support", segment: { id: "support", locale, text: value, captionText: value, source: "tts" }, availability: permitted ? "manual" : "restricted", a11yLabel: value.slice(0, 300) }, { ...context, explicit: true });
  }, [media]);
  const useSession = React.useMemo(() => function useStageSession(options: Parameters<typeof useLearnerStageSession>[0]) { return useLearnerStageSession({ ...options, stageSpeak }); }, [stageSpeak]);
  const value = React.useMemo(() => ({ media, consented: props.realSpeechCapture === true, binding }), [media, props.realSpeechCapture]);
  return <StageMediaContext.Provider value={value}><ExtensionSlots.Provider value={extensions}><LessonShellClient {...props} useSession={useSession} StageFrame={LearnerStageHostFrame} /></ExtensionSlots.Provider></StageMediaContext.Provider>;
}
export function LearnerStageHostFrame({ authority, ...frame }: React.ComponentProps<typeof LearnerStageFrame> & { authority: ReturnType<typeof useLessonSession> }) {
  const t = useTranslations("learnerStageRuntime");
  const tf = useTranslations("learnerStage");
  const ta = useTranslations("stageAudio");
  const ts = useTranslations("learnerScaffold");
  const extensions = React.useContext(ExtensionSlots);
  const host = React.useContext(StageMediaContext);
  const media = useStageMedia(host?.media);
  const consented = host?.consented ?? false;
  const presentation = authority.stagePresentation;
  const supported = !!presentation?.state.snapshot && stageWorkspaceRegistered(presentation.state.snapshot.workspace);
  const snapshot = presentation?.eligible && supported ? presentation.state.snapshot : null;
  const ref = snapshot?.ref ?? null;
  const permitted = readAloudPermitted(authority.step);
  const recordStageRead = (text: string) => authority.recordReadAloud?.(stageReadAloudScope(authority.step, text));
  const autoRead = !!authority.renderProfile?.readAloudAuto || !!authority.step?.presentation?.autoReadAloud;
  const guidance = React.useMemo(() => snapshot ? stageAudioGuidance(snapshot, { permitted, autoRead, label: (text) => ta("listenTo", { text }) }) : [], [snapshot, permitted, autoRead, ta]);
  const playContext = React.useMemo(() => ({ quiet: frame.preferences.quiet || !!authority.renderProfile?.lowStimulation, assistive: !!authority.renderProfile?.switchScan }), [frame.preferences.quiet, authority.renderProfile?.lowStimulation, authority.renderProfile?.switchScan]);
  if (host) host.binding.current = { stage: ref, permitted, guidance, context: playContext };
  const refKey = ref ? `${ref.sessionId}:${ref.problemId}:${ref.revision}` : "";
  React.useEffect(() => {
    media.audio.reset(ref);
    media.capture.reset(ref);
    const first = guidance[0];
    if (ref && first && !presentation?.state.interactions.length &&
        (authority.step?.readAloudScope !== "directions_only" || stageReadAloudScope(authority.step, first.segment.captionText) === "directions")) {
      media.audio.play(ref, first, { explicit: false, ...playContext });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one automatic read per served problem revision
  }, [refKey, media]);
  const speechStep = snapshot?.workspace.kind === "speech";
  const aacText = React.useRef<string | null>(null);
  const dictated = React.useRef<string | null>(null);
  React.useEffect(() => { dictated.current = null; aacText.current = null; }, [refKey]);
  const [capabilities, setCapabilities] = React.useState<StageSpeechCapabilities | null>(null);
  React.useEffect(() => {
    if (!speechStep || !consented) return;
    const controller = new AbortController();
    void getStageSpeechCapabilities(controller.signal).then((value) => { if (!controller.signal.aborted) setCapabilities(value); });
    return () => controller.abort();
  }, [speechStep, consented]);
  React.useEffect(() => { if (!authority.online) media.capture.revoke("offline"); else media.capture.restore("offline"); }, [authority.online, media]);
  if (!presentation?.eligible || !supported) return <LearnerStageFrame {...frame} />;
  const { state } = presentation;
  const pending = !!state.pending || !!presentation.returning;
  const next = !!state.outcome?.advance;
  const ready = snapshot ? !!stageDraftEvidence(snapshot.workspace, state.draft) && !state.interactions.length : false;
  const context = { state, updateDraft: presentation.updateDraft, submit: presentation.submit, dispatch: presentation.dispatch };
  const policy = snapshot ? resolveCapturePolicy({ organizationEnabled: consented, consented, online: authority.online, engineSupported: media.port.capabilities(snapshot.locale).capture, workspace: snapshot.workspace, servedLocale: snapshot.locale, serviceLocales: capabilities?.languages ?? null, purpose: "assessed-speech", policyVersion: capabilities?.policyVersion ?? null }) : null;
  const capture = snapshot?.workspace.kind === "speech" && policy ? <StageSpeechCapture capture={media.capture} stage={snapshot.ref} policy={policy} surfaceId={snapshot.workspace.surfaceId} minimumTarget={frame.minimumTarget} onEvidence={(submission) => { void presentation.submitSpeech(submission).then((sent) => { if (!sent) media.capture.release(submission.commandId); }); }} /> : null;
  const alternatives = snapshot?.workspace.kind === "speech" ? <StageSpeechAlternatives key={refKey} stage={snapshot.ref} surfaceId={snapshot.workspace.surfaceId} locale={snapshot.locale} draft={state.draft} consented={consented} disabled={pending || next} minimumTarget={frame.minimumTarget} onDraft={presentation.updateDraft} dictatedRef={dictated} aacRef={aacText} /> : null;
  const submitDraft = () => {
    const text = state.draft?.kind === "text" ? state.draft.value.trim() : undefined;
    return presentation.submit(text && text === aacText.current ? "aac" : text && text === dictated.current?.trim() ? "voice" : "type");
  };
  const companion = snapshot ? <CompanionGuidance text={state.outcome ? ta("guidanceAfter") : state.phase === "paused" ? ta("guidancePaused") : ta("guidance")} allowedActions={snapshot.allowedActions}
    onRepeat={permitted && guidance[0] ? () => { recordStageRead(guidance[0].segment.captionText); media.audio.play(snapshot.ref, guidance[0], { explicit: true, ...playContext }); } : undefined}
    onShow={() => frame.onEvent({ type: "HELP_REQUESTED", actionId: "companion-show" })}
    onBreak={() => { media.audio.stop(); media.capture.cancel(); void authority.startBreak(); }}
    minimumTarget={frame.minimumTarget} status={<StageAudioStatus audio={media.audio} />} /> : null;
  const coach = extensions.coach?.(context);
  const promptText = snapshot?.prompt.map((cue) => cue.text).join(" ");
  const scaffold = !!state.originalView || state.announcementId?.startsWith("original-view:") || state.walkthrough.length > 0 || state.patches.length > 0 || state.checkingVisible || state.support.status === "unavailable" || state.recheckRequired || (state.recoveryAvailable && state.pending?.command.payload.kind === "request-support");
  return <LearnerStageFrame {...frame} slots={{ ...frame.slots,
    prompt: snapshot && promptText ? <StageCaption audio={media.audio} text={promptText} cueId={guidance.length === 1 ? guidance[0].cueId : null} /> : frame.slots.prompt,
    promptAudio: <StageAudioButton audio={media.audio} stage={ref} guidance={guidance[0] ?? null} minimumTarget={frame.preferences.band === "early" ? Math.max(64, frame.minimumTarget ?? 0) : frame.minimumTarget} context={playContext} onRequest={recordStageRead} />,
    workspace: <>{frame.slots.workspace}{capture}{alternatives}</>,
    coach: scaffold || (!pending && !state.interactions.length && (companion || frame.slots.coach || coach)) ? <>{scaffold && <ScaffoldCoach presentation={presentation} onReplay={(cue) => { if (ref && permitted) { recordStageRead(cue.text); media.audio.play(ref, { cueId: cue.id, segment: { id: cue.id, locale: cue.lang, text: cue.text, captionText: cue.text, source: "tts" }, availability: "manual", a11yLabel: cue.text.slice(0, 300) }, { ...playContext, explicit: true }); } }} reducedMotion={frame.preferences.reducedMotion} early={frame.preferences.band === "early"} />}{!pending && !state.interactions.length && <>{companion}{frame.slots.coach}{coach}</>}</> : null,
    actions: <><div className={styles.tools}>{frame.slots.actions}</div>{snapshot?.allowedActions.includes("help") && <StageAction actionId="stage-help" label={ts("help")} disabled={pending || !authority.online || state.phase === "walkthrough"} onPress={() => presentation.requestSupport()}>{ts("help")}</StageAction>}<StageAction actionId="stage-submit" label={next ? tf("next") : t("submit")} primary busy={pending} disabled={state.phase === "walkthrough" || (!next && (!ready || !authority.online))} minimumTarget={frame.preferences.band === "early" ? Math.max(64, frame.minimumTarget ?? 0) : frame.minimumTarget} onPress={next ? presentation.next : submitDraft}>{next ? tf("next") : t("submit")}</StageAction>{state.recoveryAvailable && <StageAction actionId="stage-recover" label={t("recover")} onPress={presentation.recover}>{t("recover")}</StageAction>}</>,
  }} />;
}
