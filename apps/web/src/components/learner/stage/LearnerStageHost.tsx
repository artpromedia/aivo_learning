"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { LearnerStageExtensionSlots } from "@aivo/stage-runtime/learner";
import { LessonShellClient, type LessonShellClientProps } from "../lesson-shell/LessonShellClient";
import type { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { useLearnerStageSession } from "@/lib/lesson-shell/useLearnerStageSession";
import { LearnerStageFrame } from "./LearnerStageFrame";
import { StageAction } from "./StageAction";
import { ExtensionSlots } from "./LearnerStageWorkspace";
import { ScaffoldCoach } from "./ScaffoldCoach";
import styles from "./LearnerStageHost.module.css";

export function LearnerStageHost({ extensions = {}, ...props }: LessonShellClientProps & { extensions?: LearnerStageExtensionSlots<React.ReactNode> }) {
  return <ExtensionSlots.Provider value={extensions}><LessonShellClient {...props} useSession={useLearnerStageSession} StageFrame={LearnerStageHostFrame} /></ExtensionSlots.Provider>;
}
export function LearnerStageHostFrame({ authority, ...frame }: React.ComponentProps<typeof LearnerStageFrame> & { authority: ReturnType<typeof useLessonSession> }) {
  const t = useTranslations("learnerStageRuntime");
  const tf = useTranslations("learnerStage");
  const ts = useTranslations("learnerScaffold");
  const extensions = React.useContext(ExtensionSlots);
  const presentation = authority.stagePresentation;
  if (!presentation?.eligible) return <LearnerStageFrame {...frame} />;
  const { state } = presentation;
  const snapshot = state.snapshot;
  const pending = !!state.pending || !!presentation.returning;
  const next = !!state.outcome?.advance;
  const choice = state.draft?.kind === "selection" ? state.draft.ids[0] : undefined;
  const context = { state, updateDraft: presentation.updateDraft, submit: presentation.submit, dispatch: presentation.dispatch };
  const coach = extensions.coach?.(context);
  const scaffold = !!state.originalView || state.announcementId?.startsWith("original-view:") || state.walkthrough.length > 0 || state.patches.length > 0 || state.checkingVisible || state.support.status === "unavailable" || state.recheckRequired || (state.recoveryAvailable && state.pending?.command.payload.kind === "request-support");
  return <LearnerStageFrame {...frame} slots={{ ...frame.slots,
    prompt: snapshot?.prompt.map((cue) => cue.text).join(" ") ?? frame.slots.prompt,
    coach: scaffold || (!pending && !state.interactions.length && (frame.slots.coach || coach)) ? <>{scaffold && <ScaffoldCoach presentation={presentation} reducedMotion={frame.preferences.reducedMotion} early={frame.preferences.band === "early"} />}{!pending && !state.interactions.length && <>{frame.slots.coach}{coach}</>}</> : null,
    actions: <><div className={styles.tools}>{frame.slots.actions}</div>{snapshot?.allowedActions.includes("help") && <StageAction actionId="stage-help" label={ts("help")} disabled={pending || !authority.online || state.phase === "walkthrough"} onPress={() => presentation.requestSupport()}>{ts("help")}</StageAction>}<StageAction actionId="stage-submit" label={next ? tf("next") : t("submit")} primary busy={pending} disabled={state.phase === "walkthrough" || (!next && (!choice || !authority.online))} minimumTarget={frame.preferences.band === "early" ? Math.max(64, frame.minimumTarget ?? 0) : frame.minimumTarget} onPress={next ? presentation.next : presentation.submit}>{next ? tf("next") : t("submit")}</StageAction>{state.recoveryAvailable && <StageAction actionId="stage-recover" label={t("recover")} onPress={presentation.recover}>{t("recover")}</StageAction>}</>,
  }} />;
}
