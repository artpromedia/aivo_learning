"use client";

import * as React from "react";
import { projectLearnerStage } from "@aivo/lesson-shell/client";
import { createCommandJournal, createLearnerStageController, createStageEffects, sameLessonRef, StageAuthorityError, type LearnerStageState, type ProtectedJournalStorage, type StageEffectsPorts, type StageEvent, type WorkspaceDraft } from "@aivo/stage-runtime/learner";
import type { StageCommand, StageReceipt } from "@aivo/tutor-surface-protocol";
import { useLessonSession } from "./useLessonSession";
import { createBrowserStageJournalStorage } from "./stageJournalStorage";
import { stageAttemptReceipt, stageAnswerSubmission } from "./learnerStageAuthority";
import { stageDraftEvidence } from "@aivo/stage-runtime/learner";
import { answerLessonShellStep } from "@/lib/api/lesson-shell";
import { responseInputMode } from "./responseMethod";

export interface LearnerStagePresentation {
  state: LearnerStageState;
  eligible: boolean;
  durable: boolean;
  updateDraft(draft: WorkspaceDraft): void;
  submit(): void;
  next(): void;
  recover(): void;
  dispatch(event: StageEvent): void;
}
type Options = Parameters<typeof useLessonSession>[0] & { protectedJournalStorage?: ProtectedJournalStorage; commandId?: () => string };
export function useLearnerStageSession(options: Options): ReturnType<typeof useLessonSession> {
  const owner = JSON.stringify([options.engagementAccountId ?? options.learnerId, options.engagementTenantId ?? null, options.learnerId]);
  const storage = React.useMemo(() => options.protectedJournalStorage ?? (options.presentationEnabled && typeof indexedDB !== "undefined" && typeof navigator !== "undefined" && navigator.locks && crypto.subtle ? createBrowserStageJournalStorage(owner) : undefined), [owner, options.protectedJournalStorage, options.presentationEnabled]);
  const authority = useLessonSession({ ...options, presentationEnabled: options.presentationEnabled && !!storage && !!options.engagementAccountId && !!options.engagementTenantId });
  const latest = React.useRef(authority);
  latest.current = authority;
  const activeOwner = React.useRef(owner);
  activeOwner.current = owner;
  const controller = React.useMemo(createLearnerStageController, [authority.sessionId, owner]);
  const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const journal = React.useMemo(() => options.presentationEnabled && authority.sessionId && options.engagementTenantId && options.engagementAccountId ? createCommandJournal({
    scope: { accountId: options.engagementAccountId ?? options.learnerId, tenantId: options.engagementTenantId, learnerId: options.learnerId, sessionId: authority.sessionId },
    storage, now: Date.now,
  }) : null, [authority.sessionId, owner, storage, options.presentationEnabled]);
  const ports = React.useMemo<StageEffectsPorts | null>(() => journal ? {
    journal,
    clock: { now: Date.now, random: Math.random, setTimeout: (callback, delay) => setTimeout(callback, delay), clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>) },
    online: () => latest.current.online,
    isScopeActive: (scope) => activeOwner.current === owner && latest.current.sessionId === scope.sessionId,
    dispatch: controller.dispatch,
    authority: {
      async execute(command: StageCommand, signal: AbortSignal): Promise<StageReceipt> {
        const current = latest.current;
        const ref = current.sessionId && current.step && current.planVersion !== null ? { sessionId: current.sessionId, problemId: current.step.id, revision: current.planVersion } : null;
        if (signal.aborted || !sameLessonRef(ref, command.ref)) throw new StageAuthorityError("conflict", false);
        const binding = command.authority;
        const submission = stageAnswerSubmission(command);
        const result = await current.answer(submission.response, binding?.inputMode ?? "tap", { domainResponse: submission.domainResponse, commandId: command.commandId, hintsUsed: binding?.hintsUsed, commandPins: binding ? { supportsRevision: binding.supportsRevision, planVersion: binding.planVersion, profileRevisionId: binding.profileRevisionId } : undefined });
        if (signal.aborted) throw new StageAuthorityError("conflict", false);
        if (!result || !("result" in result)) throw new StageAuthorityError("unavailable", true);
        return stageAttemptReceipt(command, result);
      },
      async reconcile(command, signal) {
        const current = latest.current;
        const ref = current.sessionId && current.step && current.planVersion !== null ? { sessionId: current.sessionId, problemId: current.step.id, revision: current.planVersion } : null;
        if (sameLessonRef(ref, command.ref)) return null;
        if (signal.aborted || command.ref.sessionId !== current.sessionId) throw new StageAuthorityError("conflict", false);
        const binding = command.authority;
        const result = await answerLessonShellStep(command.ref.sessionId, { stepId: command.ref.problemId, ...stageAnswerSubmission(command), hintsUsed: binding?.hintsUsed ?? 0, inputMode: binding?.inputMode ?? "tap", clientEventId: command.commandId, ...(binding ? { pins: { planVersion: binding.planVersion, supportsRevision: binding.supportsRevision, profileRevisionId: binding.profileRevisionId } } : {}) });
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
  const envelope = React.useMemo(() => options.presentationEnabled && authority.step && authority.sessionId && authority.planVersion !== null && authority.learnerStageCapabilities ? projectLearnerStage({ sessionId: authority.sessionId, step: authority.step, stepIndex: authority.stepIndex, planVersion: authority.planVersion, locale: authority.languageState?.servedLocale ?? "en", capabilities: authority.learnerStageCapabilities }) : null, [options.presentationEnabled, authority.step, authority.stepIndex, authority.sessionId, authority.planVersion, authority.learnerStageCapabilities, authority.languageState?.servedLocale]);
  const eligible = envelope?.kind === "snapshot" && !!journal && !!storage && authority.status === "inStep" && !authority.onBreak && authority.responseMethod !== "voice" && authority.responseMethod !== "move";
  React.useEffect(() => { if (authority.onBreak) controller.dispatch({ type: "INTERRUPTED", reason: "focus" }); }, [authority.onBreak, controller]);
  React.useEffect(() => {
    if (envelope?.kind === "snapshot" && eligible) controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot: envelope.snapshot });
  }, [envelope, eligible, controller]);
  React.useEffect(() => {
    if (eligible && authority.online) { controller.dispatch({ type: "RESUMED" }); void effects.current?.recover().catch(() => controller.dispatch({ type: "INTERRUPTED", reason: "conflict" })); }
    else if (eligible && !authority.online) controller.dispatch({ type: "INTERRUPTED", reason: "offline" });
  }, [eligible, authority.online, ports, controller]);
  const submission = React.useMemo(() => ({ active: false }), [controller]);
  const submit = async () => {
    const current = controller.getSnapshot();
    if (submission.active || !eligible || current.pending || !current.snapshot || !authority.online || current.interactions.length) return;
    const evidence = stageDraftEvidence(current.snapshot.workspace, current.draft);
    if (!evidence) return;
    submission.active = true;
    try {
      const { response } = stageAnswerSubmission({ payload: { kind: "attempt", response: evidence } });
      const remembered = await authority.pendingAttemptCommandId(response);
      if (activeOwner.current !== owner || latest.current.sessionId !== current.snapshot.ref.sessionId || controller.getSnapshot().draft !== current.draft || !sameLessonRef(controller.getSnapshot().snapshot?.ref, current.snapshot.ref)) return;
      const commandId = remembered ?? options.commandId?.() ?? crypto.randomUUID();
      controller.dispatch({ type: "ATTEMPT_SUBMITTED", ref: current.snapshot.ref, commandId, evidence, authority: { planVersion: current.snapshot.ref.revision, ...(authority.supports ? { supportsRevision: authority.supports.revision } : {}), hintsUsed: authority.revealedHints.length, inputMode: responseInputMode(authority.responseMethod) } });
      const command = controller.getSnapshot().pending?.command;
      if (command?.commandId === commandId) await effects.current?.run(command);
    } catch {
      controller.dispatch({ type: "INTERRUPTED", reason: "conflict" });
    } finally {
      submission.active = false;
    }
  };
  const presentation: LearnerStagePresentation = {
    state, eligible, durable: journal?.durable ?? false, submit,
    dispatch: controller.dispatch,
    updateDraft: (draft) => { const ref = controller.getSnapshot().snapshot?.ref; if (ref) controller.dispatch({ type: "DRAFT_UPDATED", ref, draft }); },
    next: () => { if (controller.getSnapshot().outcome?.advance && latest.current.awaitingNext) latest.current.next(); },
    recover: () => { controller.dispatch({ type: "RESUMED" }); void effects.current?.recover().catch(() => controller.dispatch({ type: "INTERRUPTED", reason: "conflict" })); },
  };
  return { ...authority, stagePresentation: presentation };
}
