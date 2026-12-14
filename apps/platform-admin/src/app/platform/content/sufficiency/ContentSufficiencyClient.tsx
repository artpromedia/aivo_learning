"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { SnapshotGrid } from "@/components/platform-admin-a/SnapshotGrid";
import { forecastShortageState, inventoryComplete } from "@/components/platform-admin-a/forecast-evidence";
import { useSectionSource } from "@/components/ui/SectionState";
import { CONTENT_SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { Button, Badge } from "@/components/primitives";
import {
  CONTENT_KINDS,
  CONTENT_RESPONSE_MODES,
  CONFIDENCE_LEVELS,
  REPLENISHMENT_TASK_STATES,
  REVIEWABLE_TASK_STATES,
  type ReplenishmentTaskState,
  createContentSufficiencyScope,
  listContentSufficiencyForecasts,
  listContentSufficiencyScopes,
  listContentSufficiencyTasks,
  getContentSufficiencyScope,
  patchContentSufficiencyScope,
  reviewContentSufficiencyTask,
  runContentSufficiencyForecast,
  type ContentKind,
  type ContentSufficiencyForecast,
  type ContentSufficiencyScope,
  type ReplenishmentTask,
  type ScenarioInput,
  type TaskReviewInput,
} from "@/lib/platform-api/content-sufficiency";
import {
  demandForHorizon,
  excludedStatusCounts,
  filterForecastCells,
  isSufficientForHorizon,
  isValidScenario,
  runOnce,
  submitScenarioOnce,
  taskReviewValidation,
  unknownCoverageShare,
  type ForecastFilters,
} from "@/lib/platform-api/content-sufficiency-view";

type ReadState = "loading" | "empty" | "forbidden" | "unavailable" | "success";
const EMPTY_FILTERS: ForecastFilters = {
  subject: "",
  skill: "",
  prerequisiteBand: "",
  language: "",
  responseMode: "",
};
const DEFAULT_SCENARIO: ScenarioInput = {
  learners: 100,
  sessionsPerWeek: 3,
  itemsPerSession: {
    teaching: 1,
    practice: 2,
    independent_check: 1,
    delayed_transfer_probe: 0,
  },
  maxExposuresPerItem: 3,
  spacedRepetitionShare: 0.2,
  confidence: "low",
};
const readFailure = (result: { status: string; error?: string }): ReadState =>
  result.status === "error" && result.error === "HTTP_403"
    ? "forbidden"
    : "unavailable";

function StatusCard({
  state,
  onRetry,
}: {
  state: "loading" | "empty" | "forbidden" | "unavailable" | "pending";
  onRetry?: () => void;
}) {
  const t = useTranslations("contentSufficiency");
  return (
    <div
      role="status"
      className="rounded-xl border border-plane-200 bg-white p-6 text-sm text-slate-700"
    >
      <p className="font-semibold">{t(`states.${state}`)}</p>
      {onRetry ? (
        <button className="mt-3 underline" onClick={onRetry}>
          {t("actions.retry")}
        </button>
      ) : null}
    </div>
  );
}

export function ContentSufficiencyListClient({ canManage = false }: { canManage?: boolean }) {
  const t = useTranslations("contentSufficiency");
  const router = useRouter();
  const [state, setState] = useState<ReadState>("loading");
  useSectionSource(CONTENT_SOURCE_IDS.sufficiency, { kind: "list", status: state === "loading" ? "loading" : ["success", "empty"].includes(state) ? "ready" : "failed", freshness: ["success", "empty"].includes(state) ? "live" : "unavailable" });
  const [scopes, setScopes] = useState<ContentSufficiencyScope[]>([]);
  const [summary, setSummary] = useState<
    Record<string, ContentSufficiencyForecast | null>
  >({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [scopeKey, setScopeKey] = useState("");
  const [name, setName] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [prerequisiteBand, setPrerequisiteBand] = useState("");
  const [skillId, setSkillId] = useState("");
  const [subject, setSubject] = useState("");
  const [gradeBand, setGradeBand] = useState("");
  const [language, setLanguage] = useState("en");
  const [modes, setModes] = useState<string[]>(["any"]);
  const [accommodations, setAccommodations] = useState("");
  const [scenario, setScenario] = useState<ScenarioInput>(DEFAULT_SCENARIO);

  const load = useCallback(async () => {
    setState("loading");
    setError("");
    const result = await listContentSufficiencyScopes();
    if (result.status !== "success") {
      setState(readFailure(result));
      return;
    }
    setScopes(result.data.scopes);
    setState(result.data.scopes.length ? "success" : "empty");
    const rows = await Promise.all(
      result.data.scopes.map(async (scope) => {
        const forecasts = await listContentSufficiencyForecasts(scope.id);
        return [
          scope.id,
          forecasts.status === "success"
            ? (forecasts.data.forecasts[0] ?? null)
            : null,
        ] as const;
      }),
    );
    setSummary(Object.fromEntries(rows));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const createScope = async (event: FormEvent) => {
    event.preventDefault();
    if (!canManage) return;
    setError("");
    if (
      !scopeKey.trim() ||
      !name.trim() ||
      !skillId.trim() ||
      !subject.trim() ||
      !gradeBand.trim() ||
      !language.trim() ||
      !isValidScenario(scenario)
    ) {
      setError(t("states.validation"));
      return;
    }
    setBusy(true);
    const result = await createContentSufficiencyScope({
      scopeKey: scopeKey.trim(),
      name: name.trim(),
      ...(tenantId.trim() ? { tenantId: tenantId.trim() } : {}),
      targetSkills: [
        {
          skillId: skillId.trim(),
          subject: subject.trim(),
          gradeBand: gradeBand.trim(),
        },
      ],
      ...(prerequisiteBand.trim()
        ? { prerequisiteBand: prerequisiteBand.trim() }
        : {}),
      language: language.trim(),
      responseModes: modes,
      requiredAccommodations: accommodations
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
      scenario,
    });
    setBusy(false);
    if (result.status === "success") {
      router.push(
        `/platform/content/sufficiency/${encodeURIComponent(result.data.scope.id)}`,
      );
      return;
    }
    setError(t("states.unavailable"));
  };

  return (
    <div className="space-y-6">
      {state === "loading" ? <StatusCard state="loading" /> : null}
      {state === "forbidden" ? <StatusCard state="forbidden" /> : null}
      {state === "unavailable" ? (
        <StatusCard state="unavailable" onRetry={() => void load()} />
      ) : null}
      {state === "empty" ? <StatusCard state="empty" /> : null}
      {error ? (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </p>
      ) : null}
      {scopes.length > 0 ? (
        <SnapshotGrid sourceId={CONTENT_SOURCE_IDS.sufficiency} heading={t("list.scopes")} asOf={null} rows={scopes} emptyTitle={t("states.empty")} emptyBody={t("subtitle")} columns={[
          { key: "name", label: t("list.columns.name"), cardRole: "title", cell: (scope) => <Link className="font-semibold underline" href={`/platform/content/sufficiency/${encodeURIComponent(scope.id)}`}>{scope.name}</Link> },
          { key: "scopeKey", label: t("list.columns.scopeKey"), cell: (scope) => <code>{scope.scopeKey}</code> },
          { key: "language", label: t("list.columns.language"), cell: (scope) => scope.language },
          { key: "tenant", label: t("list.columns.tenant"), cell: (scope) => scope.tenantId ?? t("list.global") },
          { key: "shortage", label: t("list.columns.firstShortage"), cardRole: "badge", cell: (scope) => {
            const forecast = summary[scope.id], status = forecastShortageState(forecast);
            return <Badge tone={status === "unknown" ? "neutral" : status === "shortage" ? "warn" : "ok"}>{status === "unknown" ? t("forecast.partialInventory") : status === "shortage" ? t("forecast.day", { day: forecast!.firstShortage!.day }) : t("forecast.noShortage")}</Badge>;
          } },
          { key: "confidence", label: t("list.columns.confidence"), cell: (scope) => summary[scope.id] ? t(`confidence.${summary[scope.id]!.confidence}`) : t("forecast.unknown") },
        ]} />
      ) : null}
      {canManage && (state === "success" || state === "empty") ? (
        <section className="rounded-xl border border-plane-200 bg-white p-5">
          <h2 className="font-semibold">{t("list.newScope")}</h2>
          <form
            className="mt-4 grid gap-3 md:grid-cols-2"
            onSubmit={createScope}
          >
            <label>
              {t("form.scopeKey")}
              <input
                required
                value={scopeKey}
                onChange={(e) => setScopeKey(e.target.value)}
                className="mt-1 block w-full rounded border p-2"
              />
            </label>
            <label>
              {t("form.name")}
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 block w-full rounded border p-2"
              />
            </label>
            <label>
              {t("form.tenantId")}
              <input
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                className="mt-1 block w-full rounded border p-2"
              />
            </label>
            <label>
              {t("form.language")}
              <input
                required
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="mt-1 block w-full rounded border p-2"
              />
            </label>
            <label>
              {t("form.skillId")}
              <input
                required
                value={skillId}
                onChange={(e) => setSkillId(e.target.value)}
                className="mt-1 block w-full rounded border p-2"
              />
            </label>
            <label>
              {t("form.subject")}
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="mt-1 block w-full rounded border p-2"
              />
            </label>
            <label>
              {t("form.gradeBand")}
              <input
                required
                value={gradeBand}
                onChange={(e) => setGradeBand(e.target.value)}
                className="mt-1 block w-full rounded border p-2"
              />
            </label>
            <label>
              {t("form.prerequisiteBand")}
              <input
                value={prerequisiteBand}
                onChange={(e) => setPrerequisiteBand(e.target.value)}
                className="mt-1 block w-full rounded border p-2"
              />
            </label>
            <label>
              {t("form.responseModes")}
              <select
                multiple
                value={modes}
                onChange={(e) =>
                  setModes(
                    Array.from(
                      e.currentTarget.selectedOptions,
                      (option) => option.value,
                    ),
                  )
                }
                className="mt-1 block w-full rounded border p-2"
              >
                {CONTENT_RESPONSE_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("form.accommodations")}
              <input
                value={accommodations}
                onChange={(e) => setAccommodations(e.target.value)}
                className="mt-1 block w-full rounded border p-2"
              />
            </label>
            <ScenarioFields
              scenario={scenario}
              setScenario={setScenario}
              t={t}
            />
            <div className="md:col-span-2">
              <Button type="submit" disabled={busy}>
                {busy ? t("states.pending") : t("actions.createScope")}
              </Button>
            </div>
          </form>
        </section>
      ) : null}
      <p className="text-sm text-slate-600">{t("planningNotice")}</p>
    </div>
  );
}

function ScenarioFields({
  disabled = false,
  scenario,
  setScenario,
  t,
}: {
  disabled?: boolean;
  scenario: ScenarioInput;
  setScenario: (value: ScenarioInput) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  const numberField = (
    key: keyof ScenarioInput,
    value: number,
    min: number,
    max?: number,
  ) => (
    <label key={key}>
      {t(`scenario.${key}`)}
      <input
        type="number"
        required
        min={min}
        max={max}
        step={key === "learners" || key === "maxExposuresPerItem" ? "1" : "any"}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) =>
          setScenario({
            ...scenario,
            [key]:
              e.currentTarget.value === ""
                ? Number.NaN
                : e.currentTarget.valueAsNumber,
          })
        }
        className="mt-1 block w-full rounded border p-2"
      />
    </label>
  );
  return (
    <fieldset disabled={disabled} className="grid gap-3 rounded border p-3 md:col-span-2 md:grid-cols-3">
      <legend className="px-1">{t("scenario.title")}</legend>
      {numberField("learners", scenario.learners, 0)}
      {numberField("sessionsPerWeek", scenario.sessionsPerWeek, 0)}
      {numberField("maxExposuresPerItem", scenario.maxExposuresPerItem, 1)}
      {numberField(
        "spacedRepetitionShare",
        scenario.spacedRepetitionShare,
        0,
        1,
      )}
      {CONTENT_KINDS.map((kind) => (
        <label key={kind}>
          {t(`kinds.${kind}`)}
          <input
            type="number"
            required
            min="0"
            step="any"
            value={
              Number.isFinite(scenario.itemsPerSession[kind])
                ? scenario.itemsPerSession[kind]
                : ""
            }
            onChange={(e) =>
              setScenario({
                ...scenario,
                itemsPerSession: {
                  ...scenario.itemsPerSession,
                  [kind]:
                    e.currentTarget.value === ""
                      ? Number.NaN
                      : e.currentTarget.valueAsNumber,
                },
              })
            }
            className="mt-1 block w-full rounded border p-2"
          />
        </label>
      ))}
      <label>
        {t("scenario.confidence")}
        <select
          value={scenario.confidence ?? "low"}
          onChange={(e) =>
            setScenario({
              ...scenario,
              confidence: e.target.value as ScenarioInput["confidence"],
            })
          }
          className="mt-1 block w-full rounded border p-2"
        >
          {CONFIDENCE_LEVELS.map((value) => (
            <option key={value} value={value}>
              {t(`confidence.${value}`)}
            </option>
          ))}
        </select>
      </label>
    </fieldset>
  );
}

export function ContentSufficiencyDetailClient({
  scopeId,
  canManage,
}: {
  scopeId: string;
  canManage: boolean;
}) {
  const t = useTranslations("contentSufficiency");
  const copy = useTranslations("paA.sufficiency");
  const common = useTranslations("platformB.common");
  const forecastLock = useRef(false);
  const [state, setState] = useState<ReadState>("loading");
  const [scope, setScope] = useState<ContentSufficiencyScope | null>(null);

  const [scenario, setScenario] = useState<ScenarioInput>(DEFAULT_SCENARIO);
  const [forecasts, setForecasts] = useState<ContentSufficiencyForecast[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [tasks, setTasks] = useState<ReplenishmentTask[]>([]);
  const [reviewState, setReviewState] = useState("");
  const [filters, setFilters] = useState<ForecastFilters>(EMPTY_FILTERS);
  const [horizon, setHorizon] = useState<30 | 60 | 90>(30);
  const [busy, setBusy] = useState(false);
  const [taskBusy, setTaskBusy] = useState("");
  const [stale, setStale] = useState(false);
  const preserveScenario = useRef(false);
  const [message, setMessage] = useState("");
  const [reviewDrafts, setReviewDrafts] = useState<
    Record<
      string,
      {
        state: string;
        note: string;
        ownerId: string;
        approvedSupply: string;
        expectedConfidence: string;
        alternativeKind: string;
        alternativeRef: string;
      }
    >
  >({});

  const load = useCallback(async () => {
    setState("loading");
    setStale(false);
    setMessage("");
    const [scopeResult, forecastResult, taskResult] = await Promise.all([
      getContentSufficiencyScope(scopeId),
      listContentSufficiencyForecasts(scopeId),
      listContentSufficiencyTasks(
        scopeId,
        (reviewState || undefined) as ReplenishmentTaskState | undefined,
      ),
    ]);
    if (scopeResult.status !== "success") {
      setState(
        scopeResult.status === "error" && scopeResult.error === "HTTP_404"
          ? "empty"
          : readFailure(scopeResult),
      );
      return;
    }
    if (
      forecastResult.status !== "success" ||
      taskResult.status !== "success"
    ) {
      const failed =
        forecastResult.status !== "success" ? forecastResult : taskResult;
      setState(readFailure(failed));
      return;
    }
    if (!scopeResult.data.scope) {
      setState("empty");
      return;
    }
    setScope(scopeResult.data.scope);
    if (!preserveScenario.current) setScenario(scopeResult.data.scope.scenario);
    preserveScenario.current = false;
    setForecasts(forecastResult.data.forecasts);
    setSelectedId((current) =>
      current &&
      forecastResult.data.forecasts.some((item) => item.id === current)
        ? current
        : (forecastResult.data.forecasts[0]?.id ?? ""),
    );
    setTasks(taskResult.data.tasks);
    setState("success");
  }, [scopeId, reviewState]);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedForecast =
    forecasts.find((item) => item.id === selectedId) ?? null;
  useSectionSource(CONTENT_SOURCE_IDS.sufficiency, { kind: "list", status: state === "loading" ? "loading" : state === "success" ? "ready" : "failed", freshness: state !== "success" ? "unavailable" : stale ? "stale" : selectedForecast && !inventoryComplete(selectedForecast) ? "partial" : "live" });
  const filteredCells = useMemo(
    () =>
      selectedForecast && scope
        ? filterForecastCells(selectedForecast.cells, scope, filters)
        : [],
    [selectedForecast, scope, filters],
  );
  const grouped = useMemo(
    () =>
      Object.fromEntries(
        CONTENT_KINDS.map((kind) => [
          kind,
          filteredCells.filter((cell) => cell.kind === kind),
        ]),
      ),
    [filteredCells],
  );

  const saveScenario = async (event: FormEvent) => {
    event.preventDefault();
    if (!canManage) return;
    if (stale || !scope || !isValidScenario(scenario)) {
      setMessage(t("states.validation"));
      return;
    }
    setBusy(true);
    try {
      const result = await submitScenarioOnce(
        scope,
        scenario,
        patchContentSufficiencyScope,
      );
      if (result.status === "success") {
        setScope(result.data.scope);
        setScenario(result.data.scope.scenario);
        setMessage(t("states.saved"));
      } else if (result.status === "error" && result.code === "STALE_VERSION") {
        preserveScenario.current = true;
        setStale(true);
        setMessage("");
      } else setMessage(t("states.unavailable"));
    } catch {
      setMessage(t("states.unavailable"));
    } finally {
      setBusy(false);
    }
  };

  const runForecast = () =>
    runOnce(forecastLock, async () => {
      if (!canManage || stale || !scope) return;
      setBusy(true);
      setMessage(t("states.pending"));
      const result = await runContentSufficiencyForecast(
        scope.id,
        scope.version,
      );
      setBusy(false);
      if (result.status === "success") {
        setMessage(t("states.forecastReady"));
        await load();
        setSelectedId(result.data.forecast.id);
      } else if (result.status === "error" && result.code === "STALE_VERSION") {
        preserveScenario.current = true;
        setStale(true);
        setMessage("");
      } else setMessage(t("states.unavailable"));
    });

  const updateDraft = (taskId: string, field: string, value: string) => {
    setReviewDrafts((current) => ({
      ...current,
      [taskId]: {
        state: current[taskId]?.state ?? "in_review",
        note: current[taskId]?.note ?? "",
        ownerId: current[taskId]?.ownerId ?? "",
        approvedSupply: current[taskId]?.approvedSupply ?? "",
        expectedConfidence: current[taskId]?.expectedConfidence ?? "",
        alternativeKind: current[taskId]?.alternativeKind ?? "",
        alternativeRef: current[taskId]?.alternativeRef ?? "",
        [field]: value,
      },
    }));
  };
  const reviewTask = async (task: ReplenishmentTask) => {
    if (!canManage || stale) return;
    const draft = reviewDrafts[task.id] ?? {
      state: "in_review",
      note: "",
      ownerId: "",
      approvedSupply: "",
      expectedConfidence: "",
      alternativeKind: "",
      alternativeRef: "",
    };
    const input: Partial<TaskReviewInput> = {
      reviewState: draft.state as TaskReviewInput["reviewState"],
      note: draft.note,
      ...(draft.ownerId.trim() ? { ownerId: draft.ownerId.trim() } : {}),
      ...(draft.approvedSupply !== ""
        ? { approvedSupply: Number(draft.approvedSupply) }
        : {}),
      ...(draft.expectedConfidence !== ""
        ? { expectedConfidence: Number(draft.expectedConfidence) }
        : {}),
      ...(draft.alternativeKind || draft.alternativeRef
        ? {
            alternative: {
              kind: draft.alternativeKind,
              ref: draft.alternativeRef,
            },
          }
        : {}),
    };
    const invalid = taskReviewValidation(input, task.alternative !== null);
    if (invalid) {
      setMessage(t(`tasks.validation.${invalid}`));
      return;
    }
    setTaskBusy(task.id);
    const result = await reviewContentSufficiencyTask(
      task.id,
      input as TaskReviewInput,
    );
    setTaskBusy("");
    if (result.status === "success") {
      setTasks((current) =>
        current.map((row) => (row.id === task.id ? result.data.task : row)),
      );
      setMessage(t("states.saved"));
    } else setMessage(t("states.unavailable"));
  };

  if (state !== "success" || !scope)
    return (
      <StatusCard
        state={state === "success" ? "empty" : state}
        onRetry={state === "unavailable" ? () => void load() : undefined}
      />
    );

  const excluded = selectedForecast
    ? excludedStatusCounts(selectedForecast.cells)
    : {};
  return (
    <div className="space-y-6">
      <Link href="/platform/content/sufficiency" className="text-sm underline">
        {t("actions.back")}
      </Link>
      {stale ? (
        <div
          role="alert"
          className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950"
        >
          <span>{t("states.stale")}</span>
          <button
            className="font-semibold underline"
            onClick={() => void load()}
          >
            {t("actions.reloadLatest")}
          </button>
        </div>
      ) : null}
      {message ? (
        <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm">
          {message}
        </p>
      ) : null}
      <section className="rounded-xl border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">
              {t("scenario.title")}: {scope.name}
            </h2>
            <p className="text-xs text-slate-500">
              {scope.scopeKey} | v{scope.version}
            </p>
          </div>
          {canManage ? (
            <button
              disabled={busy || stale}
              onClick={() => void runForecast()}
              className="rounded bg-indigo-700 px-4 py-2 text-white disabled:opacity-50"
            >
              {busy ? t("states.pending") : t("actions.runForecast")}
            </button>
          ) : null}
        </div>
        {canManage ? (
          <form className="mt-4" onSubmit={saveScenario}>
            <ScenarioFields scenario={scenario} setScenario={setScenario} t={t} />
            <Button type="submit" disabled={busy || stale} className="mt-3">
              {t("actions.saveScenario")}
            </Button>
          </form>
        ) : (
          <div className="mt-4">
            <ScenarioFields scenario={scenario} setScenario={setScenario} t={t} disabled />
          </div>
        )}
      </section>
      <section className="rounded-xl border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">{t("forecast.title")}</h2>
          <div className="flex gap-2">
            <select
              aria-label={t("forecast.history")}
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="rounded border p-2"
            >
              {forecasts.map((forecast) => (
                <option key={forecast.id} value={forecast.id}>
                  {t("forecast.runLabel", {
                    run: forecast.runNo,
                    version: forecast.scopeVersion,
                  })}
                </option>
              ))}
            </select>
            {[30, 60, 90].map((days) => (
              <button
                type="button"
                key={days}
                aria-pressed={horizon === days}
                onClick={() => setHorizon(days as 30 | 60 | 90)}
                className={`rounded border px-3 py-1 ${horizon === days ? "bg-indigo-700 text-white" : ""}`}
              >
                {days}
              </button>
            ))}
          </div>
        </div>
        {!selectedForecast ? (
          <p className="mt-3 text-sm">{t("forecast.noForecast")}</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-slate-600">
              {t("forecast.planningNotice")}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              {t("forecast.createdAt")}:{" "}
              {new Intl.DateTimeFormat(undefined, {
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(selectedForecast.createdAt))}{" "}
              | {t("forecast.asOf")}:{" "}
              {selectedForecast.asOf
                ? new Intl.DateTimeFormat(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(selectedForecast.asOf))
                : "-"}{" "}
              | {t("forecast.digest")}: {selectedForecast.digest} |{" "}
              {t("forecast.engine")}: {selectedForecast.engineVersion}
            </p>
            <div className="mt-4 grid gap-2 md:grid-cols-5">
              {(
                [
                  "subject",
                  "skill",
                  "prerequisiteBand",
                  "language",
                  "responseMode",
                ] as const
              ).map((key) => (
                <label key={key} className="text-xs">
                  {t(`filters.${key}`)}
                  <input
                    value={filters[key]}
                    onChange={(e) =>
                      setFilters({ ...filters, [key]: e.target.value })
                    }
                    className="mt-1 block w-full rounded border p-2 text-sm"
                  />
                </label>
              ))}
            </div>
            {CONTENT_KINDS.map((kind) => (
              <div
                key={kind}
                tabIndex={0}
                role="region"
                aria-label={common("tableRegion")}
                className="mt-5 overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              >
                <h3 className="mb-2 font-semibold">{t(`kinds.${kind}`)}</h3>
                <SnapshotGrid sourceId={CONTENT_SOURCE_IDS.sufficiency} asOf={selectedForecast.asOf} heading={t(`kinds.${kind}`)} rows={grouped[kind].map((cell, index) => ({ ...cell, id: `${cell.skillId}:${cell.language}:${cell.responseMode}:${index}` }))} emptyTitle={t("forecast.noCells")} emptyBody={t("forecast.planningNotice")} columns={[
                  { key: "skill", label: t("forecast.skill"), cardRole: "title", cell: (cell) => <div>{t("forecast.dimensions", { grade: scope.targetSkills.filter((target) => target.skillId === cell.skillId).map((target) => target.gradeBand).join(", ") || t("forecast.unknown"), skill: cell.skillId, language: cell.language, mode: cell.responseMode })}{!isSufficientForHorizon(cell, horizon) && <Link className="block underline" href="/platform/content#pack-details">{t("tasks.openContentReview")}</Link>}</div> },
                  { key: "eligible", label: t("forecast.eligibleDemand"), align: "right", cell: (cell) => <span>{inventoryComplete(selectedForecast) ? cell.eligible : t("forecast.unknown")} / {demandForHorizon(cell, horizon)}</span> },
                  { key: "repeat", label: t("forecast.repeatCapacity"), align: "right", cell: (cell) => inventoryComplete(selectedForecast) ? cell.eligible * scope.scenario.maxExposuresPerItem : t("forecast.unknown") },
                  { key: "shortage", label: t("forecast.shortageWindow"), cardRole: "badge", cell: (cell) => <Badge tone={!inventoryComplete(selectedForecast) ? "neutral" : cell.firstInsufficientDay == null ? "ok" : "warn"}>{!inventoryComplete(selectedForecast) ? t("forecast.partialInventory") : cell.firstInsufficientDay == null ? t("forecast.noShortage") : t("forecast.day", { day: cell.firstInsufficientDay })}</Badge> },
                ]} />
              </div>
            ))}
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="font-semibold">{t("forecast.assumptions")}</h3>
                <ul className="list-disc pl-5 text-sm">
                  {selectedForecast.assumptions.map((item, i) => (
                    <li key={i}>{item.detail}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold">{t("forecast.unknowns")}</h3>
                <p className="text-sm">
                  {unknownCoverageShare(selectedForecast) == null ? t("forecast.unknown") : t("forecast.unknownCoverage", {
                    percent: Math.round(unknownCoverageShare(selectedForecast)! * 100),
                  })}
                </p>
                <ul className="list-disc pl-5 text-sm">
                  {selectedForecast.unknowns.map((item, i) => (
                    <li key={i}>{item.detail}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold">{t("forecast.confidence")}</h3>
                <p>
                  {t(`confidence.${selectedForecast.confidence}`)} |{" "}
                  {t(`coverage.${selectedForecast.coverage}`)}
                </p>
              </div>
              <div>
                <h3 className="font-semibold">{t("forecast.risks")}</h3>
                <ul className="list-disc pl-5 text-sm">
                  {selectedForecast.risks.map((risk, i) => (
                    <li key={i}>{risk.detail}</li>
                  ))}
                </ul>
              </div>
              <div className="md:col-span-2">
                <h3 className="font-semibold">
                  {t("forecast.inventoryStatus")}
                </h3>
                <p className="text-sm">
                  {!inventoryComplete(selectedForecast) ? t("forecast.partialInventory") : t("forecast.eligibleAcrossCells", {
                    count: selectedForecast.cells.reduce(
                      (sum, cell) => sum + cell.eligible,
                      0,
                    ),
                  })}
                </p>
                {Object.keys(excluded).length ? (
                  <ul className="mt-1 list-disc pl-5 text-sm">
                    {Object.entries(excluded).map(([reason, count]) => {
                      const known = [
                        "quarantined",
                        "unreviewed_generation",
                        "unreviewed",
                        "license_expired",
                        "license_unknown",
                        "withdrawn",
                      ].includes(reason);
                      return (
                        <li key={reason}>
                          {known
                            ? t(`inventory.${reason}`)
                            : t("inventory.other")}
                          : {count}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-600">
                    {t("forecast.noStatusBreakdown")}
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </section>
      <section className="rounded-xl border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">{t("tasks.title")}</h2>
          <select
            aria-label={copy("reviewState")}
            value={reviewState}
            onChange={(e) => setReviewState(e.target.value)}
            className="rounded-md border p-2"
          >
            <option value="">{t("tasks.allStates")}</option>
            {REPLENISHMENT_TASK_STATES.map((value) => (
              <option key={value} value={value}>
                {t(`taskStates.${value}`)}
              </option>
            ))}
          </select>
        </div>
        {tasks.length === 0 ? (
          <p className="mt-3 text-sm">{t("tasks.empty")}</p>
        ) : (
          <div className="mt-3 space-y-4">
            {tasks.map((task) => {
              const draft = reviewDrafts[task.id] ?? {
                state: "in_review",
                note: "",
                ownerId: "",
                approvedSupply: "",
                expectedConfidence: "",
                alternativeKind: "",
                alternativeRef: "",
              };
              return (
                <article key={task.id} className="rounded-lg border p-4">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <h3 className="font-semibold">
                        {task.skillId} | {t(`kinds.${task.kind}`)}
                      </h3>
                      <p className="text-xs">
                        {t(`taskStates.${task.reviewState}`)} | {task.language}{" "}
                        | {task.responseMode} | {task.shortfall}
                      </p>
                    </div>
                    <Link
                      className="text-sm underline"
                      href="/platform/content?tab=In%20review"
                    >
                      {t("tasks.openContentReview")}
                    </Link>
                  </div>
                  {canManage ? (
                    <div className="mt-3 grid gap-2 md:grid-cols-3">
                      <select
                        aria-label={copy("reviewState")}
                        value={draft.state}
                        onChange={(e) =>
                          updateDraft(task.id, "state", e.target.value)
                        }
                        className="rounded border p-2"
                      >
                        {REVIEWABLE_TASK_STATES.map((value) => (
                          <option key={value} value={value}>
                            {t(`taskStates.${value}`)}
                          </option>
                        ))}
                      </select>
                      <input
                        aria-label={t("tasks.ownerId")}
                        placeholder={t("tasks.ownerId")}
                        value={draft.ownerId}
                        onChange={(e) =>
                          updateDraft(task.id, "ownerId", e.target.value)
                        }
                        className="rounded border p-2"
                      />
                      <input
                        aria-label={t("tasks.approvedSupply")}
                        type="number"
                        min="0"
                        step="1"
                        placeholder={t("tasks.approvedSupply")}
                        value={draft.approvedSupply}
                        onChange={(e) =>
                          updateDraft(task.id, "approvedSupply", e.target.value)
                        }
                        className="rounded border p-2"
                      />
                      <input
                        aria-label={t("tasks.expectedConfidence")}
                        type="number"
                        min="0"
                        max="1"
                        step="any"
                        placeholder={t("tasks.expectedConfidence")}
                        value={draft.expectedConfidence}
                        onChange={(e) =>
                          updateDraft(
                            task.id,
                            "expectedConfidence",
                            e.target.value,
                          )
                        }
                        className="rounded border p-2"
                      />
                      {draft.state === "routed_alternative" ? (
                        <>
                          <input
                            aria-label={t("tasks.alternativeKind")}
                            placeholder={t("tasks.alternativeKind")}
                            value={draft.alternativeKind}
                            onChange={(e) =>
                              updateDraft(
                                task.id,
                                "alternativeKind",
                                e.target.value,
                              )
                            }
                            className="rounded border p-2"
                          />
                          <input
                            aria-label={t("tasks.alternativeRef")}
                            placeholder={t("tasks.alternativeRef")}
                            value={draft.alternativeRef}
                            onChange={(e) =>
                              updateDraft(
                                task.id,
                                "alternativeRef",
                                e.target.value,
                              )
                            }
                            className="rounded border p-2"
                          />
                        </>
                      ) : null}
                      <textarea
                        aria-label={t("tasks.note")}
                        placeholder={t("tasks.note")}
                        value={draft.note}
                        onChange={(e) =>
                          updateDraft(task.id, "note", e.target.value)
                        }
                        className="rounded border p-2 md:col-span-2"
                      />
                      <Button
                        disabled={stale || taskBusy === task.id}
                        onClick={() => void reviewTask(task)}
                      >
                        {taskBusy === task.id
                          ? t("states.pending")
                          : t("tasks.submitReview")}
                      </Button>
                    </div>
                  ) : task.reviewNote ? (
                    <p className="mt-2 text-sm">{task.reviewNote}</p>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
