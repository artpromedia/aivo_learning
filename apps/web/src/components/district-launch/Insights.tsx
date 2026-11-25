"use client";

import * as React from "react";
import {
  readJob, defaultFilters, InsightsFault, metricDefinitions, browserInsights,
  type BoardJob, type Cell, type Dimension, type ExportFormat, type FilterOption,
  type InsightFilters, type InsightScreen, type InsightScope, type InsightSnapshot,
  type InsightsAdapter, type MetricId,
} from "./InsightsContract";

export interface InsightsProps {
  screen: InsightScreen;
  scopeId?: string | null;
  adapter?: InsightsAdapter;
  boardHref?: string;
  setupHref?: string;
  dashboardHref?: string;
  snapshotId?: string | null;
}
const numbers = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
export function displayMeasure(cell?: Cell) {
  if (!cell || cell.status === "unavailable") return "Unavailable";
  if (cell.status === "suppressed") return "Group too small to show";
  if (cell.status === "incomparable") return "No comparable assessment pair";
  if (cell.status !== "measured") return "Unavailable";
  const value = numbers.format(cell.value);
  return cell.denominator !== undefined ? `${value} / ${numbers.format(cell.denominator)}` : `${value}${cell.unit ? " " + cell.unit : ""}`;
}
function message(error: unknown) {
  switch (error instanceof InsightsFault ? error.kind : "failure") {
    case "permission": return "Your account does not have permission to view this report.";
    case "expired": return "This report has expired. Open insights to request a current snapshot.";
    case "unavailable": return "Verified district reporting is unavailable. Contact your district implementation administrator for reporting status.";
    case "invalid": return "A verified report for this scope could not be loaded.";
    default: return "Reporting could not be reached. Try again.";
  }
}
function selectCell(snapshot: InsightSnapshot, metricId: MetricId, dimension: Dimension = "summary", groupId = "") {
  return snapshot.rows.find(row => row.metricId === metricId && row.dimension === dimension && row.groupId === groupId);
}
function groups(snapshot: InsightSnapshot, dimension: Dimension): FilterOption[] {
  const entries = new Map<string, string>();
  snapshot.rows.forEach(row => { if (row.dimension === dimension) entries.set(row.groupId, row.groupLabel); });
  return Array.from(entries, ([id, label]) => ({ id, label }));
}
function Definitions() {
  return <details><summary>How these numbers are calculated</summary><div className="tableWrap"><table>
    <thead><tr><th scope="col">Measure</th><th scope="col">Counting rule</th></tr></thead>
    <tbody>{Object.entries(metricDefinitions).map(([id,[label,rule]]) => <tr key={id}><th scope="row">{label}</th><td>{rule}</td></tr>)}</tbody>
  </table></div></details>;
}
function HowAivoWorks() {
  return <section className="card"><h2>How Aivo works</h2><p>Discovery records what a learner can do in each tested domain.
    A verified parent or assigned teacher reviews the results before the profile guides personalized lessons.
    The homework coach asks guiding questions while the learner supplies the answer.</p><Definitions /></section>;
}
function FilterBar({ snapshot, onChange }: { snapshot: InsightSnapshot; onChange: (filters: InsightFilters) => void }) {
  const labels = { school: "School", grade: "Grade", subject: "Subject", window: "Reporting window" };
  const defaults = { school: "All schools", grade: "All grades", subject: "All subjects", window: "Last four completed weeks" };
  return <div className="filters" aria-label="Reporting filters">{(Object.keys(labels) as (keyof InsightFilters)[]).map(key => {
    if (key === "school" && snapshot.scope.kind === "school") return <div key={key} className="field"><span>School</span><strong>{snapshot.scope.label}</strong></div>;
    return <label key={key} className="field">{labels[key]}<select value={snapshot.filters[key]}
      onChange={e => onChange({ ...snapshot.filters, [key]: e.currentTarget.value, ...(key === "school" ? { grade: "" } : {}) })}>
      <option value="">{defaults[key]}</option>{snapshot.options[key].map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
    </select></label>;
  })}</div>;
}
function Tiles({ title, metrics, snapshot }: { title: string; metrics: MetricId[]; snapshot: InsightSnapshot }) {
  return <section className="card"><h2>{title}</h2><div className="tiles">{metrics.map(id => {
    const cell = selectCell(snapshot, id);
    const pooled = id === "seats" && snapshot.scope.kind === "school" && (!cell || cell.status === "unavailable");
    return <div className="tile" key={id}><span className="mini">{metricDefinitions[id][0]}</span>
      <strong className="metric">{pooled ? "District-managed" : displayMeasure(cell)}</strong><small>
        {pooled ? "No separate campus allocation is available." : metricDefinitions[id][1]}</small></div>;
  })}</div></section>;
}
function Breakdown({ title, dimension, snapshot, metrics, drill }: {
  title: string; dimension: Dimension; snapshot: InsightSnapshot; metrics: MetricId[]; drill?: (id: string) => void;
}) {
  const items = groups(snapshot, dimension);
  return <section className="card"><h2>{title}</h2>{items.length === 0 ? <p>No publishable breakdown is available.</p> :
    <div className="tableWrap"><table><caption className="sub">{dimension === "subject" ? snapshot.period.comparison : snapshot.period.usage}</caption>
      <thead><tr><th scope="col">{dimension === "week" ? "Week" : dimension === "subject" ? "Subject" : dimension === "school" ? "School" : "Grade"}</th>
        {metrics.map(id => <th key={id} scope="col">{metricDefinitions[id][0]}</th>)}{drill && <th scope="col">Explore</th>}</tr></thead>
      <tbody>{items.map(item => {
        const drillable = drill && snapshot.options[dimension === "school" ? "school" : "grade"].some(option => option.id === item.id)
          && metrics.some(id => selectCell(snapshot, id, dimension, item.id)?.status === "measured");
        return <tr key={item.id}><th scope="row">{item.label}</th>{metrics.map(id => <td key={id}>{displayMeasure(selectCell(snapshot, id, dimension, item.id))}</td>)}
          {drill && <td>{drillable ? <button type="button" className="link" onClick={() => drill(item.id)}>View {item.label}</button> : "Unavailable"}</td>}</tr>;
      })}</tbody></table></div>}</section>;
}
function WeeklyParticipation({ snapshot }: { snapshot: InsightSnapshot }) {
  const weeks = groups(snapshot, "week");
  return <section className="card"><h2>Weekly active learners</h2>{weeks.length === 0 ? <p>No publishable weekly trend is available.</p> :
    <div className="chart">{weeks.map(week => {
      const cell = selectCell(snapshot, "learners", "week", week.id);
      const fraction = cell?.status === "measured" && typeof cell.denominator === "number" && cell.denominator > 0
        ? Math.min(100, Math.max(0, cell.value * 100 / cell.denominator)) : null;
      return <div className="barrow" key={week.id}><span>{week.label}</span><div aria-hidden="true">
        {fraction !== null && <i style={{width: fraction + "%"}} />}</div><strong>{displayMeasure(cell)}</strong></div>;
    })}</div>}
    <details><summary>View weekly participation as a table</summary>
      <Breakdown title="Learners and publishing teachers" dimension="week" metrics={["learners","teachers"]} snapshot={snapshot} />
    </details></section>;
}
function SnapshotMeta({ snapshot }: { snapshot: InsightSnapshot }) {
  return <div className="notice"><strong>{snapshot.scope.label}</strong><p>Usage: {snapshot.period.usage} · {snapshot.period.timezone}<br />
    Learning comparison: {snapshot.period.comparison}<br />Data through <time dateTime={snapshot.dataAsOf}>{snapshot.dataAsOf}</time> · Definitions {snapshot.definitionVersion}</p>
    {snapshot.status === "partial" && <p role="status">Some data is delayed or incomplete. Coverage accompanies the figures available for publication.</p>}</div>;
}

function BoardExport({ snapshot, scope, adapter }: { snapshot: InsightSnapshot; scope: InsightScope; adapter: InsightsAdapter }) {
  const [format, setFormat] = React.useState<ExportFormat>("pdf");
  const [job, setJob] = React.useState<BoardJob | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [refresh, setRefresh] = React.useState(0);
  const pending = React.useRef<AbortController | null>(null);
  const keys = React.useRef<Partial<Record<ExportFormat, string>>>({});
  const retriedJob = React.useRef<string | null>(null);
  React.useEffect(() => () => { pending.current?.abort(); }, []);
  React.useEffect(() => {
    if (!job || (job.status !== "queued" && job.status !== "generating")) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void adapter.pollExport(scope, job, controller.signal).then(next => {
        if (!controller.signal.aborted) { setError(null); setJob(readJob(next, job.snapshotId, job.format, job.id)); }
      }).catch(err => { if (!controller.signal.aborted) setError(message(err)); });
    }, 1800);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [adapter, scope, job, refresh]);
  async function request(action: "create" | "download") {
    if (pending.current || busy || !snapshot.boardExportAllowed) return;
    const controller = new AbortController();
    pending.current = controller;
    setError(null); setBusy(true);
    try {
      if (action === "download" && job) {
        await adapter.download(scope, job, controller.signal);
      } else if (action === "create") {
        // Retain the same operation key if the server committed but the response was lost.
        if (!keys.current[format] || (job?.status === "failed" && retriedJob.current !== job.id)) {
          keys.current[format] = window.crypto.randomUUID();
          retriedJob.current = job?.id ?? null;
        }
        const next = await adapter.startExport(scope, snapshot, format, keys.current[format]!, controller.signal);
        if (!controller.signal.aborted) setJob(readJob(next, snapshot.snapshotId, format));
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(message(err));
    } finally {
      if (pending.current === controller) pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  const terminal = job?.status === "withdrawn" || job?.status === "expired";
  return <section className="card"><h2>Export board report</h2><p>The file uses the same frozen aggregate snapshot as this preview.</p>
    {!snapshot.boardExportAllowed ? <p role="status">Board exports are unavailable for this snapshot.</p> : <>
      <label className="field">File format<select value={format} disabled={busy || !!job} onChange={e => setFormat(e.currentTarget.value as ExportFormat)}>
        <option value="pdf">Printable PDF</option><option value="csv">Aggregate CSV</option></select></label>
      <p role="status">{job ? `Export status: ${job.status}.` : "Ready to request export."}</p>
      {terminal && <p>Return to district insights to review a current, authorized snapshot.</p>}
      <div className="actions">{(!job || job.status === "failed") && <button type="button" className="primary" disabled={busy} onClick={() => void request("create")}>{job ? "Retry export" : "Prepare export"}</button>}
        {job?.status === "ready" && <button type="button" className="primary" disabled={busy} onClick={() => void request("download")}>Download {job.format.toUpperCase()}</button>}
        {job && ["ready","failed"].includes(job.status) && <button type="button" className="secondary" disabled={busy}
          onClick={() => { setJob(null); setFormat(format === "pdf" ? "csv" : "pdf"); setError(null); }}>Choose another format</button>}
        {error && job && ["queued","generating"].includes(job.status) && <button type="button" className="secondary" onClick={() => setRefresh(i => i + 1)}>Check export status again</button>}</div>
    </>}{error && <p role="alert">{error}</p>}</section>;
}

function appendSnapshot(href: string, id: string) { return href + (href.includes("?") ? "&" : "?") + "snapshot=" + encodeURIComponent(id); }
function InsightsWorkspace({ screen, scopeId, adapter = browserInsights, boardHref = "/admin/district/launch/da8",
  dashboardHref = "/admin/district/launch/da6", setupHref = screen === "SA4" ? "/admin/school/launch/sa1" : "/admin/district/launch/da2",
  snapshotId }: InsightsProps) {
  const school = screen === "SA4";
  const board = screen === "DA8";
  const scope = React.useMemo<InsightScope>(() => ({ kind: school ? "school" : "district", id: scopeId || "" }), [school, scopeId]);
  const [filters, setFilters] = React.useState<InsightFilters>({ ...defaultFilters });
  const [generation, retry] = React.useReducer((i: number) => i + 1, 0);
  React.useEffect(() => {
    // Re-check grants and reporting policy when a background tab or restored page becomes active.
    const visible = () => { if (document.visibilityState === "visible") retry(); };
    const restored = (event: PageTransitionEvent) => { if (event.persisted) retry(); };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pageshow", restored);
    return () => { document.removeEventListener("visibilitychange", visible); window.removeEventListener("pageshow", restored); };
  }, []);
  const [result, setResult] = React.useState<{ key: string; snapshot?: InsightSnapshot; error?: string } | null>(null);
  const key = JSON.stringify([scope, filters, board, snapshotId, generation]);
  React.useEffect(() => {
    if (!scope.id) return;
    const controller = new AbortController();
    const frozen = board ? snapshotId ?? new URLSearchParams(window.location.search).get("snapshot") : null;
    void adapter.read(scope, filters, frozen, controller.signal, board ? "board" : "staff").then(snapshot => {
      if (!controller.signal.aborted) setResult({ key, snapshot });
    }).catch(error => { if (!controller.signal.aborted) setResult({ key, error: message(error) }); });
    return () => controller.abort();
  }, [adapter, scope, filters, board, snapshotId, key]);
  const current = result?.key === key ? result : null;
  const snapshot = current?.snapshot;
  const setup = school && scope.id ? setupHref + (setupHref.includes("?") ? "&" : "?") + "school=" + encodeURIComponent(scope.id) : setupHref;
  if (!scope.id) return <div className="notice" role="alert">A verified {school ? "school" : "district"} assignment is required to open this report.</div>;
  if (!current) return <p role="status" aria-live="polite">Loading {board ? "board report" : "insights"}…</p>;
  if (!snapshot) return <><section className="card"><h2>{board ? "Board report unavailable" : "Insights unavailable"}</h2><p role="alert">{current.error}</p>
    <div className="actions"><button className="secondary" type="button" onClick={retry}>Try again</button><a href={board ? dashboardHref : setup}>{board ? "Return to district insights" : "Open setup checklist"}</a></div></section><HowAivoWorks /></>;
  const hasRows = snapshot.status === "ready" || snapshot.status === "partial";
  const gradeDetail = school || Boolean(snapshot.filters.school);
  return <>{!board && <FilterBar snapshot={snapshot} onChange={setFilters} />}<SnapshotMeta snapshot={snapshot} />
    {!hasRows ? <section className="card"><h2>{snapshot.status === "empty" ? "No reportable activity yet" : "No publishable cohort"}</h2>
      <p>{snapshot.status === "empty" ? "Ready classes and invitations appear in setup. Learning results appear after enough comparable assessments are available."
        : "These filters include a protected group. Its statistics and counts are withheld from reports and exports."}</p>
      {board ? <a href={dashboardHref}>Return to district insights</a> : <div className="actions"><button type="button" className="secondary" onClick={() => setFilters({ ...defaultFilters })}>Clear filters</button><a href={setup}>Open setup checklist</a></div>}</section> :
    <>
      {board && <section className="card"><h2>Board report preview</h2><p>This brief shows participation, recorded work and observed change among learners with comparable assessments. Participation and evidence coverage can differ across schools.</p>
        <dl>{(Object.keys(snapshot.filters) as (keyof InsightFilters)[]).map(k => <React.Fragment key={k}><dt>{({school:"School",grade:"Grade",subject:"Subject",window:"Usage period"})[k]}</dt>
          <dd>{snapshot.options[k].find(o => o.id === snapshot.filters[k])?.label || (k === "window" ? snapshot.period.usage : "All eligible")}</dd></React.Fragment>)}</dl>
        <a href={dashboardHref}>Return to district insights</a></section>}
      <Tiles title="Adoption" snapshot={snapshot} metrics={school || snapshot.filters.school ? ["seats","learners","teachers"] : ["seats","schools","learners","teachers"]} />
      <div className="grid"><WeeklyParticipation snapshot={snapshot} />
        <Breakdown title="Learning since discovery" dimension="subject" metrics={["matched","change","spread","mastery"]} snapshot={snapshot} /></div>
      <Tiles title="Learner work" snapshot={snapshot} metrics={["minutes","lessons","homework","homeworkCoverage"]} />
      {!board && <><Breakdown title={gradeDetail ? "Grade detail" : "School detail"} dimension={gradeDetail ? "grade" : "school"} snapshot={snapshot}
        metrics={["learners","teachers"]} drill={id => setFilters({ ...filters, ...(gradeDetail ? { grade: id } : { school: id, grade: "" }) })} />
        <div className="actions"><button type="button" className="secondary" onClick={() => setFilters({ ...defaultFilters })}>Clear filters</button>
          {!school && <a className="primary" href={appendSnapshot(boardHref, snapshot.snapshotId)}>Preview board report</a>}</div></>}
      {board && <BoardExport key={snapshot.snapshotId} scope={scope} snapshot={snapshot} adapter={adapter} />}
    </>}<HowAivoWorks /></>;
}
export function Insights(props: InsightsProps) {
  return <InsightsWorkspace key={JSON.stringify([props.screen, props.scopeId, props.snapshotId])} {...props} />;
}
