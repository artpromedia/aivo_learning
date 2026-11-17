import * as React from "react";
import { useTranslations } from "next-intl";
import { stageInputKind, type LearnerStageExtensionSlots } from "@aivo/stage-runtime/learner";
import type { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { StageAction } from "./StageAction";
import dynamic from "next/dynamic";
import styles from "./LearnerStageHost.module.css";

const SpatialWorkspace = dynamic(() => import("./SpatialWorkspace").then((module) => module.SpatialWorkspace), { ssr: false });

export const ExtensionSlots = React.createContext<LearnerStageExtensionSlots<React.ReactNode>>({});
export function LearnerStageWorkspace({ authority, minimumTarget }: { authority: ReturnType<typeof useLessonSession>; minimumTarget?: number }) {
  const t = useTranslations("learnerStageRuntime");
  const extensions = React.useContext(ExtensionSlots);
  const presentation = authority.stagePresentation!;
  const { state } = presentation;
  const snapshot = state.snapshot;
  const pending = !!state.pending;
  const next = !!state.outcome?.advance;
  const choice = state.draft?.kind === "selection" ? state.draft.ids[0] : undefined;
  const context = { state, updateDraft: presentation.updateDraft, submit: presentation.submit, dispatch: presentation.dispatch };
  const inputKind = snapshot ? stageInputKind(snapshot.workspace) : null;
  const status = !authority.online ? t("offline") : state.recoveryAvailable ? t("recovery") : state.checkingVisible ? t("checking") : state.outcome ? authority.feedback ?? t(state.outcome.verdict) : "";
  return <div className={styles.workspace} data-testid="learner-stage-runtime" data-phase={state.phase} aria-busy={pending}>
    {snapshot && extensions.workspaces?.[snapshot.workspace.kind]?.(context) || (snapshot && (snapshot.workspace.kind === "spatial" || snapshot.workspace.kind === "fraction-bar") && snapshot.workspace.scene ? <SpatialWorkspace key={`${snapshot.ref.sessionId}:${snapshot.ref.problemId}`} context={context} scene={snapshot.workspace.scene} /> : <div className={styles.options} role="group" aria-label={t("workspace")} data-focus-anchor="workspace" tabIndex={-1}>
      {snapshot?.workspace.kind === "choices" && snapshot.workspace.options.map((option) => <div key={option.id} data-selected={choice === option.id}>
        <StageAction actionId={`stage-choice-${option.id}`} label={option.label} selected={choice === option.id} minimumTarget={minimumTarget} busy={pending || next || !authority.online} onPress={() => presentation.updateDraft({ kind: "selection", surfaceId: snapshot.workspace.surfaceId, ids: [option.id] })}>{option.label}</StageAction>
      </div>)}
    </div>)}
    {inputKind && extensions.inputKinds?.[inputKind]?.(context)}
    {authority.learnerStageCapabilities?.responseModes.map((mode) => <React.Fragment key={mode}>{extensions.responseModes?.[mode]?.(context)}</React.Fragment>)}
    {extensions.audio?.(context)}
    <p className={styles.status} role="status" aria-live="polite" data-announcement={state.announcementId ?? undefined}>{status}</p>
    {!!state.parkedDrafts.length && <p role="status">{t("parked")}</p>}
    {state.patches.length > 0 && !pending && <StageAction actionId="stage-accept-patch" label={t("park")} onPress={() => presentation.dispatch({ type: "PATCH_ACCEPTED", patchId: state.patches[0].patchId })}>{t("park")}</StageAction>}
  </div>;
}
