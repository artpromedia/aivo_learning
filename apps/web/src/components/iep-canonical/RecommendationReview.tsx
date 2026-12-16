"use client";

/**
 * Recommendation Review — design_handoff_iep_agent
 * `01-information-architecture.md` `/learners/:learnerId/iep/recommendations/:id`.
 *
 * Current-vs-proposed diff renders EXACT `from` values carried on each typed
 * patch (`@aivo/iep-contracts` `IepPatch` — never a re-derived guess), with
 * strikethrough + "current"/"proposed" labels per field
 * (04-components.md `CurrentVsProposedDiff`). The full outstanding
 * `requiredChain` (server-computed — `withChain`, recommendations.ts) is
 * always visible before a decision is offered, per 05-states.md rule #6.
 * A stale-base 409 (`code: "stale_base"`) is surfaced with rebase guidance,
 * never retried silently.
 *
 * GL-F12 (design pack D06): the "modified" outcome used to open a monospace
 * textarea containing `JSON.stringify(patches, null, 2)`, labelled "Modified
 * patches (JSON array of typed patches)". A case manager changing a legally
 * binding plan for a child had to hand-edit patch syntax, and `JSON.parse`
 * was the only guard — so a typo'd key, a string where a number belonged, or
 * a dropped `from` binding parsed fine and went to the server; anyone not
 * fluent in the schema could not use the outcome at all. It is now the typed
 * field editor in ./PatchFieldEditor.tsx, with the canonical IepPatch
 * serialized behind the interface and validated against the canonical Zod
 * schema before submission. An unrecognized patch kind gets a read-only
 * plain-language summary — D06: "never raw editable JSON".
 */
import * as React from "react";
import { AiMarker } from "@/components/adult-workspace/patterns/Proposal";
import type copy from "./proposal-copy.json";
import styles from "./ProposalReview.module.css";
import { LessonPracticeCard } from "./LessonPracticeCard";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { IepPatch } from "@aivo/iep-contracts";
import {
  decideRecommendation,
  getGoal,
  getGoalProgress,
  getRecommendation,
  isCanonicalNotEnabled,
  listGoalObservations,
  listLearnerPlans,
  listPlanVersions,
  type CanonicalVersionSummaryWire,
  type GoalDetailWire,
  type GoalProgressSnapshotWire,
  type ObservationWire,
  type RecommendationDetailWire,
  type RequiredChainEntryWire,
} from "@/lib/api/iepCanonical";
import { useLearnerNames } from "@/lib/api/useLearnerNames";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { FormErrorBanner } from "@/components/states/FieldError";
import { NotEnabledState } from "./NotEnabledState";
import { EvidencePreview } from "./EvidencePreview";
import { Pill } from "./Pill";
import { VersionBanner } from "./VersionBanner";
import { PatchFieldEditor } from "./PatchFieldEditor";
import { editorSpecFor, humanizeKind, validateFields, type FieldProblem } from "./patch-editors";
import {
  AGENT_STATE_META,
  CHAIN_STEP_LABELS,
  CONFLICTING_META,
  GOAL_PROGRESS_META,
  PATCH_KIND_LABELS,
} from "./tokens";

/**
 * Human labels for the canonical EvidenceRef kinds, so a citation reads as a
 * kind of document rather than a store name. The ids themselves are opaque
 * UUIDs and were previously rendered in monospace beside them, which gave a
 * reviewer nothing they could act on.
 */
const EVIDENCE_KIND_LABELS: Record<string, string> = {
  evidence_snapshot_item: "Evidence snapshot",
  goal_observation: "Goal observation",
  assessment: "Assessment",
  progress_report: "Progress report",
  service_delivery: "Service delivery record",
  meeting_record: "Meeting record",
  parent_input: "Parent input",
  learner_input: "Learner input",
  team_observation: "Team observation",
  source_document_extract: "Source document extract",
  brain_profile_revision: "Learning profile revision",
  curriculum_objective: "Curriculum objective",
};

function fmt(v: unknown): string {
  if (v === undefined || v === null) return "(none)";
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (typeof v === "number") return String(v);
  return JSON.stringify(v);
}

interface DiffRow {
  field: string;
  current: string;
  proposed: string;
}

/**
 * Every row's "current" value comes ONLY from the patch's own `from` field
 * (the exact base-version binding) or is explicitly labeled "(none — new
 * record)" for additive kinds. Never re-derived, never guessed.
 */
