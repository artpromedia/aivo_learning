/**
 * Operator Evidence dashboard (EVIDENCE E1 — activation, sessions, a11y matrix,
 * retention, and the launch scorecard, in one honest board).
 *
 * Server component, under the role-gated /admin layout. It builds the evidence
 * models for the acting tenant and renders the view model with NO fabricated
 * defaults: an undetermined metric shows "insufficient data", a suppressed cell
 * shows the suppression token, freshness shows the source-read time distinct
 * from the generated-at time, and the release SHA / build are shown so an
 * operator always knows which build the evidence describes.
 *
 * Copy note: this is an internal operator surface. Its body is authored
 * English-first (admin console bodies are outside the localized-surface set);
 * only the nav label is localized. Every human-facing LEARNER string elsewhere
 * remains fully localized.
 */
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/server/db/client";
import { buildEvidenceModels } from "@/server/services/analytics/learningModels";
import {
  buildEvidenceDashboardViewModel,
  type EvidenceDashboardVM,
  type MetricRowVM,
} from "@/server/services/analytics/evidenceDashboard";
import { matrixCoverageForSha } from "@aivo/accessibility-evidence";
import { ReleaseEvidencePanel } from "@/components/admin/adaptive/ReleaseEvidencePanel";
import { getTranslations } from "next-intl/server";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminNotConfiguredPanel } from "@/components/admin/ui/AdminStatePanels";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  green: "On track",
  amber: "Below target",
  red: "Blocking",
  "insufficient-data": "Insufficient data",
};

