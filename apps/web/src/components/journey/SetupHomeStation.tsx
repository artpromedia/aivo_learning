"use client";

/**
 * Station 1A — the family setup home (design_handoff_family_journey,
 * "01 Family Setup.dc.html", board A).
 *
 * The whole screen is one projection of the canonical onboarding projection:
 * the stepper, the progress bar, the three groups and the baseline gate are
 * all read off a single `buildSetupChecklist(...)` result. There is no local
 * progress arithmetic anywhere in this file, and the gate copies the server's
 * `canStartBaseline` — which is what makes the artboard's promise ("one
 * checklist, one truth — no second progress source") structurally true rather
 * than merely intended.
 *
 * The five distinct non-happy states from the artboard's state strip are all
 * here and all different: loading (skeleton, aria-busy), empty (no learner
 * yet), sync-retry (answers safe, never blocks reading), unavailable (never a
 * blank list), and the blocked gate (an explained card, never a disabled
 * Continue).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { AdaptiveOnboardingProjectionV1 } from "@/lib/api/onboarding-projection";
import { buildSetupChecklist, resumeItemFor, type ChecklistAction, type ChecklistItem } from "@/lib/journey/setup-checklist";
import { checklistActionHref } from "@/lib/journey/routes";
import { StageStepper } from "./StageStepper";
import { JourneyProgressBar } from "./JourneyProgressBar";
import { ChecklistGroup } from "./Checklist";
import { GateCard } from "./GateCard";
import { PrivacyCard } from "./PrivacyCard";
import { SyncBanner } from "./Feedback";
import { cn } from "@/lib/cn";

export interface SetupHomeStationProps {
  projection: AdaptiveOnboardingProjectionV1;
  learnerName: string;
  /** Signed-in adult, so their own rows read "Resume" not "Waiting on them". */
  selfUserId?: string | null;
  /** Answers queued on this device that have not reached AIVO yet. */
  syncPending?: boolean;
  onRetrySync?: () => void;
  onNavigate: (href: string) => void;
  className?: string;
}

export function SetupHomeStation({
  projection,
  learnerName,
  selfUserId = null,
  syncPending = false,
  onRetrySync,
  onNavigate,
  className,
}: SetupHomeStationProps) {
  const t = useTranslations("parent.journey");
  const checklist = React.useMemo(
    () => buildSetupChecklist(projection, selfUserId),
    [projection, selfUserId],
  );
  const resume = resumeItemFor(checklist);

  const go = React.useCallback(
    (action: ChecklistAction, item: ChecklistItem) => {
      const href = checklistActionHref(action, item, checklist.learnerId, learnerName);
      if (href) onNavigate(href);
    },
    [checklist.learnerId, learnerName, onNavigate],
  );

  const focusRow = React.useCallback((itemId: string) => {
    const node = document.querySelector<HTMLElement>(`[data-checklist-item="${CSS.escape(itemId)}"] button`);
    node?.focus();
    node?.scrollIntoView({ block: "center", behavior: "auto" });
  }, []);

  return (
    <div className={cn("flex flex-col gap-5", className)} data-station="setup-home">
      <StageStepper
        stages={checklist.stages}
        currentStageId={projection.currentStage}
        onSelect={(stageId) => {
          const row = [...checklist.required, ...checklist.optional].find((i) => i.id === `stage:${stageId}`);
          if (row) focusRow(row.id);
        }}
      />

      <JourneyProgressBar complete={checklist.progress.complete} total={checklist.progress.total} />

      {/* The resume CTA mirrors the top-most actionable required row — the same
          row the family would tap in the list, never a second opinion. */}
      {resume ? (
        <button
          type="button"
          onClick={() => go(resume.actions[0], resume)}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-pill bg-gradient-primary px-5 text-sm font-extrabold text-ink-inverse shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:w-auto"
        >
          {t(`checklist.actions.${resume.actions[0]}`)}
          <span aria-hidden>→</span>
        </button>
      ) : null}

      {syncPending ? <SyncBanner onRetry={onRetrySync} /> : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          <ChecklistGroup group="required" items={checklist.required} learnerName={learnerName} onAction={go} />
          <ChecklistGroup group="optional" items={checklist.optional} learnerName={learnerName} onAction={go} />
          <ChecklistGroup group="complete" items={checklist.complete} learnerName={learnerName} onAction={go} />

          <GateCard
            locked={checklist.gate.locked}
            waitingOn={checklist.gate.waitingOn}
            blockers={checklist.gate.blockers}
            learnerName={learnerName}
            onFocusBlocker={focusRow}
            onSeeWhatsLeft={() => onNavigate(`/parent/learners/${encodeURIComponent(checklist.learnerId)}/readiness`)}
            onProceed={() =>
              onNavigate(
                `/onboarding/baseline-adaptive?learnerId=${encodeURIComponent(checklist.learnerId)}&name=${encodeURIComponent(learnerName)}`,
              )
            }
          />
        </div>

        <div className="flex flex-col gap-4">
          <PrivacyCard learnerName={learnerName} onReadPromise={() => onNavigate("/parent/privacy")} />
        </div>
      </div>
    </div>
  );
}

/** Loading — a skeleton that reserves the layout, announced as busy. */
export function SetupHomeSkeleton({ learnerName }: { learnerName: string }) {
  const t = useTranslations("parent.journey");
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      aria-label={t("states.loading", { name: learnerName })}
      className="flex flex-col gap-4"
      data-station-state="loading"
    >
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="h-24 animate-shimmer rounded-card border border-subtle bg-surface motion-reduce:animate-none"
        />
      ))}
    </div>
  );
}

/** First visit — no learner yet. An invitation, not an error. */
export function SetupHomeEmpty({ onAddLearner }: { onAddLearner: () => void }) {
  const t = useTranslations("parent.journey.states");
  return (
    <section className="rounded-card border border-subtle bg-card p-6 text-center" data-station-state="empty">
      <h2 className="font-display text-xl font-bold text-journey-ink">{t("emptyTitle")}</h2>
      <p className="mx-auto mt-2 max-w-prose text-sm text-muted">{t("emptyBody")}</p>
      <button
        type="button"
        onClick={onAddLearner}
        className="mt-4 inline-flex min-h-[48px] items-center rounded-pill bg-gradient-primary px-5 text-sm font-extrabold text-ink-inverse shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {t("emptyCta")}
      </button>
    </section>
  );
}

/**
 * Service unavailable — never a blank list, never a fabricated checklist.
 * Says whose fault it is and that nothing was lost, and offers the retry.
 */
export function SetupHomeUnavailable({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("parent.journey.states");
  return (
    <section
      role="alert"
      className="rounded-card border border-journey-status-waiting-border bg-journey-status-waiting-bg p-6"
      data-station-state="unavailable"
    >
      <h2 className="font-display text-lg font-bold text-journey-ink">{t("unavailableTitle")}</h2>
      <p className="mt-2 max-w-prose text-sm text-ink-2">{t("unavailableBody")}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex min-h-[44px] items-center rounded-pill border border-default bg-card px-4 text-sm font-extrabold text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {t("retry")}
      </button>
    </section>
  );
}
