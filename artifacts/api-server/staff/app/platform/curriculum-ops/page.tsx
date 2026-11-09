import { getTranslations } from "next-intl/server";
import { ReadSourceStatus } from "@/components/platform-admin-a/ReadSourceStatus";
import { CurriculumOpsGrid } from "@/components/platform-admin-a/CurriculumOpsGrid";
import { UnavailablePanel } from "@/components/platform-admin-a/UnavailablePanel";
import { CONTENT_SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader, Badge } from "@/components/primitives";
import { wireValueLabel } from "@/i18n/wire-value-label";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { getCurriculumOpsFeed } from "@/lib/platform-api/curriculum-ops";
import { SourceRegistryClient } from "./SourceRegistryClient";

/**
 * Curriculum ops console (ADR 0013 — platform ops feeds for GEN-ED Curriculum
 * Alignment). Cross-tenant observability over the curriculum ingestion
 * pipeline and coverage posture, read from identity-svc's PLATFORM_ADMIN-only
 * aggregate: parse-job queues (running / failed / dead-letter with retry
 * counts + lastError), coverage vs grade-level fallback counts (no learner
 * names ever cross this boundary), stale sources, and low-confidence parsed
 * versions (any unit < 0.7). The observability feeds stay read-only
 * (retries/requeues live with the owning services); the SOURCE REGISTRY
 * section is the one write surface — dated human verification decisions and
 * licensing metadata (SourceRegistryClient → identity-svc, audited).
 */
