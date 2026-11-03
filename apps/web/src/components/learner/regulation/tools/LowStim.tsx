"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { ToolPanel } from "./ToolPanel";

/**
 * Low-stimulation mode (design handoff D5, board 3b: "Dim everything").
 *
 * One switch. It swaps the Calm Space ground to the --lowstim-page token and
 * stops the decorative movement inside it. The hub owns the state, because
 * the same switch is also the chip in the header, and two controls that
 * disagree about whether the room is dim would be worse than one.
 *
 * The copy states exactly what the switch reaches: this screen. It does not
 * claim to change the lesson, the device, or a saved preference, because it
 * does none of those. The place to change how every screen looks is My
 * Learning Setup, and this panel says so instead of implying it happened here.
 */
export interface LowStimProps {
  lowStim: boolean;
  onToggle: () => void;
  onDone: () => void;
}

export function LowStim({ lowStim, onToggle, onDone }: LowStimProps) {
  const t = useTranslations("learner.calm");
  return (
    <ToolPanel title={t("lowStim.title")} emoji={<LearnerUiIcon name="moon" />} doneLabel={t("done")} onDone={onDone}>
      <p className="mx-auto max-w-[420px] text-base font-semibold text-muted">
        {t("lowStim.body")}
      </p>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={lowStim}
        data-testid="lowstim-panel-toggle"
        className="mt-5 inline-flex min-h-[56px] items-center justify-center gap-2.5 rounded-2xl border-2 border-subtle bg-white px-8 py-3 font-heading text-lg font-semibold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <LearnerUiIcon name="moon" className="size-4" />
        {lowStim ? t("lowStim.on") : t("lowStim.off")}
      </button>
      <p className="mx-auto mt-4 max-w-[420px] text-sm font-bold text-muted-faint">
        {t("lowStim.scope")}
      </p>
    </ToolPanel>
  );
}
