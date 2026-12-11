import { controlPlaneEnabled } from "@/lib/control-plane";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { PipelineHeader, RestrictedStage } from "@/components/intel/Pipeline";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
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
  const enabled = controlPlaneEnabled();
  if (enabled && !intelAccess(view).canSummarize("review")) {
    return <RestrictedStage view={view} stage="review" />;
  }
  const canManage = mayManage(view, "intel-review");
  const [queue, sources, cards] = await Promise.all([getIntelReviewQueue(), getIntelSources(), getIntelSourceCards()]);
  const rows = queue.data ?? [];
  const cardQueue = cards.data == null ? null : awaitingReview(cards.data);
  const nameByConnector = new Map((sources.data ?? []).map((s) => [s.connectorId, `${s.code} · ${s.name}`]));

  const oldest = rows.length
    ? Math.max(...rows.map((r) => (r.createdAt ? Date.now() - new Date(r.createdAt).getTime() : 0)))
    : 0;
  const oldestDays = Math.floor(oldest / 86_400_000);
  const t = await getTranslations("platformB.intelPages.review");

  return (
    <>
      {enabled && <PipelineHeader view={view} selected="review" />}
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: t("stats.waiting"), value: queue.data == null ? null : String(rows.length), tone: rows.length > 0 ? "info" : "ok" },
          {
            label: t("stats.oldest"),
            value: queue.data == null ? null : rows.length === 0 ? "—" : t("days", { n: oldestDays }),
            tone: oldestDays > 7 ? "warn" : "neutral",
          },
          {
            label: t("stats.contentChanges"),
            value: queue.data == null ? null : String(rows.filter((r) => r.added + r.removed + r.changed > 0).length),
            tone: "neutral",
          },
          {
            label: t("stats.sources"),
            value: queue.data == null ? null : String(new Set(rows.map((r) => r.connectorId)).size),
            tone: "neutral",
          },
        ]}
        provenance={{ state: queue.state, source: queue.source, readAt: queue.readAt }}
      />

      <section className="rounded-lg border border-plane-200 bg-white ">
        {rows.length === 0 ? (
          <div className="px-5 py-10 text-center">
            {queue.state === "empty" ? (
              <p className="text-sm font-semibold text-slate-500">
                {t("queueClear")}
              </p>
            ) : (
              <p className="text-sm font-semibold text-freshness-unavailable">
                {t("queueUnavailable")}
                {queue.reasonCode ? (
                  <MonoCode className="ml-1.5 text-red-700">{queue.reasonCode.toUpperCase()}</MonoCode>
                ) : null}
                {t("notEmpty")}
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
                      {nameByConnector.get(c.connectorId) ?? c.candidateTitle ?? t("syncedDraft")}
                    </span>
                    {c.candidateSubject ? <IntelBadge tone="neutral">{c.candidateSubject}</IntelBadge> : null}
                    <MonoCode>
                      {c.baselineVersionId ? `${c.baselineVersionId.slice(0, 8)} → ` : t("newArrow")}
                      {c.candidateVersionId.slice(0, 8)}
                      {c.candidateVersionNumber != null ? ` (v${c.candidateVersionNumber})` : ""}
                    </MonoCode>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <IntelBadge tone="ok">{t("added", { n: c.added })}</IntelBadge>
                    <IntelBadge tone="danger">{t("removed", { n: c.removed })}</IntelBadge>
                    <IntelBadge tone="warn">{t("changed", { n: c.changed })}</IntelBadge>
                    {c.aiConfidence != null ? (
                      <span className="text-xs font-semibold text-slate-500">
                        {t("aiConfidence", { pct: (c.aiConfidence * 100).toFixed(0) })}
                      </span>
                    ) : null}
                    {c.runId ? (
                      <MonoCode className="text-slate-500">{t("run", { id: c.runId.slice(0, 8) })}</MonoCode>
                    ) : null}
                    {c.createdAt ? (
                      <span className="text-xs font-semibold text-slate-500">
                        {t("waitingDays", { n: Math.max(0, Math.floor((Date.now() - new Date(c.createdAt).getTime()) / 86_400_000)) })}
                      </span>
                    ) : null}
                  </div>
                </div>
                <Link
                  href={`/platform/intel/review/${c.diffId}`}
                  className="inline-flex items-center justify-center rounded-xl bg-aivo-primary px-4 py-2 text-sm font-semibold text-white  transition hover:bg-aivo-primary-dark hover:shadow-purple"
                >
                  {t("reviewDiff")}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <ConsoleFooter>
          <span>{t("footerQueue", { n: rows.length })}</span>
          <span>{t("footerRoles")}</span>
        </ConsoleFooter>
      </section>

      {/* Rights-decision queue: training-source cards waiting on an authorized
          reviewer (CC-11). A separate gate from curriculum review — a card is
          decided by a signed two-person event through the governed API. */}
      <section className="mt-6 rounded-lg border border-plane-200 bg-white ">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-plane-100 px-5 py-3">
          <div>
            <h2 className="font-heading text-base font-semibold text-ink">{t("rights.heading")}</h2>
            <p className="text-xs font-semibold text-slate-500">
              {t("rights.intro")}
            </p>
          </div>
          <MonoCode title={cards.source}>{t("rights.readAt", { state: cards.state, at: cards.readAt.slice(11, 19) })}</MonoCode>
        </div>
        {cardQueue == null ? (
          <p className="px-5 py-8 text-center text-sm font-semibold text-freshness-unavailable">
            {t("rights.unavailable")}
            {cards.reasonCode ? <MonoCode className="ml-1.5 text-red-700">{cards.reasonCode.toUpperCase()}</MonoCode> : null}
            {t("notEmpty")}
          </p>
        ) : cardQueue.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm font-semibold text-slate-500">
            {t("rights.empty")}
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
                      {c.state === "pending_second_approval" ? t("rights.needsSecond") : t("rights.needsFirst")}
                    </IntelBadge>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <span>{t("rights.suggested")}</span>
                    <IntelBadge tone={c.suggestedClassification === "TRAINING_CANDIDATE" ? "ok" : c.suggestedClassification === "REJECTED" ? "danger" : "warn"}>
                      {c.suggestedClassification ?? t("rights.none")}
                    </IntelBadge>
                    <span>· {t("rights.licence")} <MonoCode>{c.licenceIdentifier ?? "—"}</MonoCode></span>
                    <span>· {t("rights.trainingCommercial", { training: c.modelTraining ?? "—", commercial: c.commercialUse ?? "—" })}</span>
                    {c.automationIssues.length > 0 ? <span>· {c.automationIssues.join(", ")}</span> : null}
                    {c.discoveredBy ? <span>· {t("rights.discoveredBy", { who: c.discoveredBy })}</span> : null}
                    {c.importedAt ? <span>· {t("rights.imported", { at: c.importedAt.slice(0, 10) })}</span> : null}
                  </div>
                </div>
                <Link
                  href="/platform/intel/licenses"
                  className="inline-flex items-center justify-center rounded-xl border border-plane-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-plane-50"
                >
                  {t("rights.viewInventory")}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <ConsoleFooter>
          <span>{t("rights.footerQueue", { n: cardQueue?.length ?? "—" })}</span>
          <span>{t("rights.footerRoles")}</span>
        </ConsoleFooter>
      </section>
    </>
  );
}
