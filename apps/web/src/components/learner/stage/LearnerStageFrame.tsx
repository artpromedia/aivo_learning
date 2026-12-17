"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { FrameMode, FrameProps } from "../../../../../../packages/stage-ui/src/learner-stage-types";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import styles from "./LearnerStageFrame.module.css";
import { StageLayoutContext } from "./StageLayoutContext";

export function LearnerStageFrame({ slots, preferences, onEvent, minimumTarget = 0 }: FrameProps<React.ReactNode> & { minimumTarget?: number }) {
  const tc = useTranslations("common.actions");
  const ref = React.useRef<HTMLElement>(null);
  const coachRef = React.useRef<HTMLElement>(null);
  const helpJumpRef = React.useRef<HTMLButtonElement>(null);
  const setStageOnly = React.useContext(StageLayoutContext);
  React.useEffect(() => {
    setStageOnly(true);
    const rootOverflow = document.documentElement.style.overflow;
    const bodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = rootOverflow;
      document.body.style.overflow = bodyOverflow;
      setStageOnly(false);
    };
  }, [setStageOnly]);
  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let previous: FrameMode | undefined;
    const update = () => {
      const viewport = window.visualViewport;
      element.style.setProperty("--stage-viewport", `${viewport?.height ?? window.innerHeight}px`);
      const mode: FrameMode = element.clientWidth >= T.geometry.wide && element.clientHeight >= T.geometry.tall
        ? "landscape" : element.clientWidth <= 320 || element.clientHeight < 400 ? "reflow" : "stacked";
      element.dataset.mode = mode;
      if (mode !== previous) onEvent({ type: "LOCAL_LAYOUT_CHANGED", mode });
      previous = mode;
    };
    const observer = new ResizeObserver(update);
    observer.observe(element);
    window.visualViewport?.addEventListener("resize", update);
    update();
    return () => { observer.disconnect(); window.visualViewport?.removeEventListener("resize", update); };
  }, [onEvent]);
  const jumpToCoach = () => {
    const coach = coachRef.current;
    if (coach) {
      coach.scrollIntoView?.({ behavior: preferences.reducedMotion || preferences.quiet ? "auto" : "smooth", block: "start" });
      coach.focus();
    } else {
      onEvent({ type: "HELP_REQUESTED", actionId: "stage-jump-help" });
    }
  };
  return (
    <section ref={ref} data-learner-stage data-theme={preferences.theme} data-band={preferences.band}
      data-quiet={preferences.quiet} data-reduced-motion={preferences.reducedMotion}
      dir={preferences.dir} className={styles.frame} aria-labelledby="learner-stage-prompt"
      style={{ "--stage-access-target": `${minimumTarget}px`, "--stage-workspace": `${T.geometry.workspacePercent}fr`, "--stage-coach": `${T.geometry.coachPercent}fr` } as React.CSSProperties}>
      <header className={styles.header}>
        <div className={styles.headerStart}>
          <div className={styles.exit}>{slots.exit}</div>
        </div>
        {slots.phaseTrack != null && <div className={styles.headerCenter}>{slots.phaseTrack}</div>}
        <div className={styles.headerEnd}>
          {slots.progress != null && <div className={styles.progress}>{slots.progress}</div>}
          {slots.utilities != null && <div className={styles.utilities}>{slots.utilities}</div>}
          {slots.promptAudio != null && <div className={styles.exit}>{slots.promptAudio}</div>}
        </div>
      </header>
      <div className={styles.stageMain}>
        <div className={styles.promptBanner}>
          {slots.breadcrumb != null && <div className={styles.breadcrumb}>{slots.breadcrumb}</div>}
          <div className={styles.promptRow}>
            <div id="learner-stage-prompt" className={styles.promptHeading}>{slots.prompt}</div>
            {slots.coach != null && (
              <button
                ref={helpJumpRef}
                type="button"
                className={styles.jumpHelp}
                onClick={jumpToCoach}
              >
                {tc("getHelp")}
              </button>
            )}
          </div>
          {slots.instruction != null && <div className={styles.instruction}>{slots.instruction}</div>}
        </div>
        <div className={styles.board}>
          <div className={styles.workspace} tabIndex={0}>{slots.workspace}</div>
          {slots.coach != null && (
            <aside ref={coachRef} className={styles.coach} tabIndex={0}>
              {slots.coach}
            </aside>
          )}
        </div>
      </div>
      <footer className={styles.actions}>{slots.actions}</footer>
    </section>
  );
}
