import type { ReactNode } from "react";
import styles from "./CloudCoachStrip.module.css";

export type CloudCoachPose =
  | "wave" | "presenting" | "pointing" | "hint" | "reading"
  | "listening" | "break" | "adult" | "well-done" | "quiet";

export interface CloudCoachStripProps {
  subject: string;
  message: string;
  pose: CloudCoachPose;
  /** Localized help group. The lesson owns its actions, availability and ordering. */
  help?: { label: string; controls: ReactNode };
  quiet?: boolean;
  teen?: boolean;
  size?: number;
}

/** Mount below the activity, outside any scaled or pointer-capturing canvas. */
export function CloudCoachStrip({
  subject, message, pose, help, quiet, teen, size = 96,
}: CloudCoachStripProps) {
  const drawing = size <= 48 ? "icon"
    : quiet || pose === "quiet" ? "quiet"
    : teen ? "teen" : pose;
  return (
    <div className={styles.strip} data-stage-coach="">
      <div className={styles.guide}>
        <img src={`/assets/cloud-coach/${drawing}.svg`} alt="" aria-hidden="true" width={size} height={size} />
        <div className={styles.copy}>
          <strong>{subject}</strong>
          <div aria-live="polite" aria-atomic="true">{message}</div>
        </div>
      </div>
      {help && (
        <div className={styles.actions} role="group" aria-label={help.label}>
          {help.controls}
        </div>
      )}
    </div>
  );
}