function patchToDiff(patch: IepPatch): { label: string; rows: DiffRow[]; reason?: string } {
  const label = PATCH_KIND_LABELS[patch.kind] ?? patch.kind;
  switch (patch.kind) {
    case "update_goal_target":
      return { label, rows: [{ field: "Target statement", current: fmt(patch.from.targetStatement), proposed: fmt(patch.to.targetStatement) }] };
    case "update_goal_statement":
      return { label, rows: [{ field: "Statement", current: fmt(patch.from.statement), proposed: fmt(patch.to.statement) }] };
    case "add_goal":
      return { label, rows: [{ field: "Statement", current: "(none — new goal)", proposed: fmt(patch.goal.statement) }] };
    case "retire_goal":
      return { label, rows: [{ field: "Statement", current: fmt(patch.from.statement), proposed: "(retired)" }], reason: patch.reason };
    case "update_measurement_plan":
      return {
        label,
        rows: [
          { field: "Plan version", current: `v${patch.from.planVersion}`, proposed: `v${patch.from.planVersion + 1} (new)` },
          { field: "Metric / unit", current: "(unchanged fields carry over from the current plan)", proposed: `${patch.to.metricType} / ${patch.to.unit}` },
          { field: "Decision rule", current: "(unchanged fields carry over from the current plan)", proposed: patch.to.decisionRule.kind },
        ],
      };
    case "update_present_level":
      return { label, rows: [{ field: "Narrative", current: fmt(patch.from.narrative), proposed: fmt(patch.to.narrative) }] };
    case "add_accommodation":
      return { label, rows: [{ field: "Name", current: "(none — new accommodation)", proposed: fmt(patch.accommodation.name) }] };
    case "remove_accommodation":
      return { label, rows: [{ field: "Name", current: fmt(patch.from.name), proposed: "(removed)" }], reason: patch.reason };
    case "update_accommodation":
      return {
        label,
        rows: [
          { field: "Name", current: fmt(patch.from.name), proposed: fmt(patch.to.name) },
          { field: "Description", current: fmt(patch.from.description), proposed: fmt(patch.to.description) },
        ],
      };
    case "add_modification":
      return { label, rows: [{ field: "Name", current: "(none — new modification)", proposed: fmt(patch.modification.name) }] };
    case "remove_modification":
      return { label, rows: [{ field: "Name", current: fmt(patch.from.name), proposed: "(removed)" }], reason: patch.reason };
    case "add_supplementary_aid":
      return { label, rows: [{ field: "Name", current: "(none — new supplementary aid)", proposed: fmt(patch.supplementaryAid.name) }] };
    case "remove_supplementary_aid":
      return { label, rows: [{ field: "Name", current: fmt(patch.from.name), proposed: "(removed)" }], reason: patch.reason };
    case "add_assistive_technology":
      return { label, rows: [{ field: "Device", current: "(none — new device)", proposed: fmt(patch.assistiveTechnology.device) }] };
    case "remove_assistive_technology":
      return { label, rows: [{ field: "Device", current: fmt(patch.from.device), proposed: "(removed)" }], reason: patch.reason };
    case "update_service_prescription":
      return {
        label,
        rows: [
          { field: "Frequency", current: fmt(patch.from.frequency), proposed: fmt(patch.to.frequency) },
          { field: "Session minutes", current: fmt(patch.from.sessionMinutes), proposed: fmt(patch.to.sessionMinutes) },
        ],
      };
    case "add_service_prescription":
      return { label, rows: [{ field: "Service type", current: "(none — new prescription)", proposed: fmt(patch.prescription.serviceType) }] };
    case "end_service_prescription":
      return { label, rows: [{ field: "End date", current: fmt(patch.from.endDate), proposed: fmt(patch.to.endDate) }], reason: patch.reason };
    case "update_assessment_participation":
      return { label, rows: [{ field: "Participation", current: fmt(patch.from.participation), proposed: fmt(patch.to.participation) }] };
    case "update_transition_plan":
      return { label, rows: [{ field: "Postsecondary goals", current: fmt(patch.from.postsecondaryGoals), proposed: fmt(patch.to.postsecondaryGoals) }] };
    case "update_behavior_support":
      return { label, rows: [{ field: "Description", current: fmt(patch.from.description), proposed: fmt(patch.to.description) }] };
    case "update_esy_decision":
      return { label, rows: [{ field: "Eligible", current: fmt(patch.from.eligible), proposed: fmt(patch.to.eligible) }] };
    case "update_transportation":
      return { label, rows: [{ field: "Required", current: fmt(patch.from.required), proposed: fmt(patch.to.required) }] };
    case "set_effective_start":
      return { label, rows: [{ field: "Takes effect", current: fmt(patch.from.effectiveStart), proposed: fmt(patch.to.effectiveStart) }] };
    default:
      // GL-F12 / D06: "Unknown patch types get a safe read-only summary —
      // never raw editable JSON." This printed JSON.stringify(patch) into the
      // diff table, so a reviewer met storage syntax for exactly the change
      // they understood least. The row now says plainly that this build
      // cannot display the change, and PatchFieldEditor refuses to edit it.
      // `patch` narrows to `never` here because the switch covers the union
      // this build was compiled against. The branch is still reachable at
      // RUNTIME: the server may send a kind added after this client shipped,
      // which is exactly D06's "service-minutes-split" scenario.
      return {
        label,
        rows: [
          {
            field: "This change",
            current: "(not shown — this build does not recognize this change type)",
            proposed: `A newer change type ("${(patch as { kind: string }).kind}"). It can be read and decided as written, but not displayed field by field here.`,
          },
        ],
      };
  }
}

