"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { canRestoreOriginalView } from "@aivo/stage-runtime/learner";
import type { LearnerStagePresentation } from "@/lib/lesson-shell/useLearnerStageSession";
import { StageAction } from "./StageAction";
import styles from "./ScaffoldCoach.module.css";

export function ScaffoldCoach({ presentation, reducedMotion = false, early = false, onReplay }: { presentation: LearnerStagePresentation; reducedMotion?: boolean; early?: boolean; onReplay?: (cue: { id: string; text: string; lang: string }) => void }) {
  const t = useTranslations("learnerScaffold");
  const { state } = presentation;
  const ref = state.snapshot?.ref;
  const step = state.phase === "walkthrough" ? state.walkthrough[state.walkthroughIndex] : undefined;
  const offered = state.patches[0];
  const announced = React.useRef(new Set<string>());
  const [announcement, setAnnouncement] = React.useState("");
  const [replay, setReplay] = React.useState(0);
  React.useEffect(() => {
    if (!state.activePatch) return;
    presentation.supportTiming?.visible(state.activePatch.patchId);
    if (step && state.walkthroughIndex === 0) presentation.supportTiming?.announced(state.activePatch.patchId);
  }, [state.activePatch, state.walkthroughIndex, step, presentation.supportTiming]);
  React.useEffect(() => {
    const restored = state.announcementId?.startsWith("original-view:");
    if (!state.announcementId || (!state.activePatch && !restored) || announced.current.has(state.announcementId)) return;
    announced.current.add(state.announcementId);
    setAnnouncement(t(restored ? "originalRestored" : "approved"));
    if (restored) document.querySelector<HTMLElement>('[data-focus-anchor="workspace"]')?.focus();
  }, [state.announcementId, state.activePatch, t]);
  const returnToAnswer = () => {
    if (!ref) return;
    presentation.dispatch({ type: "PRACTICE_REQUESTED", ref });
    document.querySelector<HTMLElement>('[data-focus-anchor="workspace"]')?.focus();
  };
  const action = (id: string, key: string, onPress: () => void, disabled = false, primary = false) => <StageAction actionId={`stage-coach-${id}`} label={t(key)} minimumTarget={early ? 64 : 56} onPress={onPress} disabled={disabled} primary={primary}>{t(key)}</StageAction>;
  return <section className={`${styles.panel} ${reducedMotion ? styles.reducedMotion : ""}`} data-testid="scaffold-coach" aria-label={t("title")}>
    <p role="status" aria-live="polite" data-announcement={state.announcementId ?? undefined}>{announcement}</p>
    {state.checkingVisible && !!state.pending && <p role="status">{t("checking")}</p>}
    {presentation.returning && <div><p role="status">{t("checking")}</p>{action("return-retry", "retry", presentation.recover)}</div>}
    {state.support.status === "unavailable" && <p role="status">{t("unavailable")}{state.support.practiceOnly && <> {t("practiceOnly")}</>}</p>}
    {state.recoveryAvailable && state.pending?.command.payload.kind === "request-support" && <>{<p>{t("timeout")}</p>}{action("retry", "retry", presentation.recover)}</>}
    {state.recheckRequired && <p className={styles.heading}>{t("recheck")}</p>}
    {canRestoreOriginalView(state) && ref && action("original", "originalView", () => presentation.dispatch({ type: "ORIGINAL_VIEW_RESTORED", ref }), state.restoreOriginalQueued || !!presentation.returning)}
    {offered && <div><p>{t("parked")}</p><div className={styles.actions}>{action("accept", "useView", () => { if (ref) presentation.dispatch({ type: "REPRESENTATION_ACCEPTED", ref, patchId: offered.patchId }); }, !!state.pending || !!state.interactions.length, true)}{action("keep", "keepAnswer", returnToAnswer, !!state.pending || !!state.interactions.length)}</div></div>}
    {step && ref && <>
      <p className={styles.heading} lang={step.cue.lang} aria-live="polite" aria-atomic="true">{step.cue.text}</p>
      <p>{t("counter", { current: state.walkthroughIndex + 1, total: state.walkthrough.length })}</p>
      {step.model?.kind === "fraction-bars" && <div className={styles.model} data-whole-id={step.model.wholeId}>{step.model.bars.map((bar) => <figure key={bar.id} data-anchor-id={bar.id}>
        <div className={styles.bar} aria-hidden="true">{Array.from({ length: bar.den }, (_, index) => <span key={index} data-shaded={index < bar.fill} />)}</div>
        <figcaption>{bar.label && <span>{bar.label}: </span>}{t("shaded", { fill: bar.fill, den: bar.den })}</figcaption>
      </figure>)}</div>}
      <div className={styles.actions}>
        {action("previous", "previous", () => presentation.dispatch({ type: "WALKTHROUGH_STEP_RETREATED", ref, cueId: step.cue.id }), state.walkthroughIndex === 0)}
        {action("next", "next", () => presentation.dispatch({ type: "WALKTHROUGH_STEP_ADVANCED", ref, cueId: step.cue.id }), state.walkthroughIndex === state.walkthrough.length - 1)}
        {action("replay", "replay", () => { if (onReplay) onReplay(step.cue); else setReplay((value) => value + 1); })}
        {action("return", "return", returnToAnswer, !!state.pending, true)}
      </div>
      <p className={styles.live} aria-live="polite" aria-atomic="true"><span key={`${step.cue.id}:${replay}`}>{replay ? step.cue.text : ""}</span></p>
    </>}
  </section>;
}
