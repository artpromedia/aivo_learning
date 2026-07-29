import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader, Badge } from "@/components/primitives";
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
  const view = await requireConsole("curriculum-ops");
  const canManage = mayManage(view, "curriculum-ops");
  const feed = await getCurriculumOpsFeed();

  const jb = feed.jobs.byStatus;
  const queueTotal = (jb.pending ?? 0) + (jb.running ?? 0);
  const deadLetter = jb.dead_letter ?? 0;
  const failed = jb.failed ?? 0;
  const vb = feed.versions.byStatus;

  const kv = (v: number | null): string => (v == null ? "Unavailable" : v.toLocaleString());

  return (
    <>
      <PageHeader
        title="Curriculum ops"
        subtitle="Ingestion queues, cross-tenant coverage aggregates, the source verification registry, and low-confidence parses for the curriculum alignment domain."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />

      {!feed.ok ? (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-semibold text-amber-800">
          The curriculum ops feed is unavailable — identity-svc could not be reached or the
          session lacks platform-admin scope. Nothing below is real data.
        </div>
      ) : null}

      <StatStrip
        items={[
          { label: "Queued / running", value: feed.ok ? String(queueTotal) : "Unavailable", tone: "info" },
          { label: "Failed", value: feed.ok ? String(failed) : "Unavailable", tone: failed > 0 ? "warn" : "neutral" },
          { label: "Dead letter", value: feed.ok ? String(deadLetter) : "Unavailable", tone: deadLetter > 0 ? "danger" : "ok" },
          {
            label: "Learners on fallback",
            value: kv(feed.coverage.fallback),
            foot: feed.coverage.learners != null ? `of ${kv(feed.coverage.learners)} learners` : undefined,
            tone: (feed.coverage.fallback ?? 0) > 0 ? "warn" : "ok",
          },
        ]}
      />

      {/* Parse-job queue detail */}
      <section className="mb-5 rounded-3xl border border-plane-200 bg-white p-5">
        <h2 className="font-heading text-sm font-semibold text-ink">Parse-job queues</h2>
        <p className="mt-1 text-[12.5px] text-slate-500">
          Failed and dead-letter jobs need operator attention; pending/running rows are the live
          queue. Retries are driven by the owning service&apos;s sweep — this view is read-only.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(jb).length === 0 ? (
            <span className="text-[13px] text-slate-400">No parse jobs recorded.</span>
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
                {status}: {n}
              </Badge>
            ))
          )}
        </div>
        {feed.jobs.problems.length > 0 ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-plane-200 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                  <th className="py-2 pr-3">Document</th>
                  <th className="py-2 pr-3">Tenant</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Attempts</th>
                  <th className="py-2">Last error</th>
                </tr>
              </thead>
              <tbody>
                {feed.jobs.problems.map((j) => (
                  <tr key={j.id} className="border-b border-plane-100 align-top">
                    <td className="py-2 pr-3 font-semibold text-ink">
                      {j.fileName ?? j.documentId}
                    </td>
                    <td className="py-2 pr-3">
                      <code className="text-[11.5px] text-slate-400">{j.tenantId ?? "—"}</code>
                    </td>
                    <td className="py-2 pr-3">
                      <Badge
                        tone={
                          j.status === "dead_letter" ? "danger" : j.status === "failed" ? "warn" : "info"
                        }
                      >
                        {j.status}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3 tabular-nums text-slate-500">
                      {j.attempts}/{j.maxAttempts}
                    </td>
                    <td className="max-w-[320px] py-2 text-[12px] text-slate-500">
                      {j.lastError ? <span className="break-words">{j.lastError}</span> : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {/* Coverage + version lifecycle aggregates */}
      <section className="mb-5 grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-plane-200 bg-white p-5">
          <h2 className="font-heading text-sm font-semibold text-ink">Version lifecycle (all tenants)</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {Object.entries(vb).length === 0 ? (
              <span className="text-[13px] text-slate-400">No curriculum versions recorded.</span>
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
                  {status}: {n}
                </Badge>
              ))
            )}
          </div>
          <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
            Assignments by scope
          </h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {feed.assignments.length === 0 ? (
              <span className="text-[13px] text-slate-400">No assignments recorded.</span>
            ) : (
              feed.assignments.map((a) => (
                <Badge
                  key={`${a.scopeType}-${a.status}`}
                  tone={a.status === "active" ? "ok" : a.status === "scheduled" ? "info" : "neutral"}
                >
                  {a.scopeType.toLowerCase()} · {a.status}: {a.count}
                </Badge>
              ))
            )}
          </div>
        </div>
        <div className="rounded-3xl border border-plane-200 bg-white p-5">
          <h2 className="font-heading text-sm font-semibold text-ink">Coverage vs fallback</h2>
          <p className="mt-1 text-[12.5px] text-slate-500">
            Learners inside an applicable published-assignment window vs learners resolving through
            grade-level fallback. Counts only — no learner identities in this plane.
          </p>
          <dl className="mt-3 space-y-2 text-[13px]">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Learners</dt>
              <dd className="font-bold tabular-nums text-ink">{kv(feed.coverage.learners)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Covered by an active assignment</dt>
              <dd className="font-bold tabular-nums text-emerald-700">{kv(feed.coverage.covered)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">On standards / grade fallback</dt>
              <dd className="font-bold tabular-nums text-amber-700">{kv(feed.coverage.fallback)}</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Source registry: verification decisions + licensing (write surface) */}
      <SourceRegistryClient canManage={canManage} />

      {/* Stale sources */}
      <section className="mb-5 rounded-3xl border border-plane-200 bg-white p-5">
        <h2 className="font-heading text-sm font-semibold text-ink">Stale sources (no activity in 180 days)</h2>
        {feed.staleSources.length === 0 ? (
          <p className="mt-2 text-[13px] text-slate-400">No stale sources.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-plane-200 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                  <th className="py-2 pr-3">Authority</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Tenant</th>
                  <th className="py-2 pr-3">Verification</th>
                  <th className="py-2">Last updated</th>
                </tr>
              </thead>
              <tbody>
                {feed.staleSources.map((s) => (
                  <tr key={s.id} className="border-b border-plane-100">
                    <td className="py-2 pr-3 font-semibold text-ink">{s.authorityName}</td>
                    <td className="py-2 pr-3 text-slate-500">{s.authorityType}</td>
                    <td className="py-2 pr-3">
                      <code className="text-[11.5px] text-slate-400">{s.tenantId ?? "platform"}</code>
                    </td>
                    <td className="py-2 pr-3">
                      <Badge tone={s.verificationStatus === "verified" ? "ok" : "warn"}>
                        {s.verificationStatus}
                      </Badge>
                    </td>
                    <td className="py-2 tabular-nums text-slate-500">
                      {s.updatedAt ? s.updatedAt.slice(0, 10) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Low-confidence versions */}
      <section className="rounded-3xl border border-plane-200 bg-white p-5">
        <h2 className="font-heading text-sm font-semibold text-ink">
          Low-confidence parses (any unit &lt; 0.7)
        </h2>
        <p className="mt-1 text-[12.5px] text-slate-500">
          Parsed drafts whose weakest unit fell under the confidence bar — candidates for human
          review before anyone publishes them.
        </p>
        {feed.lowConfidenceVersions.length === 0 ? (
          <p className="mt-2 text-[13px] text-slate-400">No low-confidence versions.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-plane-200 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                  <th className="py-2 pr-3">Version</th>
                  <th className="py-2 pr-3">Subject</th>
                  <th className="py-2 pr-3">Tenant</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Units</th>
                  <th className="py-2">Confidence (min / avg)</th>
                </tr>
              </thead>
              <tbody>
                {feed.lowConfidenceVersions.map((v) => (
                  <tr key={v.versionId} className="border-b border-plane-100">
                    <td className="py-2 pr-3 font-semibold text-ink">{v.title}</td>
                    <td className="py-2 pr-3 text-slate-500">{v.subject}</td>
                    <td className="py-2 pr-3">
                      <code className="text-[11.5px] text-slate-400">{v.tenantId ?? "—"}</code>
                    </td>
                    <td className="py-2 pr-3">
                      <Badge tone={v.status === "PUBLISHED" ? "danger" : "warn"}>{v.status}</Badge>
                    </td>
                    <td className="py-2 pr-3 tabular-nums text-slate-500">{v.units}</td>
                    <td className="py-2 tabular-nums text-slate-500">
                      {v.minConfidence == null ? "—" : `${Math.round(v.minConfidence * 100)}%`} /{" "}
                      {v.avgConfidence == null ? "—" : `${Math.round(v.avgConfidence * 100)}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