export default async function CurriculumOpsPage() {
  const copy = await getTranslations("paA.curriculumOps");
  const common = await getTranslations("platformB.common");
  const view = await requireConsole("curriculum-ops");
  const canManage = mayManage(view, "curriculum-ops");
  const feed = await getCurriculumOpsFeed();

  const jb = feed.jobs.byStatus;
  const queueTotal = (jb.pending ?? 0) + (jb.running ?? 0);
  const deadLetter = jb.dead_letter ?? 0;
  const failed = jb.failed ?? 0;
  const vb = feed.versions.byStatus;

  const kv = (v: number | null): string => (v == null ? copy("unavailable") : v.toLocaleString());

  return (
    <>
      <PageHeader
        title={copy("curriculumOps")}
        subtitle={copy("ingestionQueuesCrossTenantCoverageAggregatesThe")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />

      <ReadSourceStatus sourceId={CONTENT_SOURCE_IDS.ops} failed={!feed.ok} partial={Object.values(feed.coverage).some((value) => value == null)} />
      {!feed.ok ? <UnavailablePanel title={copy("curriculumOpsFeed")} reason={copy("theCurriculumOpsFeedIsUnavailableIdentity")} /> : <>

      <StatStrip
        sourceId={CONTENT_SOURCE_IDS.ops}
        items={[
          { label: copy("queuedRunning"), value: feed.ok ? String(queueTotal) : null, tone: "info" },
          { label: copy("failed"), value: feed.ok ? String(failed) : null, tone: failed > 0 ? "warn" : "neutral" },
          { label: copy("deadLetter"), value: feed.ok ? String(deadLetter) : null, tone: deadLetter > 0 ? "danger" : "ok" },
          {
            label: copy("learnersOnFallback"),
            value: kv(feed.coverage.fallback),
            foot: feed.coverage.learners != null ? copy("ofValue0Learners", { value0: String(kv(feed.coverage.learners)) }) : undefined,
            tone: feed.coverage.fallback == null ? "neutral" : feed.coverage.fallback > 0 ? "warn" : "ok",
          },
        ]}
      />

      {/* Parse-job queue detail */}
      <section className="mb-5 rounded-xl border border-plane-200 bg-white p-5">
        <h2 className="font-heading text-sm font-semibold text-ink">{copy("parseJobQueues")}</h2>
        <p className="mt-1 text-xs text-slate-500">
          {" "}{copy("failedAndDeadLetterJobsNeedOperator")}{" "}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(jb).length === 0 ? (
            <span className="text-sm text-slate-500">{copy("noParseJobsRecorded")}</span>
          ) : (
            Object.entries(jb).map(([status, n]) => (
              <Badge
                key={status}
                tone={
                  status === "dead_letter"
                    ? "danger"
                    : status === "failed"
                      ? "warn"
                      : status === "succeeded"
                        ? "ok"
                        : "info"
                }
              >
                {wireValueLabel(status, (key) => common(key as never))}: {n}
              </Badge>
            ))
          )}
        </div>
        <CurriculumOpsGrid jobs={feed.jobs.problems} />
      </section>

      {/* Coverage + version lifecycle aggregates */}
      <section className="mb-5 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-plane-200 bg-white p-5">
          <h2 className="font-heading text-sm font-semibold text-ink">{copy("versionLifecycleAllTenants")}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {Object.entries(vb).length === 0 ? (
              <span className="text-sm text-slate-500">{copy("noCurriculumVersionsRecorded")}</span>
            ) : (
              Object.entries(vb).map(([status, n]) => (
                <Badge
                  key={status}
                  tone={
                    status === "PUBLISHED"
                      ? "ok"
                      : status === "NEEDS_REVIEW" || status === "APPROVED"
                        ? "warn"
                        : status === "REJECTED"
                          ? "danger"
                          : "neutral"
                  }
                >
                  {wireValueLabel(status, (key) => common(key as never))}: {n}
                </Badge>
              ))
            )}
          </div>
          <h3 className="mt-4 text-xs font-extrabold text-slate-500">
            {" "}{copy("assignmentsByScope")}{" "}</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {feed.assignments.length === 0 ? (
              <span className="text-sm text-slate-500">{copy("noAssignmentsRecorded")}</span>
            ) : (
              feed.assignments.map((a) => (
                <Badge
                  key={`${a.scopeType}-${a.status}`}
                  tone={a.status === "active" ? "ok" : a.status === "scheduled" ? "info" : "neutral"}
                >
                  {wireValueLabel(a.scopeType, (key) => common(key as never))} · {wireValueLabel(a.status, (key) => common(key as never))}: {a.count}
                </Badge>
              ))
            )}
          </div>
        </div>
        <div className="rounded-xl border border-plane-200 bg-white p-5">
          <h2 className="font-heading text-sm font-semibold text-ink">{copy("coverageVsFallback")}</h2>
          <p className="mt-1 text-xs text-slate-500">
            {" "}{copy("learnersInsideAnApplicablePublishedAssignmentWindow")}{" "}</p>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">{copy("learners")}</dt>
              <dd className="font-bold tabular-nums text-ink">{kv(feed.coverage.learners)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">{copy("coveredByAnActiveAssignment")}</dt>
              <dd className="font-bold tabular-nums text-emerald-700">{kv(feed.coverage.covered)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">{copy("onStandardsGradeFallback")}</dt>
              <dd className="font-bold tabular-nums text-amber-700">{kv(feed.coverage.fallback)}</dd>
            </div>
          </dl>
        </div>
      </section>



      {/* Stale sources */}
      <section className="mb-5 rounded-xl border border-plane-200 bg-white p-5">
        <h2 className="font-heading text-sm font-semibold text-ink">{copy("staleSourcesNoActivityIn180Days")}</h2>
        {feed.staleSources.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">{copy("noStaleSources")}</p>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label={common("tableRegion")}
            className="mt-3 overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-plane-200 text-xs font-extrabold text-slate-500">
                  <th className="py-2 pr-3">{copy("authority")}</th>
                  <th className="py-2 pr-3">{copy("type")}</th>
                  <th className="py-2 pr-3">{copy("tenant")}</th>
                  <th className="py-2 pr-3">{copy("verification")}</th>
                  <th className="py-2">{copy("lastUpdated")}</th>
                </tr>
              </thead>
              <tbody>
                {feed.staleSources.map((s) => (
                  <tr key={s.id} className="border-b border-plane-100">
                    <td className="py-2 pr-3 font-semibold text-ink">{s.authorityName || copy("unavailable")}</td>
                    <td className="py-2 pr-3 text-slate-500">{s.authorityType || copy("unavailable")}</td>
                    <td className="py-2 pr-3">
                      <code className="text-xs text-slate-500">{s.tenantId ?? copy("platformScope")}</code>
                    </td>
                    <td className="py-2 pr-3">
                      <Badge tone={s.verificationStatus === "verified" ? "ok" : "warn"}>
                        {wireValueLabel(s.verificationStatus, (key) => common(key as never))}
                      </Badge>
                    </td>
                    <td className="py-2 tabular-nums text-slate-500">
                      {s.updatedAt ? s.updatedAt.slice(0, 10) : copy("unavailable")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Low-confidence versions */}
      <section className="rounded-xl border border-plane-200 bg-white p-5">
        <h2 className="font-heading text-sm font-semibold text-ink">
          {" "}{copy("lowConfidenceParsesAnyUnit07")}{" "}</h2>
        <p className="mt-1 text-xs text-slate-500">
          {" "}{copy("parsedDraftsWhoseWeakestUnitFellUnder")}{" "}</p>
        {feed.lowConfidenceVersions.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">{copy("noLowConfidenceVersions")}</p>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label={common("tableRegion")}
            className="mt-3 overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-plane-200 text-xs font-extrabold text-slate-500">
                  <th className="py-2 pr-3">{copy("version")}</th>
                  <th className="py-2 pr-3">{copy("subject")}</th>
                  <th className="py-2 pr-3">{copy("tenant")}</th>
                  <th className="py-2 pr-3">{copy("status")}</th>
                  <th className="py-2 pr-3">{copy("units")}</th>
                  <th className="py-2">{copy("confidenceMinAvg")}</th>
                </tr>
              </thead>
              <tbody>
                {feed.lowConfidenceVersions.map((v) => (
                  <tr key={v.versionId} className="border-b border-plane-100">
                    <td className="py-2 pr-3 font-semibold text-ink">{v.title || copy("unavailable")}</td>
                    <td className="py-2 pr-3 text-slate-500">{v.subject || copy("unavailable")}</td>
                    <td className="py-2 pr-3">
                      <code className="text-xs text-slate-500">{v.tenantId ?? copy("unavailable")}</code>
                    </td>
                    <td className="py-2 pr-3">
                      <Badge tone={v.status === "PUBLISHED" ? "danger" : "warn"}>{wireValueLabel(v.status, (key) => common(key as never))}</Badge>
                    </td>
                    <td className="py-2 pr-3 tabular-nums text-slate-500">{v.units}</td>
                    <td className="py-2 tabular-nums text-slate-500">
                      {v.minConfidence == null ? copy("unavailable") : `${Math.round(v.minConfidence * 100)}%`} /{" "}
                      {v.avgConfidence == null ? copy("unavailable") : `${Math.round(v.avgConfidence * 100)}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      </>}
      <SourceRegistryClient canManage={canManage} />
    </>
  );
}
