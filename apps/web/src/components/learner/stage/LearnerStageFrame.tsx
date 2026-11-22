"use client";

import * as React from "react";
import type { FrameMode, FrameProps } from "../../../../../../packages/stage-ui/src/learner-stage-types";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import styles from "./LearnerStageFrame.module.css";
import { StageLayoutContext } from "./StageLayoutContext";

export function LearnerStageFrame({ slots, preferences, onEvent, minimumTarget = 0 }: FrameProps<React.ReactNode> & { minimumTarget?: number }) {
  const ref = React.useRef<HTMLElement>(null);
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
  return (
    <section ref={ref} data-learner-stage data-theme={preferences.theme} data-band={preferences.band}
      data-quiet={preferences.quiet} data-reduced-motion={preferences.reducedMotion}
      dir={preferences.dir} className={styles.frame} aria-labelledby="learner-stage-prompt"
      style={{ "--stage-access-target": `${minimumTarget}px`, "--stage-workspace": `${T.geometry.workspacePercent}fr`, "--stage-coach": `${T.geometry.coachPercent}fr` } as React.CSSProperties}>
      <header className={styles.header}>
        <div className={styles.headerStart}>
          <div className={styles.exit}>{slots.exit}</div>
          {slots.promptAudio != null && <div className={styles.exit}>{slots.promptAudio}</div>}
        </div>
        <details className={styles.prompt}>
          <summary id="learner-stage-prompt">{slots.prompt}</summary>
          <div className={styles.fullPrompt} tabIndex={0}>{slots.prompt}</div>
        </details>
        <div className={styles.headerEnd}>
          {slots.progress != null && <div className={styles.progress}>{slots.progress}</div>}
        </div>
      </header>
      <div className={styles.board}>
        <div className={styles.workspace} tabIndex={0}>{slots.workspace}</div>
        {slots.coach != null && <aside className={styles.coach} tabIndex={0}>{slots.coach}</aside>}
      </div>
      <footer className={styles.actions}>{slots.actions}</footer>
    </section>
  );
}
