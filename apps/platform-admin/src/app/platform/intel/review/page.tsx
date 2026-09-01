import Link from "next/link";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { awaitingReview, getIntelReviewQueue, getIntelSourceCards, getIntelSources } from "@/lib/platform-api/intel";

/**
 * Curriculum Review — the queue of synced drafts awaiting human eyes.
 * Review is its own lifecycle gate (design principle 5): this screen and its
 * detail view decide diffs; publication approval is a separate decision with
 * its own actor and receipt, and review screens cannot publish.
 */
export default async function IntelReviewPage() {
  const view = await requireConsole("intel-review");
  const canManage = mayManage(view, "intel-review");
  const [queue, sources, cards] = await Promise.all([getIntelReviewQueue(), getIntelSources(), getIntelSourceCards()]);
  const rows = queue.data ?? [];
  const cardQueue = cards.data == null ? null : awaitingReview(cards.data);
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

      {/* Rights-decision queue: training-source cards waiting on an authorized
          reviewer (CC-11). A separate gate from curriculum review — a card is
          decided by a signed two-person event through the governed API. */}
      <section className="mt-6 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-plane-100 px-5 py-3">
          <div>
            <h2 className="font-heading text-[16px] font-semibold text-ink">Rights decisions waiting</h2>
            <p className="text-[12px] font-semibold text-slate-400">
              Training-source cards awaiting a first or second authorized rights decision. Automation only suggested.
            </p>
          </div>
          <MonoCode title={cards.source}>{cards.state} · read {cards.readAt.slice(11, 19)} UTC</MonoCode>
        </div>
        {cardQueue == null ? (
          <p className="px-5 py-8 text-center text-[13.5px] font-semibold text-freshness-unavailable">
            The source-card registry could not be read
            {cards.reasonCode ? <MonoCode className="ml-1.5 text-red-600">{cards.reasonCode.toUpperCase()}</MonoCode> : null}
            . This is not an empty queue.
          </p>
        ) : cardQueue.length === 0 ? (
          <p className="px-5 py-8 text-center text-[13.5px] font-semibold text-slate-400">
            No source cards are waiting on a rights decision.
          </p>
        ) : (
          <ul className="divide-y divide-plane-50">
            {cardQueue.map((c) => (
              <li key={c.cardId} className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-aivo-primary/[0.03]">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-ink">{c.title}</span>
                    <MonoCode>{c.sourceId} · {c.version}</MonoCode>
                    <IntelBadge tone="neutral">{c.level.replace(/_/g, " ")}</IntelBadge>
                    <IntelBadge tone={c.state === "pending_second_approval" ? "warn" : "info"}>
                      {c.state === "pending_second_approval" ? "needs second approval" : "needs first decision"}
                    </IntelBadge>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold text-slate-400">
                    <span>suggested</span>
                    <IntelBadge tone={c.suggestedClassification === "TRAINING_CANDIDATE" ? "ok" : c.suggestedClassification === "REJECTED" ? "danger" : "warn"}>
                      {c.suggestedClassification ?? "none"}
                    </IntelBadge>
                    <span>· licence <MonoCode>{c.licenceIdentifier ?? "—"}</MonoCode></span>
                    <span>· training {c.modelTraining ?? "—"} · commercial {c.commercialUse ?? "—"}</span>
                    {c.automationIssues.length > 0 ? <span>· {c.automationIssues.join(", ")}</span> : null}
                    {c.discoveredBy ? <span>· discovered by {c.discoveredBy}</span> : null}
                    {c.importedAt ? <span>· imported {c.importedAt.slice(0, 10)}</span> : null}
                  </div>
                </div>
                <Link
                  href="/platform/intel/licenses"
                  className="inline-flex items-center justify-center rounded-xl border border-plane-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-plane-50"
                >
                  View rights inventory
                </Link>
              </li>
            ))}
          </ul>
        )}
        <ConsoleFooter>
          <span>{cardQueue?.length ?? "—"} cards waiting · decisions are signed events through the governed registry API</span>
          <span>Rights decisions: Platform Admin, Legal/Compliance only</span>
        </ConsoleFooter>
      </section>
    </>
  );
}
