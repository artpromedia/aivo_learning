"use client";

import * as React from "react";
import { projectLearnerStage, projectLearnerStageRepresentation, type ClientStep } from "@aivo/lesson-shell/client";
import type { StageRepresentationProjector } from "./representations";
import { type AttemptEvidence, createCommandJournal, createLearnerStageController, createStageEffects, sameLessonRef, StageAuthorityError, type LearnerStageState, type ProtectedJournalStorage, type StageEffectsPorts, type StageEvent, type WorkspaceDraft } from "@aivo/stage-runtime/learner";
import type { StageCommand, StageReceipt } from "@aivo/tutor-surface-protocol";
import { useLessonSession } from "./useLessonSession";
import { createBrowserStageJournalStorage } from "./stageJournalStorage";
import { requestStageSupport, stageAttemptReceipt, stageAnswerSubmission } from "./learnerStageAuthority";
import { stageDraftEvidence } from "@aivo/stage-runtime/learner";
import { answerLessonShellStep } from "@/lib/api/lesson-shell";
import { responseInputMode } from "./responseMethod";
import { createLearnerSupportTiming } from "./supportTiming";

export interface LearnerStagePresentation {
  state: LearnerStageState;
  eligible: boolean;
  durable: boolean;
  returning?: boolean;
  supportTiming?: Pick<ReturnType<typeof createLearnerSupportTiming>, "visible" | "announced">;
  updateDraft(draft: WorkspaceDraft): void;
  /** `"voice"` marks a talk-to-type transcript on a speech surface; it is still text, never acoustic evidence. */
  submit(mode?: "voice" | "type"): void;
  /** Explicit Submit of a server-issued speech receipt; `commandId` is the key the recording was uploaded under. */
  submitSpeech(submission: { commandId: string; evidence: Extract<AttemptEvidence, { kind: "voice-ref" }> }): Promise<boolean>;
  next(): void;
  recover(): void;
  requestSupport(): void;
  dispatch(event: StageEvent): void;
}
type Options = Parameters<typeof useLessonSession>[0] & { protectedJournalStorage?: ProtectedJournalStorage; commandId?: () => string; stageSpeak?: (text: string, opts?: { lang?: string }) => void };
export function useLearnerStageSession(options: Options): ReturnType<typeof useLessonSession> {
  const owner = JSON.stringify([options.engagementAccountId ?? options.learnerId, options.engagementTenantId ?? null, options.learnerId]);
  const storage = React.useMemo(() => options.protectedJournalStorage ?? (options.presentationEnabled && typeof indexedDB !== "undefined" && typeof navigator !== "undefined" && navigator.locks && crypto.subtle ? createBrowserStageJournalStorage(owner) : undefined), [owner, options.protectedJournalStorage, options.presentationEnabled]);
  const representationRef = React.useRef<StageRepresentationProjector>(() => null);
  const scaffoldRef = React.useRef<() => boolean>(() => false);
  const onStageRepresentation = React.useCallback<StageRepresentationProjector>((...args) => representationRef.current(...args), []);
  const stageScaffoldApplied = React.useCallback(() => scaffoldRef.current(), []);
  const stageAudio = React.useRef(false);
  const speakRef = React.useRef({ speak: options.speak, stageSpeak: options.stageSpeak });
  speakRef.current = { speak: options.speak, stageSpeak: options.stageSpeak };
  const speak = React.useCallback((text: string, opts?: { lang?: string }) => {
    const current = speakRef.current;
    if (stageAudio.current && current.stageSpeak) current.stageSpeak(text, opts); else current.speak?.(text, opts);
  }, []);
  const stageOwnsAudio = React.useCallback(() => stageAudio.current && !!speakRef.current.stageSpeak, []);
  const authority = useLessonSession({ ...options, clientCapabilities: { ...options.clientCapabilities, evidence_form: true }, onStageRepresentation, stageScaffoldApplied, speak: options.speak ? speak : undefined, stageOwnsAudio, presentationEnabled: options.presentationEnabled && !!storage && !!options.engagementAccountId && !!options.engagementTenantId });
  const latest = React.useRef(authority);
  latest.current = authority;
  const activeOwner = React.useRef(owner);
  activeOwner.current = owner;
  const timingEnabled = React.useRef(!!options.presentationEnabled);
  timingEnabled.current = !!options.presentationEnabled;
  const supportTiming = React.useMemo(() => createLearnerSupportTiming(() => timingEnabled.current), [authority.sessionId, owner]);
  const controller = React.useMemo(() => createLearnerStageController(supportTiming), [authority.sessionId, owner, supportTiming]);
  const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  type Bridge = { step: ClientStep; index: number; revision: number; insertedIds: string[]; returning: boolean; owner: string; sessionId: string };
  const [bridge, setBridge] = React.useState<Bridge | null>(null);
  const activeBridge = bridge?.owner === owner && bridge.sessionId === authority.sessionId ? bridge : null;
  const bridgeRef = React.useRef(activeBridge); bridgeRef.current = activeBridge;
  const journal = React.useMemo(() => options.presentationEnabled && authority.sessionId && options.engagementTenantId && options.engagementAccountId ? createCommandJournal({
    scope: { accountId: options.engagementAccountId ?? options.learnerId, tenantId: options.engagementTenantId, learnerId: options.learnerId, sessionId: authority.sessionId },
    storage, now: Date.now,
  }) : null, [authority.sessionId, storage, options.presentationEnabled, options.engagementAccountId, options.engagementTenantId, options.learnerId]);
  const ports = React.useMemo<StageEffectsPorts | null>(() => journal ? {
    journal,
    clock: { now: Date.now, random: Math.random, setTimeout: (callback, delay) => setTimeout(callback, delay), clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>) },
    online: () => latest.current.online,
    isScopeActive: (scope) => activeOwner.current === owner && latest.current.sessionId === scope.sessionId,
    dispatch: controller.dispatch,
    authority: {
      async execute(command: StageCommand, signal: AbortSignal): Promise<StageReceipt> {
        const current = latest.current;
        if (command.payload.kind === "request-support") {
          if (signal.aborted || current.sessionId !== command.ref.sessionId || !current.learnerStageCapabilities) throw new StageAuthorityError("conflict", false);
          return requestStageSupport(command, current.learnerStageCapabilities, signal, (result, receipt) => {
            const live = latest.current;
            const original = live.lesson?.steps.find((step) => step.id === command.ref.problemId);
            const insertedIds = (result.replacementSteps ?? []).slice(0, (result.replacementSteps ?? []).findIndex((step) => step.id === command.ref.problemId)).map((step) => step.id);
            if (live.sessionId !== command.ref.sessionId || (live.step?.id !== command.ref.problemId && !insertedIds.includes(live.step?.id ?? ""))) throw new StageAuthorityError("conflict", false);
            if (receipt.kind === "support" && result.revision.disposition === "inserted" && original) {
              const hold = { step: original, index: live.stepIndex, revision: receipt.patch.revision, insertedIds, returning: false, owner, sessionId: command.ref.sessionId };
              bridgeRef.current = hold; setBridge(hold);
            }
            live.adoptStageAdaptation?.(result, command.ref.problemId);
          }, () => current.start({ resumeSessionId: command.ref.sessionId }));
        }
        const ref = current.sessionId && current.step && current.planVersion !== null ? { sessionId: current.sessionId, problemId: current.step.id, revision: current.planVersion } : null;
        if (signal.aborted || !sameLessonRef(ref, command.ref)) throw new StageAuthorityError("conflict", false);
        const binding = command.authority;
        const submission = stageAnswerSubmission(command);
        const result = await current.answer(submission.response, submission.inputMode ?? binding?.inputMode ?? "tap", { domainResponse: submission.domainResponse, commandId: command.commandId, hintsUsed: binding?.hintsUsed, commandPins: binding ? { supportsRevision: binding.supportsRevision, planVersion: binding.planVersion, profileRevisionId: binding.profileRevisionId } : undefined, ...(submission.speech ? { speech: submission.speech } : {}) });
        if (signal.aborted) throw new StageAuthorityError("conflict", false);
        if (!result || !("result" in result)) throw new StageAuthorityError("unavailable", true);
        return stageAttemptReceipt(command, result);
      },
      async reconcile(command, signal) {
        if (command.payload.kind === "request-support") return null;
        const current = latest.current;
        const ref = current.sessionId && current.step && current.planVersion !== null ? { sessionId: current.sessionId, problemId: current.step.id, revision: current.planVersion } : null;
        if (sameLessonRef(ref, command.ref)) return null;
        if (signal.aborted || command.ref.sessionId !== current.sessionId) throw new StageAuthorityError("conflict", false);
        const binding = command.authority;
        const submission = stageAnswerSubmission(command);
        const result = await answerLessonShellStep(command.ref.sessionId, { stepId: command.ref.problemId, ...submission, hintsUsed: binding?.hintsUsed ?? 0, inputMode: submission.inputMode ?? binding?.inputMode ?? "tap", clientEventId: command.commandId, ...(binding ? { pins: { planVersion: binding.planVersion, supportsRevision: binding.supportsRevision, profileRevisionId: binding.profileRevisionId } } : {}) });
        if (signal.aborted) throw new StageAuthorityError("conflict", false);
        if (result.status !== "success" || !result.data) throw new StageAuthorityError("unavailable", result.status === "error" && ["NETWORK", "SVC_500", "SVC_502", "SVC_503", "SVC_504"].includes(result.error?.code ?? ""));
        return stageAttemptReceipt(command, result.data);
      },
    },
  } : null, [journal, controller, owner]);
  const effects = React.useRef<ReturnType<typeof createStageEffects> | null>(null);
  React.useEffect(() => {
    const runner = ports ? createStageEffects(ports) : null;
    effects.current = runner;
    return () => { effects.current = null; void runner?.dispose(activeOwner.current !== owner); };
  }, [ports, owner]);
  const envelope = React.useMemo(() => options.presentationEnabled && authority.step && authority.sessionId && authority.planVersion !== null && authority.learnerStageCapabilities ? projectLearnerStage({ sessionId: authority.sessionId, step: activeBridge?.step ?? authority.step, stepIndex: activeBridge?.index ?? authority.stepIndex, planVersion: activeBridge?.revision ?? authority.planVersion, locale: authority.languageState?.servedLocale ?? "en", capabilities: authority.learnerStageCapabilities }) : null, [options.presentationEnabled, authority.step, authority.stepIndex, authority.sessionId, authority.planVersion, authority.learnerStageCapabilities, authority.languageState?.servedLocale, activeBridge]);
  const eligible = envelope?.kind === "snapshot" && !!journal && !!storage && authority.status === "inStep" && !authority.onBreak && authority.responseMethod !== "voice" && authority.responseMethod !== "move";
  stageAudio.current = eligible;
  scaffoldRef.current = () => eligible && !!controller.getSnapshot().activePatch && controller.getSnapshot().snapshot?.ref.problemId === latest.current.step?.id;
  representationRef.current = (delivery, request, scope) => {
    if (!eligible) return null;
    const current = controller.getSnapshot();
    if (current.snapshot?.ref.sessionId !== scope.sessionId || current.snapshot.ref.problemId !== scope.step.id || current.snapshot.ref.revision !== scope.planVersion) return false;
    const patch = projectLearnerStageRepresentation({ sessionId: scope.sessionId, step: scope.step, basePlanVersion: scope.planVersion, planVersion: delivery.planVersion, requestId: request.requestId, revisionId: delivery.revisionId, locale: current.snapshot.locale, text: delivery.media.narration.text, kind: request.kind });
    if (!patch) return false;
    controller.dispatch({ type: "PATCH_RECEIVED", patch });
    return controller.getSnapshot().patchIds.includes(patch.patchId) || controller.getSnapshot().patches.some((value) => value.patchId === patch.patchId);
  };
  React.useEffect(() => { if (authority.onBreak) controller.dispatch({ type: "INTERRUPTED", reason: "focus" }); }, [authority.onBreak, controller]);
  React.useEffect(() => {
    if (envelope?.kind === "snapshot" && eligible && !bridgeRef.current) controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot: envelope.snapshot });
  }, [envelope, eligible, controller]);
  React.useEffect(() => {
    if (eligible && authority.online) { controller.dispatch({ type: "RESUMED" }); void effects.current?.recover().catch(() => controller.dispatch({ type: "INTERRUPTED", reason: "conflict" })); }
    else if (eligible && !authority.online) controller.dispatch({ type: "INTERRUPTED", reason: "offline" });
  }, [eligible, authority.online, ports, controller]);
  const continuing = React.useRef(false);
  React.useEffect(() => {
    if (!activeBridge || activeBridge.returning || state.phase !== "working" || !state.announcementId?.startsWith("original-view:")) return;
    const returning = { ...activeBridge, returning: true };
    bridgeRef.current = returning; setBridge(returning);
  }, [activeBridge, state.phase, state.announcementId]);
  React.useEffect(() => {
    if (!activeBridge?.returning || continuing.current) return;
    if (authority.step?.id === activeBridge.step.id) { bridgeRef.current = null; setBridge(null); return; }
    if (!authority.step || !activeBridge.insertedIds.includes(authority.step.id) || authority.step.kind !== "teach") return;
    continuing.current = true;
    void (async () => {
      try {
        const current = latest.current;
        if (current.awaitingNext) current.next();
        else {
          const result = await current.answer({ acknowledged: true }, "tap");
          if (activeOwner.current === owner && latest.current.sessionId === activeBridge.sessionId && result && "advance" in result && result.advance) latest.current.next();
        }
      } catch {
        // The installed pending-attempt store owns retry of this continuation.
      } finally { continuing.current = false; }
    })();
  }, [activeBridge, authority.step, authority.awaitingNext, authority.answer, owner]);
  const submission = React.useMemo(() => ({ active: false }), [controller]);
  const submit = async (mode?: "voice" | "type") => {
    const current = controller.getSnapshot();
    if (submission.active || bridgeRef.current || !eligible || current.pending || !current.snapshot || !authority.online || current.interactions.length) return;
    const evidence = stageDraftEvidence(current.snapshot.workspace, current.draft);
    if (!evidence) return;
    submission.active = true;
    try {
      const inputMode = evidence.kind === "text" && current.snapshot.workspace.kind === "speech" ? mode === "voice" ? "voice" : "type" : responseInputMode(authority.responseMethod);
      const { response } = stageAnswerSubmission({ payload: { kind: "attempt", response: evidence }, authority: { inputMode } });
      const remembered = await authority.pendingAttemptCommandId(response);
      if (activeOwner.current !== owner || latest.current.sessionId !== current.snapshot.ref.sessionId || controller.getSnapshot().draft !== current.draft || !sameLessonRef(controller.getSnapshot().snapshot?.ref, current.snapshot.ref)) return;
      const commandId = remembered ?? options.commandId?.() ?? crypto.randomUUID();
      controller.dispatch({ type: "ATTEMPT_SUBMITTED", ref: current.snapshot.ref, commandId, evidence, authority: { planVersion: current.snapshot.ref.revision, ...(authority.supports ? { supportsRevision: authority.supports.revision } : {}), hintsUsed: authority.revealedHints.length, inputMode } });
      const command = controller.getSnapshot().pending?.command;
      if (command?.commandId === commandId) await effects.current?.run(command);
    } catch {
      controller.dispatch({ type: "INTERRUPTED", reason: "conflict" });
    } finally {
      submission.active = false;
    }
  };
  const submitSpeech = async ({ commandId, evidence }: { commandId: string; evidence: Extract<AttemptEvidence, { kind: "voice-ref" }> }) => {
    const current = controller.getSnapshot();
    if (submission.active || bridgeRef.current || !eligible || current.pending || !current.snapshot || !authority.online || current.interactions.length || current.snapshot.workspace.kind !== "speech") return false;
    submission.active = true;
    try {
      controller.dispatch({ type: "ATTEMPT_SUBMITTED", ref: current.snapshot.ref, commandId, evidence, authority: { planVersion: current.snapshot.ref.revision, ...(authority.supports ? { supportsRevision: authority.supports.revision } : {}), hintsUsed: authority.revealedHints.length, inputMode: "voice" } });
      const command = controller.getSnapshot().pending?.command;
      if (command?.commandId !== commandId) return false;
      await effects.current?.run(command);
      return true;
    } catch {
      controller.dispatch({ type: "INTERRUPTED", reason: "conflict" });
      return false;
    } finally {
      submission.active = false;
    }
  };
  const presentation: LearnerStagePresentation = {
    state, eligible, durable: journal?.durable ?? false, submit, submitSpeech, returning: !!activeBridge?.returning, supportTiming: eligible ? supportTiming : undefined,
    dispatch: (event) => {
      controller.dispatch(event);
      if (event.type === "PRACTICE_REQUESTED" && controller.getSnapshot().phase === "working" && bridgeRef.current) {
        const returning = { ...bridgeRef.current, returning: true }; bridgeRef.current = returning; setBridge(returning);
      }
    },
    requestSupport: () => {
      const current = controller.getSnapshot();
      if (!eligible || bridgeRef.current || !current.snapshot || current.pending || !authority.online) return;
      const commandId = options.commandId?.() ?? crypto.randomUUID();
      controller.dispatch({ type: "SUPPORT_REQUESTED", ref: current.snapshot.ref, commandId, reason: "learner-help" });
      const command = controller.getSnapshot().pending?.command;
      if (command?.commandId === commandId) void effects.current?.run(command);
    },
    updateDraft: (draft) => { const ref = controller.getSnapshot().snapshot?.ref; if (ref) controller.dispatch({ type: "DRAFT_UPDATED", ref, draft }); },
    next: () => { if (controller.getSnapshot().outcome?.advance && latest.current.awaitingNext) latest.current.next(); },
    recover: () => {
      if (bridgeRef.current?.returning) { if (!continuing.current) setBridge({ ...bridgeRef.current }); return; }
      controller.dispatch({ type: "RESUMED" }); void effects.current?.recover().catch(() => controller.dispatch({ type: "INTERRUPTED", reason: "conflict" }));
    },
  };
  return { ...authority, stagePresentation: presentation };
}