type ProposalWords = typeof copy.en;

function PatchDiffCard({ patch, index, words }: { patch: IepPatch; index: number; words?: ProposalWords }) {
  const { label, rows, reason } = patchToDiff(patch);
  return (
    <div className="rounded-input border border-default bg-card p-3.5">
      <h3 className="text-sm font-bold text-ink">
        {index + 1}. {label}
      </h3>
      <table className="mt-2 w-full text-left text-xs">
        <caption className="sr-only">{words ? words.changes : "Current versus proposed values for"} {label}</caption>
        <thead className="text-xs font-bold uppercase tracking-wide text-muted">
          <tr>
            <th className="py-1 pr-3">{words?.field ?? "Field"}</th>
            <th className="py-1 pr-3">{words?.current ?? "Current"}</th>
            <th className="py-1">{words?.proposed ?? "Proposed"}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-default align-top">
              <th scope="row" className="py-1.5 pr-3 font-bold text-ink-2">
                {r.field}
              </th>
              <td className="py-1.5 pr-3">
                <span className="text-muted line-through decoration-2">{r.current}</span>
                <span className="ml-1.5 text-xs font-bold uppercase text-muted">{words?.current ?? "current"}</span>
              </td>
              <td className="py-1.5">
                <span className="font-bold text-ink">{r.proposed}</span>
                <span className="ml-1.5 text-xs font-bold uppercase text-ink-2">{words?.proposed ?? "proposed"}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {reason && <p className="mt-2 text-xs font-semibold text-muted">Reason: {reason}</p>}
    </div>
  );
}

