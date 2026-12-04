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
import type { SetupStageId } from "@/lib/onboarding/setup-roster";
import type { OwnObligations } from "@/lib/journey/setup-checklist";
import { useTranslations } from "next-intl";
import type { AdaptiveOnboardingProjectionV1 } from "@/lib/api/onboarding-projection";
import {
  buildSetupChecklist,
  resumeItemFor,
  splitOptionalItems,
  type ChecklistAction,
  type ChecklistItem,
} from "@/lib/journey/setup-checklist";
import { checklistActionHref } from "@/lib/journey/routes";
import { StageStepper } from "./StageStepper";
import { JourneyProgressBar } from "./JourneyProgressBar";
import { ChecklistGroup } from "./Checklist";
import { guardianConsentHref } from "@/lib/readiness/model";
import { GateCard } from "./GateCard";
import { PrivacyCard } from "./PrivacyCard";
import { SyncBanner } from "./Feedback";
import { cn } from "@/lib/cn";
import { HomePrimaryAction } from "@/components/home/HomePrimaryAction";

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
  /**
   * The signed-in adult's own obligations from the canonical next action.
   * When present it decides which rows read "your" and offer Start / Resume.
   */
  ownObligations?: OwnObligations | null;
}

export function SetupHomeStation({
  projection,
  learnerName,
  selfUserId = null,
  ownObligations = null,
  syncPending = false,
  onRetrySync,
  onNavigate,
  className,
}: SetupHomeStationProps) {
  const t = useTranslations("parent.journey");
  const later = useTranslations("firstLessonSetup");
  const checklist = React.useMemo(
    () => buildSetupChecklist(projection, selfUserId, ownObligations),
    [projection, selfUserId, ownObligations],
  );
  const resume = resumeItemFor(checklist);
  const optional = splitOptionalItems(checklist);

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
        <HomePrimaryAction onClick={() => go(resume.actions[0], resume)}>
          {t(`checklist.actions.${resume.actions[0]}`)}
        </HomePrimaryAction>
      ) : null}

      {syncPending ? <SyncBanner onRetry={onRetrySync} /> : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          <ChecklistGroup group="required" items={checklist.required} learnerName={learnerName} onAction={go} />
          {/* Unsent invitations (an empty care team) are shown openly, not
              folded into "later": a family that has invited nobody still
              sees the way to invite a second parent, teacher, therapist or
              caregiver. They stay optional; the gate does not wait on them. */}
          <ChecklistGroup
            group="optional"
            headingId="journey-group-optional-invite"
            items={optional.invite}
            learnerName={learnerName}
            onAction={go}
          />
          <ChecklistGroup group="complete" items={checklist.complete} learnerName={learnerName} onAction={go} />

          <GateCard
            locked={checklist.gate.locked}
            waitingOn={checklist.gate.waitingOn}
            blockers={checklist.gate.blockers}
            learnerName={learnerName}
            onFocusBlocker={focusRow}
            consentHref={guardianConsentHref(checklist.learnerId, learnerName)}
            onSeeWhatsLeft={() => onNavigate(`/parent/learners/${encodeURIComponent(checklist.learnerId)}/readiness`)}
            onProceed={() =>
              onNavigate(
                `/onboarding/baseline-adaptive?learnerId=${encodeURIComponent(checklist.learnerId)}&name=${encodeURIComponent(learnerName)}`,
              )
            }
          />
          {optional.later.length > 0 && <details>
            <summary className="min-h-11 cursor-pointer font-semibold">{later("later")}</summary>
            <ChecklistGroup group="optional" items={optional.later} learnerName={learnerName} onAction={go} />
          </details>}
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

const secondaryActionClass =
  "inline-flex min-h-12 w-full items-center justify-center rounded-action border border-subtle bg-card px-5 text-sm font-bold text-journey-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 min-[480px]:w-auto";

export interface SetupHomeChild {
  id: string;
  name: string;
  /** The child's canonical stage from the roster, when it is known (see lib/onboarding/setup-roster). */
  stage?: SetupStageId;
  setupComplete?: boolean;
}

/** Roster stage id -> the stage label the stepper already uses. */
const STAGE_LABEL_KEY: Readonly<Record<string, string>> = {
  add_learner: "addLearner",
  parent_assessment: "parentAssessment",
  contributors: "contributors",
  official_record: "officialRecord",
  baseline: "baseline",
  profile_review: "profileReview",
  brain_approval: "brainApproval",
};

/**
 * Roster child picker. With no target on the link the parent chooses — even a
 * single child is offered, never silently picked — and every child keeps
 * their own server progress.
 */
export function SetupHomeChildSelector({
  learners,
  onChoose,
  onAddLearner,
}: {
  learners: SetupHomeChild[];
  onChoose: (child: SetupHomeChild) => void;
  onAddLearner: () => void;
}) {
  const t = useTranslations("parent.journey.states");
  return (
    <section className="rounded-card border border-subtle bg-card p-6" data-station-state="choose" aria-labelledby="setup-choose-title">
      <h2 id="setup-choose-title" className="font-display text-xl font-bold text-journey-ink">{t("chooseTitle")}</h2>
      <p className="mt-2 max-w-prose text-sm text-muted">{t("chooseBody")}</p>
      <SetupHomeChildList learners={learners} onChoose={onChoose} />
      <button type="button" onClick={onAddLearner} className={cn(secondaryActionClass, "mt-4")} data-testid="setup-add-another">
        {t("addAnother")}
      </button>
    </section>
  );
}

function SetupHomeChildList({ learners, onChoose }: { learners: SetupHomeChild[]; onChoose: (child: SetupHomeChild) => void }) {
  const t = useTranslations("parent.journey.states");
  const tj = useTranslations("parent.journey");
  return (
    <ul className="mt-4 flex flex-col gap-3" role="list">
      {learners.map((child) => (
        <li key={child.id}>
          <HomePrimaryAction onClick={() => onChoose(child)}>
            <span data-testid="setup-choose-child" data-learner-id={child.id}>
              {t("chooseCta", { name: child.name || tj("genericLearner") })}
            </span>
          </HomePrimaryAction>
          {/* Where this child's setup stands, from the roster. Shown only when
              the canonical service answered for this child: an unknown stage
              is never drawn as "not started". */}
          {child.stage && STAGE_LABEL_KEY[child.stage] && typeof child.setupComplete === "boolean" ? (
            <p
              className="mt-1 px-1 text-xs font-bold text-muted"
              data-testid="setup-child-stage"
              data-learner-id={child.id}
              data-stage={child.stage}
              data-setup-complete={child.setupComplete ? "true" : "false"}
            >
              {child.setupComplete
                ? tj("checklist.groups.complete.title")
                : tj(`stages.${STAGE_LABEL_KEY[child.stage]}`)}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** The other children on the roster, so a parent can move between setups without guessing a link. */
export function SetupHomeSiblingSwitcher({
  siblings,
  onChoose,
}: {
  siblings: SetupHomeChild[];
  onChoose: (child: SetupHomeChild) => void;
}) {
  const t = useTranslations("parent.journey.states");
  const tj = useTranslations("parent.journey");
  if (siblings.length === 0) return null;
  return (
    <nav aria-label={t("switchLabel")} className="mb-4 flex flex-wrap items-center gap-2" data-station-state="siblings">
      <span className="text-xs font-bold uppercase tracking-wide text-muted">{t("switchLabel")}</span>
      {siblings.map((child) => (
        <button
          key={child.id}
          type="button"
          onClick={() => onChoose(child)}
          className={cn(secondaryActionClass, "min-h-11 w-auto px-4")}
          data-testid="setup-switch-child"
          data-learner-id={child.id}
        >
          {t("switchTo", { name: child.name || tj("genericLearner") })}
        </button>
      ))}
    </nav>
  );
}

/**
 * The link names a learner who is not on this parent's roster (another
 * family's child, a removed learner, a stale bookmark). Nothing is read or
 * written for that id and no other child is substituted.
 */
export function SetupHomeNotOnRoster({
  learners,
  onChoose,
  onAddLearner,
}: {
  learners: SetupHomeChild[];
  onChoose: (child: SetupHomeChild) => void;
  onAddLearner: () => void;
}) {
  const t = useTranslations("parent.journey.states");
  return (
    <section
      role="alert"
      className="rounded-card border border-journey-status-waiting-border bg-journey-status-waiting-bg p-6"
      data-station-state="not-on-roster"
    >
      <h2 className="font-display text-lg font-bold text-journey-ink">{t("notFoundTitle")}</h2>
      <p className="mt-2 max-w-prose text-sm text-ink-2">
        {learners.length > 0 ? t("notFoundBody") : t("notFoundBodyNoChildren")}
      </p>
      <SetupHomeChildList learners={learners} onChoose={onChoose} />
      <button type="button" onClick={onAddLearner} className={cn(secondaryActionClass, "mt-4")}>
        {t("addAnother")}
      </button>
    </section>
  );
}

/** First visit — no learner yet. An invitation, not an error. */
export function SetupHomeEmpty({ onAddLearner }: { onAddLearner: () => void }) {
  const t = useTranslations("parent.journey.states");
  return (
    <section className="rounded-card border border-subtle bg-card p-6 text-center" data-station-state="empty">
      <h2 className="font-display text-xl font-bold text-journey-ink">{t("emptyTitle")}</h2>
      <p className="mx-auto mt-2 max-w-prose text-sm text-muted">{t("emptyBody")}</p>
      <HomePrimaryAction onClick={onAddLearner} className="mt-4">
        {t("emptyCta")}
      </HomePrimaryAction>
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
      <HomePrimaryAction onClick={onRetry} className="mt-4">
        {t("retry")}
      </HomePrimaryAction>
    </section>
  );
}
