"use client";

/**
 * Goal Builder & measurement plan — design_handoff_iep_agent
 * `01-information-architecture.md` `/learners/:learnerId/iep/goals/:goalId/plan`.
 *
 * Authors the team-approved measurement plan for one goal. Validation
 * mirrors `validateMeasurementPlan` from `@aivo/iep-contracts/schema`
 * client-side (05-states.md "Goal builder: not-measurable blocks
 * completion") so the "not measurable" issues are visible BEFORE a network
 * round trip, but the server re-runs the same gate and is authoritative —
 * a client/server mismatch always shows the server's issue list.
 *
 * AI-suggested vs team-accepted: `createMeasurementPlan` records
 * `source: "human_entry"` unconditionally on iep-svc (goals.ts) — there is
 * no client-settable provenance. When this screen opens from an accepted
 * agent proposal (`?fromRecommendationId=`), the form is pre-filled from
 * that recommendation's `update_measurement_plan` patch and labeled
 * "AI-suggested draft"; the moment it is saved it is team-entered, and the
 * confirmation says so explicitly — never silently relabeled.
 */
import * as React from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { IepGoalMeasurementPlan, MeasurementDirection, MetricType } from "@aivo/iep-contracts";
import { validateMeasurementPlan } from "@aivo/iep-contracts/schema";
import {
  createMeasurementPlan,
  getGoal,
  getRecommendation,
  getVersion,
  isCanonicalNotEnabled,
  listGoalObjectives,
  listMeasurementPlans,
  type GoalDetailWire,
  type GoalObjectiveWire,
  type MeasurementPlanWire,
} from "@/lib/api/iepCanonical";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { FormErrorBanner } from "@/components/states/FieldError";
import { NotEnabledState } from "./NotEnabledState";
import { VersionBanner } from "./VersionBanner";
import { ProvenancePill } from "./ProvenancePill";
import { METRIC_TYPE_LABELS, MEASUREMENT_PLAN_ISSUE_TEXT } from "./tokens";

const METRIC_TYPES: MetricType[] = [
  "percent_correct",
  "trials_correct",
  "frequency",
  "duration",
  "latency",
  "rate",
  "rubric_level",
  "cbm_score",
  "words_correct_per_minute",
  "prompt_level",
  "independence_level",
  "task_analysis_steps",
  "interval_recording",
  "goal_attainment_scaling",
  "ordinal_rubric",
];

const DIRECTIONS: MeasurementDirection[] = ["increase", "decrease", "maintain"];
const CADENCE_PERIODS = ["daily", "weekly", "biweekly", "monthly", "quarterly"] as const;
const DECISION_RULE_PRESETS = [
  "three_consecutive_below_aimline",
  "three_consecutive_above_aimline",
  "four_point_trend",
  "gas_scale",
  "custom",
];

const inputCls = "mt-1 min-h-[44px] w-full rounded-md border border-default bg-card p-2 text-sm";

interface ParamRow {
  key: string;
  value: string;
}

interface FormState {
  instrument: string;
  metricType: MetricType;
  unit: string;
  direction: MeasurementDirection;
  baselineValue: string;
  baselineAsOf: string;
  baselineNote: string;
  targetValue: string;
  targetBy: string;
  targetNote: string;
  decisionRuleKind: string;
  decisionRuleParams: ParamRow[];
  cadencePeriod: (typeof CADENCE_PERIODS)[number];
  cadencePerPeriod: string;
  channelIndependent: boolean;
  channelSupported: boolean;
  minimumObservations: string;
  responsibleCollectorRole: string;
  responsibleCollectorPersonId: string;
  effectiveStart: string;
  effectiveEnd: string;
  settings: string;
  objectiveId: string;
}

