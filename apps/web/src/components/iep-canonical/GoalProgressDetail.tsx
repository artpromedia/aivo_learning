"use client";

/**
 * Goal Progress — design_handoff_iep_agent `01-information-architecture.md`
 * `/learners/:learnerId/iep/goals/:goalId`. Table view is the default
 * (04-components.md `GoalProgressTable`); Chart view is a discrete SVG
 * scatter — no smoothing, no interpolation across gaps, independent
 * (filled) vs supported (outlined) are separate series, excluded points
 * render hatched with their reason, missing periods render as labeled
 * gaps. Below the plan's data-sufficiency threshold the chart is replaced
 * by the insufficient-data panel entirely (05-states.md rule #1/#2/#3);
 * the table NEVER hides raw observations for insufficiency — only the
 * chart/trend claim is refused.
 */
import { CaseIdentity } from "@/app/(iep-workspace)/CaseFrame";
import type { IepPresentation } from "@/app/(iep-workspace)/presentation";
import styles from "@/app/(iep-workspace)/case.module.css";
import * as React from "react";
import { LessonPracticeCard } from "./LessonPracticeCard";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import {
  correctObservation,
  createObservation,
  excludeObservation,
  getGoal,
  getGoalProgress,
  getVersion,
  isCanonicalNotEnabled,
  listGoalObservations,
  listMeasurementPlans,
  type GoalDetailWire,
  type GoalProgressSnapshotWire,
  type MeasurementPlanWire,
  type ObservationWire,
} from "@/lib/api/iepCanonical";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { FormErrorBanner } from "@/components/states/FieldError";
import { isDecisionRuleKind } from "@aivo/iep-contracts";
import { extractDecisionRuleChoiceRequired } from "@/lib/iep/accommodationMapping";
import { NotEnabledState } from "./NotEnabledState";
import { VersionBanner } from "./VersionBanner";
import { Pill } from "./Pill";
import { DECISION_RULE_LABELS, GOAL_PROGRESS_META } from "./tokens";

const inputCls = "min-h-[44px] w-full rounded-md border border-default bg-card p-2 text-sm";
const SOURCE_KINDS: ObservationWire["sourceKind"][] = [
  "probe",
  "teacher_entry",
  "provider_entry",
  "tutor_session",
  "mastery_evidence",
  "cbm",
  "work_sample",
  "external_assessment",
];

interface MissingPeriod {
  periodStart: string;
  periodEnd: string;
}

const CADENCE_DAYS: Record<string, number> = { daily: 1, weekly: 7, biweekly: 14, monthly: 30, quarterly: 91 };

function computeMissingPeriods(plan: MeasurementPlanWire | null, observations: ObservationWire[]): MissingPeriod[] {
  if (!plan) return [];
  const stepDays = CADENCE_DAYS[plan.cadencePeriod] ?? 7;
  const start = new Date(plan.effectiveStart);
  const end = plan.effectiveEnd ? new Date(plan.effectiveEnd) : new Date();
  const today = new Date();
  const boundary = end < today ? end : today;
  if (Number.isNaN(start.getTime()) || Number.isNaN(boundary.getTime()) || start >= boundary) return [];

  const observedTimes = observations.filter((o) => !o.excludedAt).map((o) => new Date(o.observedAt).getTime());
  const missing: MissingPeriod[] = [];
  let cursor = new Date(start);
  let guard = 0;
  while (cursor < boundary && guard < 200) {
    guard += 1;
    const periodEnd = new Date(cursor.getTime() + stepDays * 86400000);
    const hasObservation = observedTimes.some((t) => t >= cursor.getTime() && t < periodEnd.getTime());
    if (!hasObservation) {
      missing.push({ periodStart: cursor.toISOString().slice(0, 10), periodEnd: periodEnd.toISOString().slice(0, 10) });
    }
    cursor = periodEnd;
  }
  return missing;
}

