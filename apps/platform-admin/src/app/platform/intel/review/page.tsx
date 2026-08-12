import Link from "next/link";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { getIntelReviewQueue, getIntelSources } from "@/lib/platform-api/intel";

/**
 * Curriculum Review — the queue of synced drafts awaiting human eyes.
 * Review is its own lifecycle gate (design principle 5): this screen and its
 * detail view decide diffs; publication approval is a separate decision with
 * its own actor and receipt, and review screens cannot publish.
 */
export default async function IntelReviewPage() {
  const view = await requireConsole("intel-review");
  const canManage = mayManage(view, "intel-review");
  const [queue, sources] = await Promise.all([getIntelReviewQueue(), getIntelSources()]);
  const rows = queue.data ?? [];
  const nameByConnector = new Map((sources.data ?? []).map((s) => [s.connectorId, `${s.code} · ${s.name}`]));

  const oldest = rows.length
    ? Math.max(...rows.map((r) => (r.createdAt ? Date.now() - new Date(r.createdAt).getTime() : 0)))
    : 0;
  const oldestDays = Math.floor(oldest / 86_400_000);

  return (
    <>
      <PageHeader
        title="Curriculum Review"
        subtitle="Semantic diffs from source sync, waiting on a dated human decision. Accepting a diff never publishes anything — approval and publication are separate gates."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Waiting", value: queue.data == null ? null : String(rows.length), tone: rows.length > 0 ? "info" : "ok" },
          {
            label: "Oldest",
            value: queue.data == null ? null : rows.length === 0 ? "—" : `${oldestDays}d`,
            tone: oldestDays > 7 ? "warn" : "neutral",
          },
          {
            label: "Content changes",
            value: queue.data == null ? null : String(rows.filter((r) => r.added + r.removed + r.changed > 0).length),
            tone: "neutral",
          },
          {
            label: "Sources represented",
            value: queue.data == null ? null : String(new Set(rows.map((r) => r.connectorId)).size),
            tone: "neutral",
          },
        ]}
        provenance={{ state: queue.state, source: queue.source, readAt: queue.readAt }}
      />

      <section className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
        {rows.length === 0 ? (
          <div className="px-5 py-10 text-center">
            {queue.state === "empty" ? (
              <p className="text-[13.5px] font-semibold text-slate-400">
                The review queue is clear — no synced drafts are waiting on a decision.
              </p>
            ) : (
              <p className="text-[13.5px] font-semibold text-freshness-unavailable">
                The review queue could not be read
                {queue.reasonCode ? (
                  <MonoCode className="ml-1.5 text-red-600">{queue.reasonCode.toUpperCase()}</MonoCode>
                ) : null}
                . This is not an empty queue.
              </p>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-plane-50">
            {rows.map((c) => (
              <li key={c.diffId} className="flex flex-wrap items-center gap-3 px-5 py-4 transition hover:bg-aivo-primary/[0.03]">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-ink">
                      {nameByConnector.get(c.connectorId) ?? c.candidateTitle ?? "Synced draft"}
                    </span>
                    {c.candidateSubject ? <IntelBadge tone="neutral">{c.candidateSubject}</IntelBadge> : null}
                    <MonoCode>
                      {c.baselineVersionId ? `${c.baselineVersionId.slice(0, 8)} → ` : "new → "}
                      {c.candidateVersionId.slice(0, 8)}
                      {c.candidateVersionNumber != null ? ` (v${c.candidateVersionNumber})` : ""}
                    </MonoCode>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <IntelBadge tone="ok">+{c.added} added</IntelBadge>
                    <IntelBadge tone="danger">−{c.removed} removed</IntelBadge>
                    <IntelBadge tone="warn">~{c.changed} changed</IntelBadge>
                    {c.aiConfidence != null ? (
                      <span className="text-[11.5px] font-semibold text-slate-400">
                        AI mapping confidence avg {(c.aiConfidence * 100).toFixed(0)}%
                      </span>
                    ) : null}
                    {c.runId ? (
                      <MonoCode className="text-slate-300">run {c.runId.slice(0, 8)}</MonoCode>
                    ) : null}
                    {c.createdAt ? (
                      <span className="text-[11.5px] font-semibold text-slate-400">
                        waiting {Math.max(0, Math.floor((Date.now() - new Date(c.createdAt).getTime()) / 86_400_000))}d
                      </span>
                    ) : null}
                  </div>
                </div>
                <Link
                  href={`/platform/intel/review/${c.diffId}`}
                  className="inline-flex items-center justify-center rounded-xl bg-aivo-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-aivo-primary-dark hover:shadow-purple"
                >
                  Review diff
                </Link>
              </li>
            ))}
          </ul>
        )}
        <ConsoleFooter>
          <span>{rows.length} candidates · server queue, oldest first</span>
          <span>Review decisions: Platform Admin, Curriculum Ops Manager, Curriculum Reviewer</span>
        </ConsoleFooter>
      </section>
    </>
  );
}
