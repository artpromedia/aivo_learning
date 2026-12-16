import type { IepPresentation } from "@/app/(iep-workspace)/presentation";
import * as React from "react";
import Link from "next/link";
import { isDecisionRuleKind } from "@aivo/iep-contracts";
import { Pill } from "./Pill";
import { DECISION_RULE_LABELS, GOAL_PROGRESS_META } from "./tokens";
import { extractDecisionRuleChoiceRequired } from "@/lib/iep/accommodationMapping";
import type { GoalProgressSnapshotWire } from "@/lib/api/iepCanonical";

/**
 * Worded goal progress. `insufficient_data` renders the amber insufficient
 * panel and NEVER a trend or a numeric 0 (05-states.md truthfulness rule
 * #1/#2, 04-components.md GoalProgressChart rule: "below the
 * data-sufficiency threshold the chart refuses to draw a trend"). This
 * component renders no chart (out of scope — Goal Progress is a separate,
 * unbuilt screen); it is the worded-status card the Learner overview and
 * Agent workspace both need. Independent/supported levels are ALWAYS
 * rendered as separate lines, never merged into one figure.
 */
export function GoalProgressStatusCard({
  statement,
  domain,
  progress,
  learnerId,
  goalId,
  presentation,
}: {
  statement: string;
  domain: string;
  progress: GoalProgressSnapshotWire | null;
  /** When present with `goalId`, renders links to the full Goal Progress and Goal Builder screens. */
  learnerId?: string;
  goalId?: string;
  presentation?: IepPresentation;
}) {
  const words = presentation?.words;
  const meta = progress ? (GOAL_PROGRESS_META[progress.status] ?? GOAL_PROGRESS_META.insufficient_data) : GOAL_PROGRESS_META.insufficient_data;
  const insufficient = !progress || progress.status === "insufficient_data";
  const choiceNeeded = extractDecisionRuleChoiceRequired(progress);

  return (
    <div className="rounded-input border border-default bg-card p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-bold uppercase tracking-wide text-muted">{domain}</div>
          <div className="text-sm font-bold text-ink">{statement}</div>
        </div>
        <Pill visual={words && insufficient ? { ...meta, label: words.insufficient } : meta} />
      </div>

      {choiceNeeded ? (
        <div
          role="alert"
          className="mt-2.5 rounded-md border border-dashed px-3 py-2.5 text-xs font-semibold"
          style={{ color: GOAL_PROGRESS_META.measurement_plan_invalid.text, backgroundColor: GOAL_PROGRESS_META.measurement_plan_invalid.bg, borderColor: `${GOAL_PROGRESS_META.measurement_plan_invalid.text}40` }}
        >
          <p className="font-bold">Choose a canonical decision rule</p>
          <p className="mt-1">
            {progress?.sufficiency ||
              `This plan uses the legacy decision rule "${choiceNeeded.legacyKind}". Choose one of: ${choiceNeeded.options
                .map((opt) => (isDecisionRuleKind(opt) ? DECISION_RULE_LABELS[opt] : opt))
                .join(", ")}.`}
          </p>
        </div>
      ) : insufficient ? (
        <div
          role="note"
          className="mt-2.5 rounded-md border border-dashed px-3 py-2.5 text-xs font-semibold"
          style={{ color: GOAL_PROGRESS_META.insufficient_data.text, backgroundColor: GOAL_PROGRESS_META.insufficient_data.bg, borderColor: `${GOAL_PROGRESS_META.insufficient_data.text}40` }}
        >
          {words ? words.gap : <>Not enough observations yet to compute a trend for this goal. No status is inferred from a
          partial record — this is a data gap, not a score of zero.</>}
          {progress?.sufficiency ? ` ${progress.sufficiency}` : ""}
        </div>
      ) : (
        <div>
        <dl className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
          <div>
            <dt className="font-bold text-muted">{words?.independent ?? "Independent"}</dt>
            <dd className="font-bold text-ink">
              {progress?.currentLevel.independent
                ? `${progress.currentLevel.independent.value} as of ${progress.currentLevel.independent.asOf}`
                : "no independent observations yet"}
            </dd>
          </div>
          <div>
            <dt className="font-bold text-muted">{words?.supported ?? "Supported"}</dt>
            <dd className="font-bold text-ink">
              {progress?.currentLevel.supported
                ? `${progress.currentLevel.supported.value} as of ${progress.currentLevel.supported.asOf}`
                : "no supported observations yet"}
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-muted">{progress?.sufficiency}</p>
        </div>
      )}
      {learnerId && goalId && (
        <div className="mt-2.5 flex flex-wrap gap-3 border-t border-default pt-2">
          <Link
            href={`/learners/${encodeURIComponent(learnerId)}/iep/goals/${encodeURIComponent(goalId)}`}
            className="inline-flex min-h-[24px] items-center rounded-md text-xs font-bold text-ink-2 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {words?.open ?? "View progress"}
          </Link>
          <Link
            href={`/learners/${encodeURIComponent(learnerId)}/iep/goals/${encodeURIComponent(goalId)}/plan`}
            className="inline-flex min-h-[24px] items-center rounded-md text-xs font-bold text-ink-2 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {choiceNeeded ? "Choose a canonical rule" : words?.plan ?? "Measurement plan"}
          </Link>
        </div>
      )}
    </div>
  );
}