function ObservationChart({
  plan,
  observations,
  missing,
}: {
  plan: MeasurementPlanWire;
  observations: ObservationWire[];
  missing: MissingPeriod[];
}) {
  const width = 720;
  const height = 260;
  const padding = { top: 16, right: 16, bottom: 34, left: 46 };
  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;

  const times = observations.map((o) => new Date(o.observedAt).getTime());
  // `valueRaw === null` is an EXPLICIT unknown (C7 / migration 0278) — it
  // never enters the scale and is never plotted as a zero.
  const values = observations
    .map((o) => o.valueRaw)
    .filter((v): v is number => v !== null && Number.isFinite(v))
    .concat([plan.baselineValue, plan.targetValue]);
  const minTime = Math.min(new Date(plan.effectiveStart).getTime(), ...(times.length ? times : [Date.now()]));
  const maxTime = Math.max(new Date(plan.targetBy).getTime(), ...(times.length ? times : [Date.now()]), Date.now());
  const minVal = Math.min(...values, 0);
  const maxVal = Math.max(...values) * 1.1 || 1;

  const x = (t: number) => padding.left + ((t - minTime) / Math.max(1, maxTime - minTime)) * plotW;
  const y = (v: number) => padding.top + plotH - ((v - minVal) / Math.max(1e-6, maxVal - minVal)) * plotH;

  const targetY = y(plan.targetValue);
  const included = observations.filter((o) => !o.excludedAt);
  const excluded = observations.filter((o) => !!o.excludedAt);
  const knownIncluded = included.filter((o) => o.valueRaw !== null);
  const unknownIncluded = included.filter((o) => o.valueRaw === null);
  const knownExcluded = excluded.filter((o) => o.valueRaw !== null);

  const sentence =
    `Discrete observations for this goal, unit ${plan.unit}, direction ${plan.direction}, target ${plan.targetValue} ${plan.unit} by ${plan.targetBy}. ` +
    `${included.length} included observation${included.length === 1 ? "" : "s"}, ${excluded.length} excluded, ${missing.length} missing period${missing.length === 1 ? "" : "s"}` +
    `${unknownIncluded.length > 0 ? `, ${unknownIncluded.length} with no reported measurement (shown as unknown, never zero)` : ""}. ` +
    `No line is drawn across missing periods or excluded points.`;

  return (
    <figure>
      <svg role="img" aria-label={sentence} viewBox={`0 0 ${width} ${height}`} className="w-full">
        <line
          x1={padding.left}
          y1={padding.top}
          x2={padding.left}
          y2={padding.top + plotH}
          stroke="var(--access-control)"
          strokeWidth={1}
        />
        <line
          x1={padding.left}
          y1={padding.top + plotH}
          x2={padding.left + plotW}
          y2={padding.top + plotH}
          stroke="var(--access-control)"
          strokeWidth={1}
        />
        {/* Target reference line — dashed, never implied as an interpolated trend. */}
        <line x1={padding.left} y1={targetY} x2={padding.left + plotW} y2={targetY} stroke="var(--workspace-series-primary)" strokeDasharray="4 4" strokeWidth={1.5} />
        <text x={padding.left + plotW} y={targetY - 4} textAnchor="end" fontSize={10} fill="var(--fg-2)">
          target {plan.targetValue}{plan.unit}
        </text>

        {/* Missing-period ticks on the x-axis — gaps, never zero values. */}
        {missing.map((m, i) => {
          const px = x(new Date(m.periodStart).getTime());
          return (
            <g key={`m-${i}`}>
              <line x1={px} y1={padding.top + plotH} x2={px} y2={padding.top + plotH + 6} stroke="var(--journey-status-decision-fg)" strokeWidth={2} />
            </g>
          );
        })}

        {/* Included points (known measurements only). */}
        {knownIncluded.map((o) => {
          const cx = x(new Date(o.observedAt).getTime());
          const cy = y(o.valueRaw!);
          const independent = o.channel === "independent";
          return (
            <circle
              key={o.id}
              cx={cx}
              cy={cy}
              r={4.5}
              fill={independent ? "var(--journey-status-complete-fg)" : "none"}
              stroke="var(--journey-status-complete-fg)"
              strokeWidth={independent ? 0 : 2}
            >
              <title>
                {o.channel} — {o.valueRaw}
                {plan.unit} on {o.observedAt.slice(0, 10)}
              </title>
            </circle>
          );
        })}

        {/* Explicit unknowns — the source reported NO measurement: an axis
            marker with the honest words, never a plotted zero. */}
        {unknownIncluded.map((o) => {
          const px = x(new Date(o.observedAt).getTime());
          return (
            <text key={o.id} x={px} y={padding.top + plotH - 4} textAnchor="middle" fontSize={11} fontWeight={800} fill="var(--journey-status-decision-fg)">
              ?
              <title>
                {o.channel} — not reported on {o.observedAt.slice(0, 10)} (the source reported no measurement)
              </title>
            </text>
          );
        })}

        {/* Excluded points — hatched, always with a visible reason. */}
        {knownExcluded.map((o) => {
          const cx = x(new Date(o.observedAt).getTime());
          const cy = y(o.valueRaw!);
          return (
            <g key={o.id} opacity={0.6}>
              <circle cx={cx} cy={cy} r={4.5} fill="url(#hatch)" stroke="var(--journey-status-failure-fg)" strokeWidth={1.5} strokeDasharray="2 2">
                <title>
                  excluded — {o.excludedReason} ({o.valueRaw}
                  {plan.unit} on {o.observedAt.slice(0, 10)})
                </title>
              </circle>
            </g>
          );
        })}

        <defs>
          <pattern id="hatch" patternUnits="userSpaceOnUse" width={4} height={4} patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={4} stroke="var(--journey-status-failure-fg)" strokeWidth={1.5} />
          </pattern>
        </defs>
      </svg>
      <figcaption className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-full bg-journey-status-complete-fg" aria-hidden /> independent (filled)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-full border-2 border-journey-status-complete-fg" aria-hidden /> supported (outlined)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-full border border-dashed border-journey-status-failure-fg" aria-hidden /> excluded (hatched)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3 bg-journey-status-decision-fg" aria-hidden /> missing period
        </span>
      </figcaption>
    </figure>
  );
}

