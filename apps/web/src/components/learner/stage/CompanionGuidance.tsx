"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { LearnerSnapshotV1 } from "@aivo/tutor-surface-protocol";
import { StageAction } from "./StageAction";
import styles from "./StageAudioControls.module.css";

/**
 * Companion guidance in the reserved coach slot: one short line plus explicit Repeat / Show me / Break,
 * each offered only when the served activity allows it. It never waits on tutor chat and never covers
 * the prompt, model or answer controls.
 */
export function CompanionGuidance({ text, allowedActions, onRepeat, onShow, onBreak, minimumTarget, status }: {
  text: string; allowedActions: LearnerSnapshotV1["allowedActions"]; onRepeat?: () => void; onShow?: () => void; onBreak?: () => void; minimumTarget?: number; status?: React.ReactNode;
}) {
  const t = useTranslations("stageAudio");
  return <section className={styles.companion} data-testid="companion-guidance" aria-label={t("companion")}>
    <p key={text} className={styles.guidance}>{text}</p>
    <div className={styles.companionActions}>
      {onRepeat && allowedActions.includes("replay") && <StageAction actionId="companion-repeat" label={t("repeat")} minimumTarget={minimumTarget} onPress={onRepeat}>{t("repeat")}</StageAction>}
      {onShow && allowedActions.includes("help") && <StageAction actionId="companion-show" label={t("show")} minimumTarget={minimumTarget} onPress={onShow}>{t("show")}</StageAction>}
      {onBreak && allowedActions.includes("break") && <StageAction actionId="companion-break" label={t("break")} minimumTarget={minimumTarget} onPress={onBreak}>{t("break")}</StageAction>}
    </div>
    {status}
  </section>;
}
