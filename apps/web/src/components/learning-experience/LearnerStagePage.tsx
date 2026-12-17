"use client";

import type * as React from "react";
import {
  Brush,
  Camera,
  HandHelping,
  LayoutGrid,
  ListChecks,
  Mic,
  PenLine,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import type { ProjectResponseMethod } from "@aivo/aivo-intelligence-contracts";
import styles from "./LearnerStagePage.module.css";

/**
 * The learner Stage surface for the projects, project workspace and voice
 * pages (design sweep P7): the Stage tokens through `data-learner-stage`, and
 * the 64 px control floor from LearnerStagePage.module.css. Loading, offline
 * and unavailable states render inside it too, so no state falls back to the
 * adult look.
 */
export function LearnerStagePage({ children, testId, labelledBy }: { children: React.ReactNode; testId?: string; labelledBy?: string }) {
  return (
    <main data-learner-stage="" data-theme="light" className={styles.root} data-testid={testId} aria-labelledby={labelledBy}>
      {children}
    </main>
  );
}

/** One icon per response method; typed over the contract so a new method fails to compile. */
export const RESPONSE_METHOD_ICONS: Readonly<Record<ProjectResponseMethod, LucideIcon>> = {
  writing: PenLine,
  drawing: Brush,
  diagram: Workflow,
  audio: Mic,
  photo_of_physical_work: Camera,
  selection: ListChecks,
  aac: LayoutGrid,
  scribed: HandHelping,
};

export { styles as stageStyles };
