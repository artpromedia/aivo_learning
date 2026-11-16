"use client";

import * as React from "react";
import { ArrowRight, Volume2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import type { LearnerAction, LearnerOutcome } from "@/lib/lesson-shell/learnerOutcome";
import { cn } from "@/lib/cn";

export interface LearnerNextStepProps {
  outcome: LearnerOutcome;
  availableActions: readonly LearnerAction[];
  onAction: (action: LearnerAction) => void;
  onReadAloud?: (text: string) => void;
}

export function LearnerNextStep({ outcome, availableActions, onAction, onReadAloud }: LearnerNextStepProps) {
  const t = useTranslations();
  const headingId = React.useId();
  const young = outcome.register === "prek" || outcome.register === "k2";
  const message = t(outcome.learner.messageKey, outcome.learner.values);
  const target = cn("motion-reduce:transform-none motion-reduce:transition-none", young && "min-h-16 min-w-16");
  const targetStyle = young ? { minHeight: 64, minWidth: 64 } : undefined;
  return (
    <section aria-labelledby={headingId} data-testid="learner-next-step" data-register={outcome.register ?? "unknown"} className="rounded-card border border-default bg-card p-4 text-ink">
      <div role="status" aria-live="polite" aria-atomic="true">
        <h2 id={headingId} className={cn("font-heading font-semibold", young ? "text-xl" : "text-base")}>
          {young && <ArrowRight className="me-2 inline size-6" aria-hidden="true" />}
          {message}
        </h2>
      </div>
      <div className="mt-3 flex flex-wrap gap-3">
        {[outcome.learner.primary, outcome.learner.secondary].map((item, index) => item && availableActions.includes(item.action) ? (
          <Button key={item.action} type="button" variant={index === 0 && outcome.register !== "g912" ? "primary" : "secondary"} className={target} style={targetStyle} onClick={() => onAction(item.action)}>
            {t(item.labelKey)}
          </Button>
        ) : null)}
        {onReadAloud && (
          <Button type="button" variant="secondary" className={target} style={targetStyle} onClick={() => onReadAloud(message)} leftIcon={<Volume2 className="size-5" aria-hidden="true" />}>
            {t("learnerOutcome.hearIt")}
          </Button>
        )}
      </div>
    </section>
  );
}