function blankForm(): FormState {
  return {
    instrument: "",
    metricType: "percent_correct",
    unit: "%",
    direction: "increase",
    baselineValue: "",
    baselineAsOf: "",
    baselineNote: "",
    targetValue: "",
    targetBy: "",
    targetNote: "",
    decisionRuleKind: "three_consecutive_above_aimline",
    decisionRuleParams: [{ key: "consecutivePoints", value: "3" }],
    cadencePeriod: "weekly",
    cadencePerPeriod: "1",
    channelIndependent: true,
    channelSupported: false,
    minimumObservations: "6",
    responsibleCollectorRole: "",
    responsibleCollectorPersonId: "",
    effectiveStart: "",
    effectiveEnd: "",
    settings: "",
    objectiveId: "",
  };
}

function coerceParamValue(raw: string): number | string | boolean {
  if (raw === "true") return true;
  if (raw === "false") return false;
  const n = Number(raw);
  return raw.trim() !== "" && !Number.isNaN(n) ? n : raw;
}

function paramsToObject(rows: ParamRow[]): Record<string, number | string | boolean> {
  const out: Record<string, number | string | boolean> = {};
  for (const r of rows) {
    if (!r.key.trim()) continue;
    out[r.key.trim()] = coerceParamValue(r.value);
  }
  return out;
}