function ChainStrip({ chain }: { chain: RequiredChainEntryWire[] }) {
  if (chain.length === 0) {
    return <p className="text-xs font-semibold text-muted">No required chain steps (minor, already satisfied).</p>;
  }
  const firstPending = chain.findIndex((c) => !c.satisfied);
  return (
    <ol className="flex flex-col gap-1.5">
      {chain.map((step, i) => {
        const state = step.satisfied ? "done" : i === firstPending ? "current" : "pending";
        const meta =
          state === "done"
            ? { glyph: "✓", tone: "border-journey-status-complete-border bg-journey-status-complete-bg text-journey-status-complete-fg" }
            : state === "current"
              ? { glyph: "◑", tone: "border-journey-status-decision-border bg-journey-status-decision-bg text-journey-status-decision-fg" }
              : { glyph: "◌", tone: "border-journey-status-waiting-border bg-journey-status-waiting-bg text-journey-status-waiting-fg" };
        return (
          <li
            key={step.step}
            className={`flex items-center gap-2.5 rounded-input border px-3 py-2 ${meta.tone}`}
          >
            <span aria-hidden>{meta.glyph}</span>
            <span className="text-xs font-bold">{CHAIN_STEP_LABELS[step.step] ?? step.step}</span>
            <span className="ml-auto text-xs font-bold text-muted">
              {step.satisfied ? `satisfied${step.at ? ` — ${step.at.slice(0, 10)}` : ""}` : "outstanding"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The first goal a typed patch binds to — the trend section's subject. */
export function goalIdFromPatches(patches: IepPatch[]): string | null {
  for (const patch of patches) {
    const goalId = (patch as { goalId?: unknown }).goalId;
    if (typeof goalId === "string" && goalId) return goalId;
  }
  return null;
}

/**
 * Partitions the goal's observations for the supporting-trend display.
 * Assisted (channel `supported`) observations are NEVER part of the
 * independent trend — they render striped and starred beside it (fidelity
 * check 4). Excluded observations belong to neither.
 */
export function splitObservationsForTrend(observations: ObservationWire[]): {
  independent: ObservationWire[];
  assisted: ObservationWire[];
} {
  const included = observations.filter((o) => !o.excludedAt);
  return {
    independent: included.filter((o) => o.channel === "independent"),
    assisted: included.filter((o) => o.channel !== "independent"),
  };
}

const ASSISTED_STRIPE =
  "repeating-linear-gradient(45deg, var(--workspace-series-primary) 0 5px, var(--brand-wash) 5px 10px)";

/**
 * RT D2 screen 4 — the supporting trend behind "why now". Bars are the
 * goal's recent observations at their ORIGINAL observation times:
 * independent solid, partner-assisted striped + starred and excluded from
 * the independent trend; a missing score renders "unknown", NEVER 0.
 * Confidence is the deterministic progress computation's worded status with
 * its real sample count — no separate "confidence" figure exists on the
 * backend and none is invented here.
 */
function TrendSection({
  goal,
  snapshot,
  observations,
}: {
  goal: GoalDetailWire | null;
  snapshot: GoalProgressSnapshotWire | null;
  observations: ObservationWire[];
}) {
  const { independent, assisted } = splitObservationsForTrend(observations);
  const recent = [...independent, ...assisted]
    .sort((a, b) => a.observedAt.localeCompare(b.observedAt))
    .slice(-6);
  const knownValues = recent.map((o) => o.valueRaw).filter((v): v is number => v !== null && Number.isFinite(v));
  const maxValue = knownValues.length > 0 ? Math.max(...knownValues) : 0;
  const independentTrend = snapshot?.trend?.independent ?? null;
  const statusMeta = snapshot ? GOAL_PROGRESS_META[snapshot.status] : undefined;

  const summarySentence =
    recent.length === 0
      ? "No recorded observations back this trend yet."
      : `${recent.length} recent observation${recent.length === 1 ? "" : "s"}: ` +
        recent
          .map(
            (o) =>
              `${o.valueRaw === null ? "unknown (not reported)" : o.valueRaw}${o.channel === "independent" ? "" : ", partner-assisted"}`,
          )
          .join("; ") +
        `. Partner-assisted observations are shown separately and never mixed into the independent trend.`;

  return (
    <section aria-labelledby="trend-heading" className="rounded-input border border-default bg-card p-4">
      <h2 id="trend-heading" className="text-sm font-bold text-ink">
        Supporting trend
      </h2>
      {goal && (
        <p className="mt-1 text-sm text-ink-2">
          <span className="font-bold">Affected goal</span> ({goal.domain}): {goal.statement}
        </p>
      )}
      {recent.length === 0 ? (
        <p className="mt-2 text-xs font-semibold text-muted">
          No observations are recorded for this goal — the trend cannot be shown, and nothing is
          substituted for it.
        </p>
      ) : (
        <>
          <div className="mt-3 flex items-end gap-2.5 px-1" style={{ height: 96 }} role="img" aria-label={summarySentence}>
            {recent.map((o) => {
              const unknown = o.valueRaw === null || !Number.isFinite(o.valueRaw);
              const assistedBar = o.channel !== "independent";
              const height = unknown || maxValue <= 0 ? 0 : Math.max(8, (o.valueRaw! / maxValue) * 80);
              return (
                <div key={o.id} className="flex flex-1 flex-col items-center gap-1" data-observation-channel={o.channel} data-observation-unknown={unknown ? "true" : "false"}>
                  {unknown ? (
                    <div
                      className="flex w-full max-w-[52px] items-center justify-center rounded-t-md border border-dashed border-journey-status-decision-fg text-sm font-bold text-journey-status-decision-fg"
                      style={{ height: 28 }}
                      aria-hidden
                    >
                      ?
                    </div>
                  ) : (
                    <div
                      className="w-full max-w-[52px] rounded-t-md bg-series-primary"
                      style={{ height, backgroundImage: assistedBar ? ASSISTED_STRIPE : undefined }}
                      aria-hidden
                    />
                  )}
                  <span className="text-xs font-bold text-muted">
                    {unknown ? "not reported" : `${o.valueRaw}${assistedBar ? "*" : ""}`}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted">
            <span aria-hidden className="mr-1 inline-block size-2.5 rounded-sm bg-action" />
            Independent&nbsp;&nbsp;
            <span aria-hidden className="mr-1 inline-block size-2.5 rounded-sm" style={{ background: ASSISTED_STRIPE }} />
            * Partner-assisted (shown separately, never mixed into the trend)
          </p>
        </>
      )}
      <p className="mt-2 text-xs font-semibold text-ink-2">
        {statusMeta ? (
          <>
            <Pill visual={statusMeta} className="mr-1.5 align-middle" />
            {independentTrend
              ? `Independent trend from ${independentTrend.observationCount} observation${independentTrend.observationCount === 1 ? "" : "s"}`
              : `${snapshot?.observationCount ?? independent.length} included observation${(snapshot?.observationCount ?? independent.length) === 1 ? "" : "s"}`}
            {snapshot?.sufficiency ? ` — ${snapshot.sufficiency}` : ""}
          </>
        ) : (
          "Progress computation is unavailable for this goal — no confidence figure is shown in its place."
        )}
      </p>
    </section>
  );
}

/**
 * Validate the assembled patches against the CANONICAL schema.
 *
 * Imported lazily: @aivo/iep-contracts/schema pulls in Zod, and the review
 * page should not pay for it until a reviewer actually chooses "modified".
 * A load failure is not treated as validity — it refuses the submission and
 * says so, because "we could not check" is not "this is fine" for a change
 * to a legally binding plan.
 */
async function firstSchemaFailure(
  patches: IepPatch[],
  originals: IepPatch[],
): Promise<string | null> {
  let iepPatchSchema: { safeParse: (v: unknown) => { success: boolean } };
  try {
    ({ iepPatchSchema } = await import("@aivo/iep-contracts/schema"));
  } catch {
    return "The change validator could not be loaded, so this edit cannot be submitted. Reload the page and try again.";
  }
  for (const [index, patch] of patches.entries()) {
    if (iepPatchSchema.safeParse(patch).success) continue;
    const label = PATCH_KIND_LABELS[patch.kind] ?? patch.kind;
    const original = originals[index];
    // Whose problem is it? If the proposal was ALREADY invalid as received,
    // blaming the reviewer's edit would be wrong and would leave them with
    // no way to act on it. Say which it is.
    const wasValidBefore = original ? iepPatchSchema.safeParse(original).success : false;
    return wasValidBefore
      ? `Change ${index + 1} (${label}) is no longer a valid change after your edits. Check the highlighted fields.`
      : `Change ${index + 1} (${label}) did not arrive as a valid change, so it cannot be edited and resubmitted. Defer or reject it and report the recommendation id to support.`;
  }
  return null;
}

export function RecommendationReview({ learnerId, recommendationId, words }: {
  learnerId: string;
  recommendationId: string;
  words?: ProposalWords;
}) {
  const [boot, setBoot] = React.useState<"loading" | "ready" | "not_enabled" | "error">("loading");
  const [bootError, setBootError] = React.useState<string | null>(null);
  const [rec, setRec] = React.useState<RecommendationDetailWire | null>(null);
  const [decidingOutcome, setDecidingOutcome] = React.useState<"approved" | "modified" | "deferred" | "rejected" | null>(null);
  const [reason, setReason] = React.useState("");
  /**
   * The reviewer's working copy of the proposal. `rec.patches` stays the
   * AI's original — the record of what was proposed — and this is what the
   * typed editors mutate.
   */
  const [editedPatches, setEditedPatches] = React.useState<IepPatch[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [decisionError, setDecisionError] = React.useState<string | null>(null);
  const [staleBase, setStaleBase] = React.useState(false);
  const [confirmation, setConfirmation] = React.useState<string | null>(null);
  /** The recommendation's OWN base version row + whether it is still the plan's active version. */
  const [baseVersion, setBaseVersion] = React.useState<CanonicalVersionSummaryWire | null>(null);
  const [activeVersionId, setActiveVersionId] = React.useState<string | null>(null);
  const [goal, setGoal] = React.useState<GoalDetailWire | null>(null);
  const [progressSnapshot, setProgressSnapshot] = React.useState<GoalProgressSnapshotWire | null>(null);
  const [observations, setObservations] = React.useState<ObservationWire[] | null>(null);
  const nameFor = useLearnerNames(React.useMemo(() => [learnerId], [learnerId]));
  const learnerName = nameFor(learnerId);

  const load = React.useCallback(() => {
    let alive = true;
    setBoot("loading");
    void (async () => {
      const result = await getRecommendation(recommendationId);
      if (!alive) return;
      if (result.status !== "success" || !result.data) {
        if (isCanonicalNotEnabled(result.error)) return setBoot("not_enabled");
        setBootError(result.error?.message ?? "Could not load this recommendation.");
        return setBoot("error");
      }
      const loaded = result.data;
      setRec(loaded);
      setEditedPatches(loaded.patches);
      setStaleBase(false);
      setBoot("ready");

      // Context reads degrade independently and honestly — a failed
      // sub-read leaves its slice empty (rendered as "unavailable"), never
      // a fabricated value.
      const goalId = goalIdFromPatches(loaded.patches);
      const [plansResult, versionsResult, goalResult, progressResult, observationsResult] = await Promise.all([
        listLearnerPlans(learnerId),
        listPlanVersions(loaded.planId),
        goalId ? getGoal(goalId) : Promise.resolve(null),
        goalId ? getGoalProgress(goalId) : Promise.resolve(null),
        goalId ? listGoalObservations(goalId) : Promise.resolve(null),
      ]);
      if (!alive) return;
      const plan =
        plansResult.status === "success" ? (plansResult.data ?? []).find((p) => p.id === loaded.planId) : undefined;
      setActiveVersionId(plan?.activeVersionId ?? null);
      setBaseVersion(
        versionsResult.status === "success"
          ? ((versionsResult.data ?? []).find((v) => v.id === loaded.baseVersionId) ?? null)
          : null,
      );
      setGoal(goalResult && goalResult.status === "success" ? (goalResult.data ?? null) : null);
      setProgressSnapshot(progressResult && progressResult.status === "success" ? (progressResult.data ?? null) : null);
      setObservations(
        observationsResult && observationsResult.status === "success" ? (observationsResult.data ?? null) : null,
      );
    })();
    return () => {
      alive = false;
    };
  }, [recommendationId, learnerId]);

  React.useEffect(() => load(), [load]);

  /**
   * Every per-field problem across the working copy. Computed from the same
   * specs the editors render, so the submit button and the inline messages
   * can never disagree about whether the edit is complete.
   */
  const fieldProblems: FieldProblem[] = React.useMemo(() => {
    const out: FieldProblem[] = [];
    for (const patch of editedPatches) {
      const spec = editorSpecFor(patch);
      if (spec.kind === "fields") out.push(...validateFields(spec, patch));
    }
    return out;
  }, [editedPatches]);

  /** True once the reviewer has changed anything the AI proposed. */
  const hasEdits = React.useMemo(
    () => JSON.stringify(rec?.patches ?? []) !== JSON.stringify(editedPatches),
    [rec?.patches, editedPatches],
  );

  async function submitDecision() {
    if (!decidingOutcome || !reason.trim()) return;
    setDecisionError(null);
    let modifiedPatches: IepPatch[] | undefined;
    if (decidingOutcome === "modified") {
      // Per-field problems first: they point at the control that caused them,
      // which a schema path cannot.
      if (fieldProblems.length > 0) {
        setDecisionError(
          `Fix ${fieldProblems.length} field${fieldProblems.length === 1 ? "" : "s"} before recording this decision.`,
        );
        return;
      }
      // Then the canonical schema, so a patch this UI assembled can never
      // reach the server malformed — the check the JSON textarea never had.
      const invalid = await firstSchemaFailure(editedPatches, rec?.patches ?? []);
      if (invalid) {
        setDecisionError(invalid);
        return;
      }
      modifiedPatches = editedPatches;
    }
    setBusy(true);
    const result = await decideRecommendation(recommendationId, { outcome: decidingOutcome, reason: reason.trim(), modifiedPatches });
    setBusy(false);
    if (result.status !== "success" || !result.data) {
      if (result.error?.code === "stale_base") {
        setStaleBase(true);
        setDecisionError(
          "The plan's active version moved since this recommendation was drafted. Reload this recommendation and, if the proposal is still valid, resubmit it against the current version before deciding.",
        );
        return;
      }
      setDecisionError(result.error?.message ?? "Could not record this decision.");
      return;
    }
    setDecidingOutcome(null);
    setReason("");
    setConfirmation(
      `Decision recorded: ${result.data.decision.outcome}.` +
        (result.data.saga ? ` Apply saga ${result.data.saga.state}.` : " The required chain below still shows what remains outstanding."),
    );
    // Server-computed chain re-rendered after decision, per 05-states.md rule #6.
    await load();
  }

  if (boot === "loading") return <div className="p-7"><Loading label="Loading recommendation…" /></div>;
  if (boot === "not_enabled") return <NotEnabledState backHref={`/learners/${learnerId}/iep`} backLabel="Back to IEP overview" />;
  if (boot === "error") {
    return (
      <div className="p-7">
        <ErrorState title="Could not load the recommendation" body={bootError ?? undefined} onRetry={load} />
      </div>
    );
  }
  if (!rec) return null;

  const chainComplete = rec.requiredChain.length > 0 && rec.requiredChain.every((c) => c.satisfied);
  const decidable = rec.state === "open" || rec.state === "in_review";

  const differences = (
      <section aria-labelledby="diff-heading" className="flex flex-col gap-3">
        <h2 id="diff-heading" className="text-sm font-bold text-ink">
          {words ? words.changes : <>Current vs. proposed — base version {rec.baseVersionId.slice(0, 8)}</>}
        </h2>
        {rec.patches.map((p, i) => (
          <PatchDiffCard key={i} patch={p} index={i} words={words} />
        ))}
      </section>
  );
  const effect = words && decidingOutcome && {
    approved: words.approval,
    modified: words.edit,
    deferred: words.later,
    rejected: words.decline,
  }[decidingOutcome];

  return (
    <div className={words ? styles.review : "mx-auto flex max-w-[900px] flex-col gap-5 p-5"}>
      <div className="flex items-center gap-2">
        <Link
          href={`/learners/${encodeURIComponent(learnerId)}/iep`}
          className="inline-flex items-center gap-1 text-xs font-bold text-muted hover:text-ink"
        >
          <ChevronLeft className="size-4" aria-hidden /> {words?.back ?? "Back to IEP overview"}
        </Link>
      </div>

      <div className={words ? styles.title : "flex items-start justify-between gap-3"}>
        <div>
          {words && (
            <div data-proposal-origin={rec.origin}>
              {rec.origin === "iep_agent" || rec.origin === "brain_engine" ? <AiMarker label={words.ai} /> :
                <strong>{rec.origin === "parent_request" ? words.request : words.team}</strong>}
            </div>
          )}
          <h1 className="font-heading text-xl font-bold text-ink">{rec.title}</h1>
          {/* Learner identity — mandatory on every RT D2 screen. */}
          <p className="mt-0.5 text-sm font-bold text-ink-2">
            {learnerName ?? "Learner"}
            {goal ? ` · Goal (${goal.domain})` : ""} {words ? <span>{words.decider}</span> : "· recommendation for team review"}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <Pill
            visual={
              rec.materiality === "material"
                ? { ...CONFLICTING_META, label: "Material" }
                : { ...AGENT_STATE_META.human_review_required, label: "Minor" }
            }
          />
          <Pill visual={AGENT_STATE_META.human_review_required} />
        </div>
      </div>

      {/* Plan version — VERSION_BANNER_META, always visible; a base version
          the plan has moved past renders with its REAL state, never as
          current. */}
      {baseVersion ? (
        <VersionBanner
          state={activeVersionId && activeVersionId !== baseVersion.id && baseVersion.state === "active" ? "superseded" : baseVersion.state}
          versionNumber={baseVersion.versionNumber}
          effectiveStart={baseVersion.effectiveStart}
          effectiveEnd={baseVersion.effectiveEnd}
        />
      ) : (
        <p className="text-xs font-bold text-muted">
          {words ? words.unavailable : <>Drafted against base version {rec.baseVersionId.slice(0, 8)}… (version detail unavailable in this view).</>}
        </p>
      )}

      {words && differences}
      <section aria-labelledby="why-now-heading">
        <h2 id="why-now-heading" className="text-sm font-bold text-ink">
          {words?.why ?? "Why now"}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-2">{rec.rationale}</p>
        {rec.reasonCodes.length > 0 && (
          <p className="mt-1 font-mono text-xs text-muted">{rec.reasonCodes.join(" · ")}</p>
        )}
      </section>

      <TrendSection goal={goal} snapshot={progressSnapshot} observations={observations ?? []} />
      {goal?.skillRefs?.length && observations?.some((observation) => !observation.excludedAt) ? (
        <LessonPracticeCard key={goal.id} goalId={goal.id} />
      ) : null}

      {staleBase && (
        <div role="alert" className="rounded-input border border-journey-status-decision-border bg-journey-status-decision-bg px-3.5 py-3 text-sm font-bold text-journey-status-decision-fg">
          Stale base version — the active version changed since this recommendation was drafted. Rebase before
          deciding: reload the page to confirm whether the proposal still applies, and resubmit if it does.
        </div>
      )}

      <section aria-labelledby="sufficiency-heading">
        <h2 id="sufficiency-heading" className="text-sm font-bold text-ink">
          Sufficiency
        </h2>
        <p className="mt-1 text-sm text-ink-2">{rec.sufficiency}</p>
        <p className="mt-1 text-xs text-muted">Impact: {rec.impact}</p>
      </section>

      <section aria-labelledby="evidence-heading">
        <h2 id="evidence-heading" className="text-sm font-bold text-ink">
          {words?.evidence ?? "Evidence citations"} ({rec.evidence.length})
        </h2>
        {rec.evidence.length === 0 ? (
          <p className="mt-1 text-xs font-semibold text-error">No evidence citations recorded.</p>
        ) : (
          <ul className="mt-1.5 space-y-1.5">
            {/* R19 / D05 EvidencePreview: each citation expands into the
                AUTHORIZED readable resolution (title, excerpt, location,
                date, version) with honest available/redacted/denied/
                unavailable states — fetched per viewer, never fabricated. */}
            {rec.evidence.map((e, i) => (
              <li key={i}>
                <EvidencePreview
                  kind={e.kind}
                  evidenceId={e.evidenceId}
                  learnerId={learnerId}
                  anchor={e.anchor}
                  kindLabel={EVIDENCE_KIND_LABELS[e.kind] ?? humanizeKind(e.kind)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {!words && differences}

      <section aria-labelledby="chain-heading" className="flex flex-col gap-2">
        <h2 id="chain-heading" className="text-sm font-bold text-ink">
          {words?.chain ?? "Required decision chain"}
        </h2>
        <p className="text-xs text-muted">
          Every outstanding step below must be satisfied before this change takes legal effect — approving here
          never applies the patches on its own. The meeting and parent-consent steps count only when the
          record is linked to <strong>this recommendation and base version {rec.baseVersionId.slice(0, 8)}</strong> —
          unrelated prior paperwork never satisfies them.
        </p>
        <ChainStrip chain={rec.requiredChain} />
      </section>

      {/* Mandatory split banners — always rendered TOGETHER (fidelity check 5). */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] gap-3.5">
        <div className="rounded-lg border border-default bg-action/10 px-5 py-4">
          <p className="text-sm leading-relaxed text-ink-2">
            <strong>Formal IEP change.</strong> This follows your team&apos;s amendment process and takes
            effect only after the steps above complete — never automatically.
          </p>
        </div>
        <div className="rounded-lg border border-default bg-surface px-5 py-4">
          <p className="text-sm leading-relaxed text-ink-2">
            <strong>Everyday adjustments are different.</strong> Pace, supports and practice mix adapt
            automatically in {learnerName ? `${learnerName}'s` : "everyday"} lessons — they never wait
            for this process, and teachers don&apos;t approve daily coursework.
          </p>
        </div>
      </div>

      {confirmation && (
        <div role="status" className="rounded-input border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
          {confirmation}
        </div>
      )}
      {decisionError && <FormErrorBanner title="Could not record decision">{decisionError}</FormErrorBanner>}

      {decidable ? (
        <section aria-labelledby="decide-heading" className="rounded-input border border-default bg-card p-4">
          <h2 id="decide-heading" className="text-sm font-bold text-ink">
            {words?.choice ?? "Record the team's decision"}
          </h2>
          <div className={words ? styles.choices : "mt-2 flex flex-wrap gap-2"} role="group" aria-label={words?.choice ?? "Decision outcome"}>
            {(["approved", "modified", "deferred", "rejected"] as const).map((o) => (
              <button
                key={o}
                type="button"
                aria-pressed={decidingOutcome === o}
                className={`min-h-[44px] rounded-input border-2 px-4 text-sm font-bold ${decidingOutcome === o ? "border-action text-ink-2 bg-surface-hover" : "border-default text-ink-2"}`}
                onClick={() => setDecidingOutcome(o)}
              >
                {words?.[o] ?? o[0]!.toUpperCase() + o.slice(1)}
              </button>
            ))}
          </div>
          {decidingOutcome && (
            <div className="mt-3 flex flex-col gap-2.5">
              {words && effect && (
                <div id="proposal-effect" role="status" className={styles.effect}>
                  <strong>{words[decidingOutcome]}</strong>
                  <p>{effect}</p>
                </div>
              )}
              <label htmlFor="decision-reason" className="text-xs font-bold text-ink-2">
                {words?.reason ?? "Reason (required — becomes part of the record)"}
              </label>
              <textarea
                id="decision-reason"
                aria-describedby={words ? "proposal-effect" : undefined}
                className="min-h-[80px] w-full rounded-md border border-default bg-surface p-2.5 text-sm"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              {decidingOutcome === "modified" && rec && (
                <div className="flex flex-col gap-2.5">
                  <div>
                    <h3 className="text-xs font-bold text-ink-2">
                      Edit the proposed changes
                    </h3>
                    <p className="mt-0.5 text-xs text-muted">
                      Change the fields directly. The AI&apos;s original proposal is kept for the
                      record, and each change shows what it proposed once you edit it.
                    </p>
                  </div>
                  {editedPatches.map((patch, index) => (
                    <PatchFieldEditor
                      key={`${patch.kind}-${index}`}
                      original={rec.patches[index] ?? patch}
                      value={patch}
                      index={index}
                      disabled={busy}
                      onChange={(next) =>
                        setEditedPatches((prev) =>
                          prev.map((p, i) => (i === index ? next : p)),
                        )
                      }
                    />
                  ))}
                  {fieldProblems.length > 0 ? (
                    <p role="alert" className="text-xs font-bold text-red-700">
                      {fieldProblems.length} field
                      {fieldProblems.length === 1 ? "" : "s"} still need
                      {fieldProblems.length === 1 ? "s" : ""} attention.
                    </p>
                  ) : null}
                  {!hasEdits ? (
                    <p className="text-xs text-muted">
                      Nothing is changed yet — this will record the AI&apos;s proposal as written.
                    </p>
                  ) : null}
                </div>
              )}
              <div className={words ? styles.actions : "flex gap-2"}>
                <button
                  type="button"
                  className="min-h-[44px] rounded-input bg-action px-4 text-sm font-bold text-action-fg disabled:opacity-60"
                  disabled={
                    !reason.trim() ||
                    busy ||
                    (decidingOutcome === "modified" && fieldProblems.length > 0)
                  }
                  onClick={() => void submitDecision()}
                >
                  {busy ? (words?.busy ?? "Recording…") : (words?.confirm ?? `Confirm ${decidingOutcome}`)}
                </button>
                <button
                  type="button"
                  className="min-h-[44px] rounded-input border border-default px-4 text-sm font-bold text-muted"
                  onClick={() => {
                    setDecidingOutcome(null);
                    setReason("");
                  }}
                >
                  {words?.cancel ?? "Cancel"}
                </button>
              </div>
            </div>
          )}
          {chainComplete && (
            <p className="mt-2 text-xs font-semibold text-emerald-700">
              The required chain is already fully satisfied — approving now will attempt to apply this change.
            </p>
          )}
        </section>
      ) : (
        <p className="text-sm font-semibold text-muted">
          This recommendation is {rec.state} — no further decision is offered.
        </p>
      )}
    </div>
  );
}