export function GoalProgressDetail({ learnerId, goalId, presentation }: {
  learnerId: string; goalId: string; presentation?: IepPresentation;
}) {
  const words = presentation?.words;
  const [evidenceUnavailable, setEvidenceUnavailable] = React.useState(false);
  const [boot, setBoot] = React.useState<"loading" | "ready" | "not_enabled" | "error">("loading");
  const [bootError, setBootError] = React.useState<string | null>(null);
  const [goal, setGoal] = React.useState<GoalDetailWire | null>(null);
  const [versionState, setVersionState] = React.useState<string>("historical");
  const [versionNumber, setVersionNumber] = React.useState<number>(0);
  const [plan, setPlan] = React.useState<MeasurementPlanWire | null>(null);
  const [observations, setObservations] = React.useState<ObservationWire[]>([]);
  const [progress, setProgress] = React.useState<GoalProgressSnapshotWire | null>(null);
  const [view, setView] = React.useState<"table" | "chart">("table");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [excludingId, setExcludingId] = React.useState<string | null>(null);
  const [excludeReason, setExcludeReason] = React.useState("");
  const [correctingId, setCorrectingId] = React.useState<string | null>(null);
  const [correctValue, setCorrectValue] = React.useState("");
  const [correctReason, setCorrectReason] = React.useState("");
  const [showAddForm, setShowAddForm] = React.useState(false);
  const [addForm, setAddForm] = React.useState({
    sourceKind: "teacher_entry" as ObservationWire["sourceKind"],
    instrument: "",
    observerRole: "",
    setting: "",
    channel: "independent" as "independent" | "supported",
    valueRaw: "",
    quality: "medium" as "high" | "medium" | "low",
    observedAt: "",
  });
  const [mutationError, setMutationError] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    let alive = true;
    setBoot("loading");
    void (async () => {
      const goalResult = await getGoal(goalId);
      if (!alive) return;
      if (goalResult.status !== "success" || !goalResult.data) {
        if (isCanonicalNotEnabled(goalResult.error)) return setBoot("not_enabled");
        setBootError(goalResult.error?.message ?? "Could not load this goal.");
        return setBoot("error");
      }
      setGoal(goalResult.data);

      const [versionResult, plansResult, obsResult, progressResult] = await Promise.all([
        getVersion(goalResult.data.versionId),
        listMeasurementPlans(goalId),
        listGoalObservations(goalId, { includeExcluded: true }),
        getGoalProgress(goalId),
      ]);
      if (!alive) return;
      if (versionResult.status === "success" && versionResult.data) {
        setVersionState(versionResult.data.state);
        setVersionNumber(versionResult.data.versionNumber);
      }
      const planList = plansResult.status === "success" ? (plansResult.data ?? []) : [];
      setPlan(planList[0] ?? null);
      setEvidenceUnavailable(obsResult.status !== "success");
      setObservations(obsResult.status === "success" ? (obsResult.data ?? []) : []);
      setProgress(progressResult.status === "success" ? (progressResult.data ?? null) : null);
      setBoot("ready");
    })();
    return () => {
      alive = false;
    };
  }, [goalId]);

  React.useEffect(() => load(), [load]);

  async function refreshObservationsAndProgress() {
    const [obsResult, progressResult] = await Promise.all([
      listGoalObservations(goalId, { includeExcluded: true }),
      getGoalProgress(goalId),
    ]);
    setEvidenceUnavailable(obsResult.status !== "success");
    if (obsResult.status === "success") setObservations(obsResult.data ?? []);
    if (progressResult.status === "success") setProgress(progressResult.data ?? null);
  }

  async function onAddObservation(e: React.FormEvent) {
    e.preventDefault();
    if (!goal) return;
    setMutationError(null);
    setBusyId("add");
    try {
      const result = await createObservation({
        learnerId,
        planId: goal.planId,
        versionId: goal.versionId,
        goalId,
        sourceKind: addForm.sourceKind,
        instrument: addForm.instrument,
        observerRole: addForm.observerRole,
        setting: addForm.setting,
        channel: addForm.channel,
        value: { raw: Number(addForm.valueRaw) },
        quality: addForm.quality,
        observedAt: addForm.observedAt ? new Date(addForm.observedAt).toISOString() : new Date().toISOString(),
        sourceEventId: `web-${goalId}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      });
      if (result.status !== "success" || !result.data) {
        setMutationError(result.error?.message ?? "Could not record the observation.");
        return;
      }
      if (!result.data.linked) {
        setMutationError(
          `Recorded, but not linked to this goal (${result.data.reason ?? "no matching active measurement plan"}). Use assign-goal once a plan exists.`,
        );
      }
      setShowAddForm(false);
      setAddForm((f) => ({ ...f, instrument: "", valueRaw: "", observedAt: "" }));
      await refreshObservationsAndProgress();
    } catch {
      setMutationError("Could not record the observation — the request failed unexpectedly.");
    } finally {
      setBusyId(null);
    }
  }

  async function onExclude(id: string) {
    if (!excludeReason.trim()) return;
    setBusyId(id);
    const result = await excludeObservation(id, excludeReason.trim());
    setBusyId(null);
    if (result.status !== "success") {
      setMutationError(result.error?.message ?? "Could not exclude the observation.");
      return;
    }
    setExcludingId(null);
    setExcludeReason("");
    await refreshObservationsAndProgress();
  }

  async function onCorrect(id: string) {
    if (!correctReason.trim() || !correctValue.trim()) return;
    setBusyId(id);
    const result = await correctObservation(id, { reason: correctReason.trim(), value: { raw: Number(correctValue) } });
    setBusyId(null);
    if (result.status !== "success") {
      setMutationError(result.error?.message ?? "Could not record the correction.");
      return;
    }
    setCorrectingId(null);
    setCorrectValue("");
    setCorrectReason("");
    await refreshObservationsAndProgress();
  }

  if (boot === "loading") return <div className="p-7"><Loading label="Loading goal progress…" /></div>;
  if (boot === "not_enabled") return <NotEnabledState backHref={`/learners/${learnerId}/iep`} backLabel="Back to IEP overview" />;
  if (boot === "error") {
    return (
      <div className="p-7">
        <ErrorState title="Could not load goal progress" body={bootError ?? undefined} onRetry={load} />
      </div>
    );
  }
  if (!goal) return null;

  const missing = computeMissingPeriods(plan, observations);
  const choiceNeeded = extractDecisionRuleChoiceRequired(progress);
  const insufficient = !progress || progress.status === "insufficient_data";
  const progressMeta = GOAL_PROGRESS_META[progress?.status ?? "insufficient_data"] ?? GOAL_PROGRESS_META.insufficient_data;
  const planInvalid = progress?.status === "measurement_plan_invalid";
  const sortedObs = [...observations].sort((a, b) => new Date(b.observedAt).getTime() - new Date(a.observedAt).getTime());

  return (
    <div data-iep-view={presentation ? "goal" : undefined} className={presentation ? styles.workspace : "mx-auto flex max-w-[980px] flex-col gap-5 p-5"}>
      <div className="flex items-center gap-2">
        <Link
          href={`/learners/${encodeURIComponent(learnerId)}/iep`}
          className="inline-flex items-center gap-1 text-xs font-bold text-muted hover:text-ink"
        >
          <ChevronLeft className={words ? styles.chevron : "size-4"} aria-hidden /> {words?.back ?? "Back to IEP overview"}
        </Link>
      </div>

      {presentation ? (
        <header className={styles.panel}>
          <div className={styles.row}>
            <h1>{presentation.words.goal}</h1>
            <CaseIdentity learnerId={goal.learnerId} presentation={presentation} />
          </div>
          {versionNumber > 0 ? <VersionBanner presentation={presentation} state={versionState} versionNumber={versionNumber} /> : <p role="status">{presentation.words.empty}</p>}
        </header>
      ) : (
        <>
          <h1 className="font-heading text-xl font-bold text-ink">Goal progress</h1>
          <VersionBanner state={versionState} versionNumber={versionNumber} />
        </>
      )}

      <section className="rounded-input border border-default bg-card p-4">
        <h2 className="text-xs font-bold uppercase tracking-wide text-muted">{goal.domain}</h2>
        <p className="mt-1 text-base font-bold text-ink">{goal.statement}</p>
        {progress && <p className="mt-1.5 text-xs font-semibold text-muted">{progress.sufficiency}</p>}
        {(goal.standardRefs.length > 0 || goal.skillRefs.length > 0) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {goal.standardRefs.map((s, idx) => (
              <span key={`std-${idx}`} className="rounded-chip bg-surface px-2 py-0.5 text-xs font-semibold text-ink-2">
                Standard: {s.framework} {s.code}
              </span>
            ))}
            {goal.skillRefs.map((sk, idx) => (
              <span key={`sk-${idx}`} className="rounded-chip bg-surface px-2 py-0.5 text-xs font-semibold text-ink-2">
                Skill: {sk.skillGraphId}:{sk.skillId}
              </span>
            ))}
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Pill visual={words && insufficient ? { ...progressMeta, label: words.insufficient } : progressMeta} />
          {!plan && (
            <Link
              href={`/learners/${encodeURIComponent(learnerId)}/iep/goals/${encodeURIComponent(goalId)}/plan`}
              className="text-xs font-bold text-ink-2 underline underline-offset-2"
            >
              {words?.author ?? "No measurement plan yet — author one"}
            </Link>
          )}
          {plan && (
            <Link
              href={`/learners/${encodeURIComponent(learnerId)}/iep/goals/${encodeURIComponent(goalId)}/plan`}
              className="text-xs font-bold text-ink-2 underline underline-offset-2"
            >
              {choiceNeeded
                ? "Choose a canonical decision rule"
                : `View / revise measurement plan (v${plan.planVersion})`}
            </Link>
          )}
        </div>
        {choiceNeeded && (
          <div
            role="alert"
            className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
          >
            <p className="font-bold">Case manager action needed — choose a canonical decision rule</p>
            <p className="mt-1">
              This plan uses the legacy decision rule &ldquo;{choiceNeeded.legacyKind}&rdquo;, which cannot be evaluated
              automatically. Choose one of:{" "}
              {choiceNeeded.options
                .map((opt) => (isDecisionRuleKind(opt) ? DECISION_RULE_LABELS[opt] : opt))
                .join(", ")}
              .
            </p>
            <Link
              href={`/learners/${encodeURIComponent(learnerId)}/iep/goals/${encodeURIComponent(goalId)}/plan`}
              className="mt-2 inline-flex min-h-[32px] items-center rounded-input border border-amber-400 bg-white px-3 text-xs font-bold text-amber-950 hover:bg-amber-100"
            >
              Open measurement plan builder
            </Link>
          </div>
        )}
      </section>

      {mutationError && <FormErrorBanner title="Could not save">{mutationError}</FormErrorBanner>}

      <div role="tablist" aria-label={words?.goal ?? "Goal progress view"} className="flex gap-1 rounded-input border border-default p-1 self-start">
        <button
          type="button"
          role="tab"
          aria-selected={view === "table"}
          className={`min-h-[36px] rounded-input px-3.5 text-xs font-bold ${view === "table" ? "bg-surface text-ink-2" : "text-muted"}`}
          onClick={() => setView("table")}
        >
          {words?.table ?? "Table (default)"}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === "chart"}
          className={`min-h-[36px] rounded-input px-3.5 text-xs font-bold ${view === "chart" ? "bg-surface text-ink-2" : "text-muted"}`}
          onClick={() => setView("chart")}
        >
          {words?.chart ?? "Chart"}
        </button>
      </div>

      {words && evidenceUnavailable && <p role="alert">{words.failed}</p>}
      {!(words && evidenceUnavailable) && view === "chart" &&
        (planInvalid ? (
          <div
            role="note"
            className="rounded-md border border-dashed px-3.5 py-3 text-xs font-semibold"
            style={{ color: GOAL_PROGRESS_META.measurement_plan_invalid.text, backgroundColor: GOAL_PROGRESS_META.measurement_plan_invalid.bg }}
          >
            {choiceNeeded
              ? `Progress cannot be charted until the case manager chooses a canonical decision rule to replace "${choiceNeeded.legacyKind}". Raw observations remain visible in the table view.`
              : "The measurement plan is invalid — progress cannot be charted until the team corrects it. Raw observations remain visible in the table view."}
          </div>
        ) : insufficient ? (
          <div
            role="note"
            className="rounded-md border border-dashed px-3.5 py-3 text-xs font-semibold"
            style={{ color: GOAL_PROGRESS_META.insufficient_data.text, backgroundColor: GOAL_PROGRESS_META.insufficient_data.bg }}
          >
            Not enough observations yet to draw a trend — the chart refuses to imply one. Raw observations are
            still visible in the table view.
            {progress?.sufficiency ? ` ${progress.sufficiency}` : ""}
          </div>
        ) : plan ? (
          <>
            <ObservationChart plan={plan} observations={observations} missing={missing} />
            {goal.skillRefs?.length > 0 && <LessonPracticeCard key={goal.id} goalId={goal.id} />}
          </>
        ) : (
          <EmptyState title="No measurement plan" body="A measurement plan is required before the chart can plot a real unit and target." variant="compact" />
        ))}

      {!(words && evidenceUnavailable) && view === "table" && (
        <div className={words ? styles.scroll : "overflow-x-auto rounded-input border border-default"}
          role={words ? "region" : undefined} aria-label={words?.evidence} tabIndex={words ? 0 : undefined}>
          <table className={words ? styles.evidence : "w-full min-w-[760px] text-left text-xs"}>
            {words && <caption>{words.evidence}</caption>}
            <thead className="bg-surface text-xs font-bold uppercase tracking-wide text-muted">
              <tr>
                {words ? (["observed", "observer", "setting", "support", "value", "quality", "source", "status", "actions"] as const)
                  .map(key => <th scope="col" key={key}>{words[key]}</th>) : <>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Channel</th>
                <th className="px-3 py-2">Value</th>
                <th className="px-3 py-2">Quality</th>
                <th className="px-3 py-2">Source</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Actions</th>
                </>}
              </tr>
            </thead>
            <tbody>
              {sortedObs.length === 0 && missing.length === 0 && (
                <tr>
                  <td colSpan={words ? 9 : 7} className="px-3 py-6 text-center text-muted">
                    {words?.empty ?? "No observations recorded yet."}
                  </td>
                </tr>
              )}
              {sortedObs.map((o) => (
                <tr key={o.id} className={`border-t border-default ${o.excludedAt ? "bg-red-50/40" : ""}`}>
                  {words ? <>
                    <th scope="row"><time dir="ltr" dateTime={o.observedAt}>{o.observedAt.slice(0, 10)}</time></th>
                    <td><bdi>{o.observerRole || words.unreported}</bdi></td>
                    <td><bdi>{o.setting || words.unreported}</bdi></td>
                    <td><bdi>{o.channel}</bdi>{o.supportDetail && <p dir="auto">{o.supportDetail}</p>}</td>
                  </> : <>
                    <td className="px-3 py-2 text-ink-2">{o.observedAt.slice(0, 10)}</td>
                    <td className="px-3 py-2 text-ink-2">{o.channel}</td>
                  </>}
                  <td className="px-3 py-2 font-bold text-ink">
                    {o.valueRaw === null ? (
                      // Explicit unknown (C7): the source reported no
                      // measurement — never rendered as 0 or left blank.
                      <span className="font-semibold text-journey-status-decision-fg">{words?.unreported ?? "not reported"}</span>
                    ) : (
                      <>
                        {o.valueRaw}
                        {plan ? ` ${plan.unit}` : ""}
                      </>
                    )}
                  </td>
                  <td className="px-3 py-2 text-muted">{o.quality}</td>
                  <td className="px-3 py-2 text-muted">{o.sourceKind.replace(/_/g, " ")}</td>
                  <td className="px-3 py-2">
                    {o.excludedAt ? (
                      <span className="font-semibold text-error">{words?.excluded ?? "excluded"} — {o.excludedReason}</span>
                    ) : o.correctionOfId ? (
                      <span className="font-semibold text-info">{words?.correction ?? "correction"} — {o.correctionReason}</span>
                    ) : o.supersededById ? (
                      <span className="font-semibold text-muted">{words?.superseded ?? "superseded by correction"}</span>
                    ) : (
                      <span className="text-muted">{words?.recorded ?? "included"}</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {!o.excludedAt && !o.supersededById && (
                      <div className="flex flex-col gap-1">
                        {excludingId === o.id ? (
                          <div className="flex flex-col gap-1">
                            <textarea
                              className={inputCls}
                              rows={2}
                              placeholder="Reason for exclusion (required)"
                              value={excludeReason}
                              onChange={(e) => setExcludeReason(e.target.value)}
                            />
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                className="rounded-input border border-error px-2 py-1 text-xs font-bold text-error disabled:opacity-60"
                                disabled={!excludeReason.trim() || busyId === o.id}
                                onClick={() => void onExclude(o.id)}
                              >
                                Confirm exclude
                              </button>
                              <button
                                type="button"
                                className="rounded-input border border-default px-2 py-1 text-xs font-bold text-muted"
                                onClick={() => setExcludingId(null)}
                              >
                                {words?.cancel ?? "Cancel"}
                              </button>
                            </div>
                          </div>
                        ) : correctingId === o.id ? (
                          <div className="flex flex-col gap-1">
                            <input
                              type="number"
                              step="any"
                              className={inputCls}
                              placeholder={o.valueRaw === null ? "Corrected value (was: not reported)" : `Corrected value (${o.valueRaw})`}
                              value={correctValue}
                              onChange={(e) => setCorrectValue(e.target.value)}
                            />
                            <textarea
                              className={inputCls}
                              rows={2}
                              placeholder="Reason for correction (required)"
                              value={correctReason}
                              onChange={(e) => setCorrectReason(e.target.value)}
                            />
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                className="rounded-input border border-info px-2 py-1 text-xs font-bold text-info disabled:opacity-60"
                                disabled={!correctReason.trim() || !correctValue.trim() || busyId === o.id}
                                onClick={() => void onCorrect(o.id)}
                              >
                                Confirm correction
                              </button>
                              <button
                                type="button"
                                className="rounded-input border border-default px-2 py-1 text-xs font-bold text-muted"
                                onClick={() => setCorrectingId(null)}
                              >
                                {words?.cancel ?? "Cancel"}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              className="min-h-[32px] rounded-input border border-default px-2 text-xs font-bold text-muted hover:bg-surface"
                              onClick={() => {
                                setExcludingId(o.id);
                                setCorrectingId(null);
                                setExcludeReason("");
                              }}
                            >
                              {words?.exclude ?? "Exclude"}
                            </button>
                            <button
                              type="button"
                              className="min-h-[32px] rounded-input border border-default px-2 text-xs font-bold text-muted hover:bg-surface"
                              onClick={() => {
                                setCorrectingId(o.id);
                                setExcludingId(null);
                                setCorrectValue(o.valueRaw === null ? "" : String(o.valueRaw));
                              }}
                            >
                              {words?.correct ?? "Correct"}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {missing.map((m, i) => (
                <tr key={`missing-${i}`} className="border-t border-default bg-amber-50/40">
                  <td className="px-3 py-2 font-semibold text-amber-800">{m.periodStart}</td>
                  <td colSpan={words ? 8 : 6} className="px-3 py-2 font-semibold text-amber-800">
                    {words ? <>{words.missing} ({m.periodStart} – {m.periodEnd})</> : <>Missing period ({m.periodStart} – {m.periodEnd}) — no observation was recorded, computed from the plan&apos;s {plan?.cadencePeriod} cadence. This is a gap, not a zero.</>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section className="rounded-input border border-default bg-card p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-ink">{words?.next ?? "Log an observation"}</h2>
          <button
            type="button"
            className="min-h-[36px] rounded-input border border-default px-3 text-xs font-bold text-muted hover:bg-surface"
            onClick={() => setShowAddForm((v) => !v)}
          >
            {showAddForm ? words?.cancel ?? "Cancel" : words?.add ?? "+ Add observation"}
          </button>
        </div>
        {showAddForm && (
          <form onSubmit={onAddObservation} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-bold text-ink-2">
              Source kind
              <select
                className={inputCls}
                value={addForm.sourceKind}
                onChange={(e) => setAddForm((f) => ({ ...f, sourceKind: e.target.value as ObservationWire["sourceKind"] }))}
              >
                {SOURCE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold text-ink-2">
              Instrument
              <input className={inputCls} required value={addForm.instrument} onChange={(e) => setAddForm((f) => ({ ...f, instrument: e.target.value }))} />
            </label>
            <label className="text-xs font-bold text-ink-2">
              Observer role
              <input className={inputCls} required value={addForm.observerRole} onChange={(e) => setAddForm((f) => ({ ...f, observerRole: e.target.value }))} />
            </label>
            <label className="text-xs font-bold text-ink-2">
              Setting
              <input className={inputCls} required value={addForm.setting} onChange={(e) => setAddForm((f) => ({ ...f, setting: e.target.value }))} />
            </label>
            <label className="text-xs font-bold text-ink-2">
              Channel
              <select className={inputCls} value={addForm.channel} onChange={(e) => setAddForm((f) => ({ ...f, channel: e.target.value as "independent" | "supported" }))}>
                <option value="independent">Independent</option>
                <option value="supported">Supported</option>
              </select>
            </label>
            <label className="text-xs font-bold text-ink-2">
              Value {plan ? `(${plan.unit})` : "(raw)"}
              <input type="number" step="any" className={inputCls} required value={addForm.valueRaw} onChange={(e) => setAddForm((f) => ({ ...f, valueRaw: e.target.value }))} />
            </label>
            <label className="text-xs font-bold text-ink-2">
              Quality
              <select className={inputCls} value={addForm.quality} onChange={(e) => setAddForm((f) => ({ ...f, quality: e.target.value as "high" | "medium" | "low" }))}>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </label>
            <label className="text-xs font-bold text-ink-2">
              Observed at
              <input type="datetime-local" className={inputCls} value={addForm.observedAt} onChange={(e) => setAddForm((f) => ({ ...f, observedAt: e.target.value }))} />
            </label>
            <button
              type="submit"
              className="mt-1 min-h-[44px] self-start rounded-input bg-action px-4 py-2.5 text-sm font-bold text-action-fg disabled:opacity-60 sm:col-span-2"
              disabled={busyId === "add"}
            >
              {busyId === "add" ? "Saving…" : "Record observation"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