export function GoalMeasurementPlanBuilder({
  learnerId,
  goalId,
  fromRecommendationId,
}: {
  learnerId: string;
  goalId: string;
  fromRecommendationId?: string;
}) {
  const [boot, setBoot] = React.useState<"loading" | "ready" | "not_enabled" | "error">("loading");
  const [bootError, setBootError] = React.useState<string | null>(null);
  const [goal, setGoal] = React.useState<GoalDetailWire | null>(null);
  const [versionState, setVersionState] = React.useState<string>("historical");
  const [versionNumber, setVersionNumber] = React.useState<number>(0);
  const [objectives, setObjectives] = React.useState<GoalObjectiveWire[]>([]);
  const [plans, setPlans] = React.useState<MeasurementPlanWire[]>([]);
  const [aiSuggested, setAiSuggested] = React.useState<{ title: string } | null>(null);
  const [form, setForm] = React.useState<FormState>(blankForm());
  const [saving, setSaving] = React.useState(false);
  const [submitIssues, setSubmitIssues] = React.useState<string[]>([]);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [savedNotice, setSavedNotice] = React.useState<string | null>(null);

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

      const [versionResult, objectivesResult, plansResult] = await Promise.all([
        getVersion(goalResult.data.versionId),
        listGoalObjectives(goalId),
        listMeasurementPlans(goalId),
      ]);
      if (!alive) return;
      if (versionResult.status === "success" && versionResult.data) {
        setVersionState(versionResult.data.state);
        setVersionNumber(versionResult.data.versionNumber);
      }
      setObjectives(objectivesResult.status === "success" ? (objectivesResult.data ?? []) : []);
      setPlans(plansResult.status === "success" ? (plansResult.data ?? []) : []);

      if (fromRecommendationId) {
        const recResult = await getRecommendation(fromRecommendationId);
        if (alive && recResult.status === "success" && recResult.data) {
          const patch = recResult.data.patches.find(
            (p) => p.kind === "update_measurement_plan" && "goalId" in p && p.goalId === goalId,
          );
          if (patch && patch.kind === "update_measurement_plan") {
            const draft = patch.to;
            setAiSuggested({ title: recResult.data.title });
            setForm((prev) => ({
              ...prev,
              instrument: draft.instrument,
              metricType: draft.metricType,
              unit: draft.unit,
              direction: draft.direction,
              baselineValue: String(draft.baseline.value),
              baselineAsOf: draft.baseline.asOf,
              baselineNote: draft.baseline.note ?? "",
              targetValue: String(draft.target.value),
              targetBy: draft.target.by,
              targetNote: draft.target.note ?? "",
              decisionRuleKind: draft.decisionRule.kind,
              decisionRuleParams: Object.entries(draft.decisionRule.params).map(([key, value]) => ({
                key,
                value: String(value),
              })),
              cadencePeriod: draft.cadence.period,
              cadencePerPeriod: String(draft.cadence.perPeriod),
              channelIndependent: draft.channels.includes("independent"),
              channelSupported: draft.channels.includes("supported"),
              minimumObservations: String(draft.minimumObservations),
              responsibleCollectorRole: draft.responsibleCollector.role,
              responsibleCollectorPersonId: draft.responsibleCollector.personId ?? "",
              effectiveStart: draft.effectivePeriod.start,
              effectiveEnd: draft.effectivePeriod.end ?? "",
              settings: (draft.settings ?? []).join(", "),
              objectiveId: draft.objectiveId ?? "",
            }));
          }
        }
      }
      setBoot("ready");
    })();
    return () => {
      alive = false;
    };
  }, [goalId, fromRecommendationId]);

  React.useEffect(() => load(), [load]);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSavedNotice(null);
  }

  function buildCandidate(): IepGoalMeasurementPlan {
    const channels: ("independent" | "supported")[] = [
      ...(form.channelIndependent ? (["independent"] as const) : []),
      ...(form.channelSupported ? (["supported"] as const) : []),
    ];
    return {
      unit: form.unit,
      metricType: form.metricType,
      minimumObservations: Number(form.minimumObservations || 0),
      baseline: { value: Number(form.baselineValue || 0), asOf: form.baselineAsOf },
      target: { value: Number(form.targetValue || 0), by: form.targetBy },
      channels,
      decisionRule: { kind: form.decisionRuleKind, params: paramsToObject(form.decisionRuleParams) },
      expectedTrajectory: [],
    } as unknown as IepGoalMeasurementPlan;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    const issues = validateMeasurementPlan(buildCandidate());
    if (issues.length > 0) {
      setSubmitIssues(issues);
      document.getElementById("mp-error-summary")?.focus();
      return;
    }
    setSubmitIssues([]);
    setSaving(true);
    const channels: ("independent" | "supported")[] = [
      ...(form.channelIndependent ? (["independent"] as const) : []),
      ...(form.channelSupported ? (["supported"] as const) : []),
    ];
    const result = await createMeasurementPlan(goalId, {
      objectiveId: form.objectiveId || undefined,
      instrument: form.instrument,
      metricType: form.metricType,
      unit: form.unit,
      direction: form.direction,
      baseline: { value: Number(form.baselineValue), asOf: form.baselineAsOf, note: form.baselineNote || undefined },
      target: { value: Number(form.targetValue), by: form.targetBy, note: form.targetNote || undefined },
      decisionRule: { kind: form.decisionRuleKind, params: paramsToObject(form.decisionRuleParams) },
      cadence: { period: form.cadencePeriod, perPeriod: Number(form.cadencePerPeriod || 1) },
      settings: form.settings ? form.settings.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
      responsibleCollector: {
        role: form.responsibleCollectorRole,
        personId: form.responsibleCollectorPersonId || undefined,
      },
      minimumObservations: Number(form.minimumObservations),
      channels,
      effectivePeriod: { start: form.effectiveStart, end: form.effectiveEnd || undefined },
    });
    setSaving(false);

    if (result.status !== "success" || !result.data) {
      if (result.error?.code === "version_not_draft") {
        setSubmitError(
          `This version is no longer a draft (${result.error.message}) — measurement plans can only be authored while the owning version is a draft. Open the goal's version to confirm its state before retrying.`,
        );
        return;
      }
      const serverIssues = (result.error?.details as { issues?: string[] } | undefined)?.issues;
      if (serverIssues?.length) {
        setSubmitIssues(serverIssues);
        return;
      }
      setSubmitError(result.error?.message ?? "Could not save the measurement plan.");
      return;
    }

    setAiSuggested(null);
    setPlans((prev) => [result.data!, ...prev]);
    setSavedNotice(
      `Saved as plan version ${result.data.planVersion} — recorded as team-entered. Progress will now compute against this plan.`,
    );
  }

  if (boot === "loading") return <div className="p-7"><Loading label="Loading goal builder…" /></div>;
  if (boot === "not_enabled") return <NotEnabledState backHref={`/learners/${learnerId}/iep`} backLabel="Back to IEP overview" />;
  if (boot === "error") {
    return (
      <div className="p-7">
        <ErrorState title="Could not load the goal builder" body={bootError ?? undefined} onRetry={load} />
      </div>
    );
  }
  if (!goal) return null;

  const allIssueCodes = [...new Set(submitIssues)];

  return (
    <div className="mx-auto flex max-w-[820px] flex-col gap-5 p-5 [&_:focus-visible]:outline-action">
      <div className="flex items-center gap-2">
        <Link
          href={`/learners/${encodeURIComponent(learnerId)}/iep`}
          className="inline-flex items-center gap-1 text-xs font-bold text-muted hover:text-ink"
        >
          <ChevronLeft className="size-4" aria-hidden /> Back to IEP overview
        </Link>
      </div>

      <h1 className="font-heading text-xl font-bold text-ink">Goal builder — measurement plan</h1>
      <VersionBanner state={versionState} versionNumber={versionNumber} />

      <section aria-labelledby="goal-heading" className="rounded-input border border-default bg-card p-4">
        <h2 id="goal-heading" className="text-xs font-bold uppercase tracking-wide text-muted">
          {goal.domain}
        </h2>
        <p className="mt-1 text-base font-bold text-ink">{goal.statement}</p>
        <dl className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
          <div>
            <dt className="font-bold text-muted">Baseline</dt>
            <dd className="text-ink-2">{goal.baselineStatement}</dd>
          </div>
          <div>
            <dt className="font-bold text-muted">Target</dt>
            <dd className="text-ink-2">{goal.targetStatement}</dd>
          </div>
        </dl>
      </section>

      {plans.length > 0 && (
        <section aria-labelledby="plan-history-heading" className="flex flex-col gap-2">
          <h2 id="plan-history-heading" className="text-sm font-bold text-ink">
            Measurement plan history
          </h2>
          <div tabIndex={0} role="region" aria-labelledby="plan-history-heading" className="overflow-x-auto rounded-input border border-default focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="bg-surface text-xs font-bold uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-3 py-2">Version</th>
                  <th className="px-3 py-2">Metric</th>
                  <th className="px-3 py-2">Unit</th>
                  <th className="px-3 py-2">Decision rule</th>
                  <th className="px-3 py-2">Effective</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((p) => (
                  <tr key={p.id} className="border-t border-default">
                    <td className="px-3 py-2 font-bold text-ink">v{p.planVersion}{p.id === goal.measurementPlanId ? " (current)" : ""}</td>
                    <td className="px-3 py-2 text-ink-2">{METRIC_TYPE_LABELS[p.metricType] ?? p.metricType}</td>
                    <td className="px-3 py-2 text-ink-2">{p.unit}</td>
                    <td className="px-3 py-2 font-mono text-xs text-muted">{p.decisionRuleKind}</td>
                    <td className="px-3 py-2 text-muted">
                      {p.effectiveStart}
                      {p.effectiveEnd ? ` – ${p.effectiveEnd}` : " – open"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {aiSuggested && (
        <div className="flex items-center gap-2 rounded-input border border-default bg-action/10 px-3.5 py-2.5">
          <ProvenancePill label="ai_proposal" citeCount={1} material={false} />
          <p className="text-xs font-semibold text-ink-2">
            Pre-filled from recommendation &ldquo;{aiSuggested.title}&rdquo;. Review every field — saving records this
            plan as team-entered, not AI-authored.
          </p>
        </div>
      )}

      <form onSubmit={onSubmit} className="flex flex-col gap-4 rounded-input border border-default bg-card p-4" noValidate>
        <h2 className="text-sm font-bold text-ink">
          {aiSuggested ? "Review and accept the measurement plan" : "Author a new measurement plan"}
        </h2>

        {allIssueCodes.length > 0 && (
          <div
            id="mp-error-summary"
            role="alert"
            tabIndex={-1}
            className="rounded-input border border-red-200 bg-red-50 p-3.5 outline-none"
          >
            <p className="text-sm font-bold text-red-700">
              This goal is not measurable yet — {allIssueCodes.length} blocking issue{allIssueCodes.length === 1 ? "" : "s"}:
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              {allIssueCodes.map((code) => {
                const known = MEASUREMENT_PLAN_ISSUE_TEXT[code.replace(/:\d+$/, "")];
                return (
                  <li key={code} className="text-xs font-semibold text-red-700">
                    <a href={known ? `#${known.fieldId}` : undefined} className="underline underline-offset-2">
                      {known?.message ?? code}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {submitError && <FormErrorBanner title="Could not save">{submitError}</FormErrorBanner>}
        {savedNotice && (
          <div role="status" className="rounded-input border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
            {savedNotice}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Field label="Instrument">
            <input className={inputCls} value={form.instrument} onChange={(e) => setField("instrument", e.target.value)} required />
          </Field>
          <Field label="Objective (optional)">
            <select className={inputCls} value={form.objectiveId} onChange={(e) => setField("objectiveId", e.target.value)}>
              <option value="">None — plan applies to the whole goal</option>
              {objectives.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.statement}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Metric type" id="mp-metric-type">
            <select
              className={inputCls}
              value={form.metricType}
              onChange={(e) => {
                const mt = e.target.value as MetricType;
                setField("metricType", mt);
                if (mt === "percent_correct") setField("unit", "%");
              }}
            >
              {METRIC_TYPES.map((m) => (
                <option key={m} value={m}>
                  {METRIC_TYPE_LABELS[m]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Native unit" id="mp-unit" hint='e.g. "%", "wpm", "trials/session" — kept exactly as recorded, never coerced to a generic percentage'>
            <input className={inputCls} value={form.unit} onChange={(e) => setField("unit", e.target.value)} required />
          </Field>

          <Field label="Direction">
            <select className={inputCls} value={form.direction} onChange={(e) => setField("direction", e.target.value as MeasurementDirection)}>
              {DIRECTIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Minimum observations" id="mp-min-observations">
            <input
              type="number"
              min={1}
              className={inputCls}
              value={form.minimumObservations}
              onChange={(e) => setField("minimumObservations", e.target.value)}
              required
            />
          </Field>

          <Field label="Baseline value">
            <input type="number" step="any" className={inputCls} value={form.baselineValue} onChange={(e) => setField("baselineValue", e.target.value)} required />
          </Field>
          <Field label="Baseline as of" id="mp-baseline-asof">
            <input type="date" className={inputCls} value={form.baselineAsOf} onChange={(e) => setField("baselineAsOf", e.target.value)} required />
          </Field>

          <Field label="Target value">
            <input type="number" step="any" className={inputCls} value={form.targetValue} onChange={(e) => setField("targetValue", e.target.value)} required />
          </Field>
          <Field label="Target by" id="mp-target-by">
            <input type="date" className={inputCls} value={form.targetBy} onChange={(e) => setField("targetBy", e.target.value)} required />
          </Field>

          <Field label="Cadence period">
            <select className={inputCls} value={form.cadencePeriod} onChange={(e) => setField("cadencePeriod", e.target.value as FormState["cadencePeriod"])}>
              {CADENCE_PERIODS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Observations per period">
            <input type="number" min={1} className={inputCls} value={form.cadencePerPeriod} onChange={(e) => setField("cadencePerPeriod", e.target.value)} required />
          </Field>

          <Field label="Responsible collector — role">
            <input className={inputCls} value={form.responsibleCollectorRole} onChange={(e) => setField("responsibleCollectorRole", e.target.value)} required />
          </Field>
          <Field label="Responsible collector — person id (optional)">
            <input className={inputCls} value={form.responsibleCollectorPersonId} onChange={(e) => setField("responsibleCollectorPersonId", e.target.value)} />
          </Field>

          <Field label="Effective start">
            <input type="date" className={inputCls} value={form.effectiveStart} onChange={(e) => setField("effectiveStart", e.target.value)} required />
          </Field>
          <Field label="Effective end (optional)">
            <input type="date" className={inputCls} value={form.effectiveEnd} onChange={(e) => setField("effectiveEnd", e.target.value)} />
          </Field>

          <Field label="Settings (comma-separated, optional)">
            <input className={inputCls} value={form.settings} onChange={(e) => setField("settings", e.target.value)} placeholder="general_education_classroom, resource_room" />
          </Field>
        </div>

        <fieldset id="mp-channels" className="rounded-md border border-default p-3">
          <legend className="px-1 text-xs font-bold text-ink-2">
            Channels collected — independent and supported are never merged
          </legend>
          <label className="mt-1 flex min-h-[44px] items-center gap-2 text-sm font-semibold text-ink-2">
            <input type="checkbox" checked={form.channelIndependent} onChange={(e) => setField("channelIndependent", e.target.checked)} />
            Independent (unprompted)
          </label>
          <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-ink-2">
            <input type="checkbox" checked={form.channelSupported} onChange={(e) => setField("channelSupported", e.target.checked)} />
            Supported (with prompt/scaffold)
          </label>
        </fieldset>

        <div id="mp-decision-rule-kind" className="rounded-md border border-default p-3">
          <label htmlFor="drk" className="block text-xs font-bold text-ink-2">
            Decision rule kind — the only pathway to a progress status; there is no universal threshold
          </label>
          <input
            id="drk"
            list="decision-rule-presets"
            className={inputCls}
            value={form.decisionRuleKind}
            onChange={(e) => setField("decisionRuleKind", e.target.value)}
            required
          />
          <datalist id="decision-rule-presets">
            {DECISION_RULE_PRESETS.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>

          <div className="mt-3 flex flex-col gap-2">
            <span className="text-xs font-bold text-ink-2">Decision rule parameters</span>
            {form.decisionRuleParams.map((row, i) => (
              <div key={i} className="flex gap-2">
                <input
                  className={`${inputCls} flex-1`}
                  aria-label={`Parameter ${i + 1} name`}
                  placeholder="parameter name"
                  value={row.key}
                  onChange={(e) => {
                    const next = [...form.decisionRuleParams];
                    next[i] = { ...next[i]!, key: e.target.value };
                    setField("decisionRuleParams", next);
                  }}
                />
                <input
                  className={`${inputCls} flex-1`}
                  aria-label={`Parameter ${i + 1} value`}
                  placeholder="value"
                  value={row.value}
                  onChange={(e) => {
                    const next = [...form.decisionRuleParams];
                    next[i] = { ...next[i]!, value: e.target.value };
                    setField("decisionRuleParams", next);
                  }}
                />
                <button
                  type="button"
                  className="rounded-input border border-default px-2.5 text-xs font-bold text-muted"
                  onClick={() => setField("decisionRuleParams", form.decisionRuleParams.filter((_, idx) => idx !== i))}
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              className="self-start rounded-input border border-default px-2.5 py-1.5 text-xs font-bold text-muted hover:bg-surface"
              onClick={() => setField("decisionRuleParams", [...form.decisionRuleParams, { key: "", value: "" }])}
            >
              + Add parameter
            </button>
          </div>
        </div>

        <button
          type="submit"
          className="mt-1 min-h-[44px] self-start rounded-input bg-action px-4 py-2.5 text-sm font-bold text-action-fg disabled:opacity-60"
          disabled={saving}
        >
          {saving ? "Saving…" : aiSuggested ? "Accept & record as team-entered" : "Save measurement plan"}
        </button>
      </form>

    </div>
  );
}

function Field({
  label,
  id,
  hint,
  children,
}: {
  label: string;
  id?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div id={id}>
      <label className="block text-xs font-bold text-ink-2">
        <span className="block">
          {label}
          {React.isValidElement(children) &&
            (children as React.ReactElement<{ required?: boolean }>).props?.required && (
              <span className="ml-1 font-bold text-muted">(required)</span>
            )}
        </span>
        {children}
      </label>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}
