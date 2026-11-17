"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { stageDraftEvidence, type LearnerStageExtensionSlots } from "@aivo/stage-runtime/learner";
import { LessonShellClient, type LessonShellClientProps } from "../lesson-shell/LessonShellClient";
import type { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { useLearnerStageSession } from "@/lib/lesson-shell/useLearnerStageSession";
import { LearnerStageFrame } from "./LearnerStageFrame";
import { StageAction } from "./StageAction";
import { ExtensionSlots } from "./LearnerStageWorkspace";
import styles from "./LearnerStageHost.module.css";

export function LearnerStageHost({ extensions = {}, ...props }: LessonShellClientProps & { extensions?: LearnerStageExtensionSlots<React.ReactNode> }) {
  return <ExtensionSlots.Provider value={extensions}><LessonShellClient {...props} useSession={useLearnerStageSession} StageFrame={LearnerStageHostFrame} /></ExtensionSlots.Provider>;
}
export function LearnerStageHostFrame({ authority, ...frame }: React.ComponentProps<typeof LearnerStageFrame> & { authority: ReturnType<typeof useLessonSession> }) {
  const t = useTranslations("learnerStageRuntime");
  const tf = useTranslations("learnerStage");
  const extensions = React.useContext(ExtensionSlots);
  const presentation = authority.stagePresentation;
  if (!presentation?.eligible) return <LearnerStageFrame {...frame} />;
  const { state } = presentation;
  const snapshot = state.snapshot;
  const pending = !!state.pending;
  const next = !!state.outcome?.advance;
  const ready = snapshot ? !!stageDraftEvidence(snapshot.workspace, state.draft) && !state.interactions.length : false;
  const context = { state, updateDraft: presentation.updateDraft, submit: presentation.submit, dispatch: presentation.dispatch };
  const coach = extensions.coach?.(context);
  return <LearnerStageFrame {...frame} slots={{ ...frame.slots,
    prompt: snapshot?.prompt.map((cue) => cue.text).join(" ") ?? frame.slots.prompt,
    coach: pending || state.interactions.length || !(frame.slots.coach || coach) ? null : <>{frame.slots.coach}{coach}</>,
    actions: <><div className={styles.tools}>{frame.slots.actions}</div><StageAction actionId="stage-submit" label={next ? tf("next") : t("submit")} primary busy={pending} disabled={!next && (!ready || !authority.online)} minimumTarget={frame.preferences.band === "early" ? Math.max(64, frame.minimumTarget ?? 0) : frame.minimumTarget} onPress={next ? presentation.next : presentation.submit}>{next ? tf("next") : t("submit")}</StageAction>{state.recoveryAvailable && <StageAction actionId="stage-recover" label={t("recover")} onPress={presentation.recover}>{t("recover")}</StageAction>}</>,
  }} />;
}