function pct(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

function MetricTable({ rows, title }: { rows: MetricRowVM[]; title: string }) {
  if (rows.length === 0) return null;
  return (
    <section className="mt-6">
      <h3 className="text-sm font-bold text-ink">{title}</h3>
      <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label={title}>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-default text-left text-ink-2">
              <th className="py-2 pr-3">Metric</th>
              <th className="py-2 pr-3">Value</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3">Threshold</th>
              <th className="py-2 pr-3">Numerator / Denominator</th>
              <th className="py-2 pr-3">Owner</th>
              <th className="py-2 pr-3">Note</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} className="border-b border-subtle align-top">
                <td className="py-2 pr-3 font-semibold text-ink">
                  {m.id} {m.title}
                  {m.definition.evidenceChannelSplit ? (
                    <span className="ml-1 rounded bg-ws-panel px-1 text-xs text-ink-2">per channel</span>
                  ) : null}
                </td>
                <td className="py-2 pr-3 tabular-nums">{pct(m.value)}</td>
                <td className="py-2 pr-3">{STATUS_LABEL[m.status] ?? m.status}</td>
                <td className="py-2 pr-3 text-ink-2">{m.definition.threshold}</td>
                <td className="py-2 pr-3 text-ink-2">
                  {m.definition.numerator} / {m.definition.denominator}
                </td>
                <td className="py-2 pr-3 text-ink-2">{m.definition.owner}</td>
                <td className="py-2 pr-3 text-amber-700">{m.note ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function EvidenceDashboardPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  const ts = await getTranslations("admin.schoolConsole");
  const params = (await searchParams) ?? {};
  const tenantId = session?.tenantId;

  if (!tenantId) {
    return (
      <div>
        <AdminPageHeader title={ts("evidence.title")} lede={ts("evidence.lede")} />
        <AdminNotConfiguredPanel title={ts("evidence.noTenantTitle")} body={ts("evidence.noTenantBody")} />
      </div>
    );
  }

  const days = Math.min(400, Math.max(1, Number(params.days ?? 42) || 42));
  const cohortKeys = ["ageBand", "profile", "inputMethod", "locale", "deviceClass", "context"] as const;
  const cohortFilter: Record<string, string> = {};
  for (const k of cohortKeys) {
    const v = params[k];
    if (typeof v === "string" && v) cohortFilter[k] = v;
  }
  const filter = Object.keys(cohortFilter).length > 0 ? cohortFilter : undefined;

  const nowIso = new Date().toISOString();
  const gitSha = process.env.GIT_SHA || null;
  const buildNumber = process.env.BUILD_NUMBER || null;

  const db = await getDb();
  const models = await buildEvidenceModels(db, { tenantId, sinceDays: days, nowIso, cohortFilter: filter });
  const coverage = matrixCoverageForSha(gitSha ?? "unknown", nowIso);
  const vm: EvidenceDashboardVM = buildEvidenceDashboardViewModel({
    models,
    accessibility: {
      sha: gitSha ?? "unknown",
      total: coverage.total,
      satisfied: coverage.satisfied,
      complete: coverage.complete,
      unsatisfied: coverage.unsatisfied,
    },
    release: { gitSha, buildNumber },
    cohortFilter: filter ?? null,
    generatedAtIso: nowIso,
  });

  const gateOf = (g: string) => vm.scorecard.gates.find((x) => x.gate === g);
  const metricsByGate = (g: string) => vm.metrics.filter((m) => gateOf(g)?.metricIds.includes(m.id));

  return (
    <div>
      <AdminPageHeader title={ts("evidence.title")} lede={ts("evidence.lede")} className="mb-2" />
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs text-ink-2">
          Release: <code className="font-mono">{vm.release.gitSha ?? "unknown (dev build)"}</code>
          {vm.release.buildNumber ? ` · build ${vm.release.buildNumber}` : ""}
        </p>
      </header>

      {/* Freshness: source-read time and generated-at are distinct facts. */}
      <p className="mt-1 text-xs text-ink-2">
        Data as of: {vm.sourceAsOf ? new Date(vm.sourceAsOf).toUTCString() : "no data yet"} · Generated:{" "}
        {new Date(vm.generatedAt).toUTCString()}
        {" · "}
        {/* Same aggregates-only model over the same audit:read gate — the
            operator/tooling surface for this dashboard. */}
        <a
          className="underline underline-offset-2"
          href={`/api/evidence?days=${days}${Object.entries(cohortFilter)
            .map(([k, v]) => `&${k}=${encodeURIComponent(v)}`)
            .join("")}`}
        >
          Open as JSON (API)
        </a>
      </p>

      {/* Overall verdict. Never a fabricated pass. */}
      <section className="mt-4 rounded-lg border border-default bg-ws-panel p-4">
        <p className="text-sm text-ink-2">
          Overall: <strong>{STATUS_LABEL[vm.scorecard.overall] ?? vm.scorecard.overall}</strong> · Verdict:{" "}
          <strong>{vm.scorecard.verdict}</strong>
        </p>
        <p className="mt-1 text-xs text-ink-2">
          Open defects: {vm.scorecard.openSev0} sev-0, {vm.scorecard.openSev1} sev-1
        </p>
      </section>

      {/* Sample-size warning + data quality. */}
      {vm.dataQuality.sampleSizeWarning ? (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          Sample-size warning: only {vm.dataQuality.weeksObserved} week(s) observed;{" "}
          {vm.dataQuality.excludedIncompleteCohort} event(s) excluded for an incomplete cohort. Figures are provisional.
        </p>
      ) : null}

      {filter ? (
        <p className="mt-3 text-xs text-ink-2">
          Cohort filter: {Object.entries(filter).map(([k, v]) => `${k}=${v}`).join(" · ")}
        </p>
      ) : null}

      <MetricTable rows={metricsByGate("G1")} title="G1 Usable" />
      <MetricTable rows={metricsByGate("G3")} title="G3 Non-coercive" />
      <MetricTable rows={metricsByGate("G5")} title="G5 Voluntarily re-used" />
      <MetricTable rows={metricsByGate("G6")} title="G6 Valued" />
      <MetricTable
        rows={vm.metrics.filter((m) => m.gate === "focus" || m.gate === "instructional")}
        title="Focus safety and instructional usefulness"
      />

      {/* Accessibility matrix coverage for the exact release SHA. */}
      <section className="mt-6">
        <h3 className="text-sm font-bold text-ink">Accessibility matrix coverage (this release)</h3>
        <p className="mt-1 text-sm text-ink-2">
          {vm.accessibility.satisfiedCombos} of {vm.accessibility.requiredCombos} required AT × surface combinations tested
          {vm.accessibility.complete
            ? ""
            : " · coverage incomplete: untested or partial combinations block the accessibility gate"}
        </p>
      </section>

      {vm.awaitingServerOutcomes.length > 0 ? (
        <p className="mt-4 text-xs text-ink-2">
          Awaiting server-confirmed outcomes (never counted from client events): {vm.awaitingServerOutcomes.join(", ")}
        </p>
      ) : null}

      {/* Provenance. */}
      <footer className="mt-6 border-t border-default pt-3 text-xs text-ink-2">
        Source: {vm.provenance.source}. k-anonymity floor k={vm.provenance.kAnonymity}; raw events retained{" "}
        {vm.provenance.retentionDays} days; aggregates only.
      </footer>
      {/* WS8 Admin 4 — ?program=adaptive-promise: five independent release
          labels, dependencies, flag inventory; never an aggregate badge. */}
      {params.program === "adaptive-promise" ? <ReleaseEvidencePanel /> : null}
    </div>
  );
}
