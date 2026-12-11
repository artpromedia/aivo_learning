import { controlPlaneEnabled } from "@/lib/control-plane";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { PipelineHeader, RestrictedStage } from "@/components/intel/Pipeline";
import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import { getIntelDatasets } from "@/lib/platform-api/intel";
import { getDatasetReleases, type DatasetReleaseRow } from "./release-families-read";

const STATUS_TONE = (status: string, blocked: boolean): IntelTone =>
  blocked ? "danger" : status === "approved" ? "ok" : status === "building" ? "info" : "neutral";

/** Release-family status → tone: active is the one truly live state; a
 * revoked / deleted release is a danger state, never a neutral one. */
const RELEASE_TONE = (r: DatasetReleaseRow): IntelTone =>
  r.containsRevokedSource || r.status === "revoked" || r.status === "deleted"
    ? "danger"
    : r.status === "active"
      ? "ok"
      : r.status === "rolled_back"
        ? "warn"
        : r.status === "released"
          ? "info"
          : "neutral";

/** Human labels for the six release families (CC-28). The id is the truth;
 * the label only helps an operator scan the list. Values are message keys. */
const FAMILY_LABEL: Record<string, string> = {
  curriculum_reference_graph: "curriculumReferenceGraph",
  aivo_educore_sft: "aivoEducoreSft",
  aivo_embed_pairs: "aivoEmbedPairs",
  aivo_kt_event_sequences: "aivoKtEventSequences",
  aivo_policy_logged_decisions: "aivoPolicyLoggedDecisions",
  evaluation_only_suites: "evaluationOnlySuites",
};

/**
 * Training Data — dataset manifest snapshots from the model-program registry.
 * Structural gates render as what they are: a manifest citing a disputed or
 * revoked grant is BLOCKED from approval (not warned), and the console names
 * the blocking grant. Approval itself is an RAI-gated registry decision made
 * through the governed API — this surface shows the truth of each snapshot.
 */
export default async function IntelDatasetsPage() {
  const view = await requireConsole("intel-datasets");
  const enabled = controlPlaneEnabled();
  if (enabled && !intelAccess(view).canSummarize("datasets")) {
    return <RestrictedStage view={view} stage="datasets" />;
  }
  const canManage = mayManage(view, "intel-datasets");
  const datasets = await getIntelDatasets();
  const rows = datasets.data ?? [];
  const releases = await getDatasetReleases();
  const releaseRows = releases.data?.releases ?? [];
  const t = await getTranslations("platformB.intelPages.datasets");
  const common = await getTranslations("platformB.common");

  return (
    <>
      {enabled && <PipelineHeader view={view} selected="datasets" />}
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: t("stats.manifests"), value: datasets.data == null ? null : String(rows.length) },
          {
            label: t("stats.approved"),
            value: datasets.data == null ? null : String(rows.filter((d) => d.status === "approved").length),
            tone: "ok",
          },
          {
            label: t("blockedRights"),
            value: datasets.data == null ? null : String(rows.filter((d) => d.blockedReason || d.status === "blocked").length),
            tone: rows.some((d) => d.blockedReason || d.status === "blocked") ? "danger" : "ok",
          },
          {
            label: t("stats.building"),
            value: datasets.data == null ? null : String(rows.filter((d) => d.status === "building").length),
            tone: "info",
          },
        ]}
        provenance={{ state: datasets.state, source: datasets.source, readAt: datasets.readAt }}
      />

      {datasets.data == null ? (
        <div className="rounded-lg border border-plane-200 bg-white px-5 py-10 text-center text-sm font-semibold text-freshness-unavailable ">
          {t("unavailable")}
          {datasets.reasonCode ? <MonoCode className="ml-1.5 text-red-700">{datasets.reasonCode.toUpperCase()}</MonoCode> : null}
          {t("notRealData")}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border border-plane-200 bg-white px-5 py-10 text-center text-sm font-semibold text-slate-500 ">
          {t("empty")}
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((d) => {
            const blocked = Boolean(d.blockedReason) || d.status === "blocked";
            return (
              <article key={d.id} className="rounded-lg border border-plane-200 bg-white p-5 ">
                <header className="flex flex-wrap items-center gap-2">
                  <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-xs">{d.id}</MonoCode>
                  <IntelBadge tone={STATUS_TONE(d.status, blocked)}>
                    {blocked ? t("blockedRights") : d.status}
                  </IntelBadge>
                  {d.contentDigest ? (
                    <MonoCode title={d.contentDigest}>{t("digest", { digest: d.contentDigest.slice(0, 14) })}</MonoCode>
                  ) : null}
                </header>
                {d.purpose ? <p className="mt-1.5 text-sm font-semibold text-slate-500">{d.purpose}</p> : null}
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <Fact label={t("facts.items")} value={d.itemCount?.toLocaleString() ?? "—"} />
                  <Fact label={t("facts.sources")} value={d.sourceCount?.toLocaleString() ?? "—"} />
                  <Fact label={t("facts.rights")} value={d.rightsSummary ?? t("perSourceLineage")} />
                  <Fact label={t("facts.consentScope")} value={d.consentScope ?? "—"} />
                  <Fact label={t("facts.built")} value={d.builtAt ? d.builtAt.slice(0, 10) : t("notBuilt")} />
                </dl>
                {blocked ? (
                  <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-800">
                    {d.blockedReason ??
                      t("blockedDefault")}{" "}
                    <a href="/platform/intel/licenses" className="underline">
                      {t("reviewGrant")}
                    </a>
                  </div>
                ) : null}
                {d.lineage.length > 0 ? (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs font-bold text-aivo-primary">
                      {t("lineage", { count: d.lineage.length })}
                    </summary>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {d.lineage.map((s) => (
                        <div key={s.sourceId} className="rounded-xl border border-plane-100 px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-ink">{s.sourceId}</span>
                            {s.grantId ? <MonoCode>{s.grantId}</MonoCode> : <IntelBadge tone="warn">{t("noGrant")}</IntelBadge>}
                          </div>
                          <div className="mt-0.5 text-xs font-semibold text-slate-500">
                            {t("itemsCount", { n: s.items?.toLocaleString() ?? "—" })}{s.rights ? ` · ${s.rights}` : ""}
                          </div>
                        </div>
                      ))}
                    </div>
                  </details>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      <section className="mt-8" aria-labelledby="release-families-heading">
        <h2 id="release-families-heading" className="text-base font-extrabold text-ink">
          {t("releases.heading")}
        </h2>
        <p className="mt-1 text-xs font-semibold text-slate-500">
          {t("releases.intro")}
        </p>
        <div className="mt-3">
          <StatStrip
            items={[
              { label: t("releases.stats.releases"), value: releases.data == null ? null : String(releaseRows.length) },
              {
                label: t("releases.stats.active"),
                value: releases.data == null ? null : String(releaseRows.filter((r) => r.status === "active").length),
                tone: "ok",
              },
              {
                label: t("releases.stats.awaiting"),
                value: releases.data == null ? null : String(releaseRows.filter((r) => r.approvalState !== "approved").length),
                tone: "info",
              },
              {
                label: t("releases.stats.revoked"),
                value:
                  releases.data == null
                    ? null
                    : String(releaseRows.filter((r) => r.containsRevokedSource || r.containsDeletedRecords).length),
                tone: releaseRows.some((r) => r.containsRevokedSource || r.containsDeletedRecords) ? "danger" : "ok",
              },
            ]}
            provenance={{ state: releases.state, source: releases.source, readAt: releases.readAt }}
          />
        </div>
        {releases.data == null ? (
          <div className="mt-3 rounded-lg border border-plane-200 bg-white px-5 py-8 text-center text-sm font-semibold text-freshness-unavailable ">
            {t("releases.unavailable")}
            {releases.reasonCode ? <MonoCode className="ml-1.5 text-red-700">{releases.reasonCode.toUpperCase()}</MonoCode> : null}
            {t("notRealData")}
          </div>
        ) : releaseRows.length === 0 ? (
          <div className="mt-3 rounded-lg border border-plane-200 bg-white px-5 py-8 text-center text-sm font-semibold text-slate-500 ">
            {t("releases.empty")}
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {releaseRows.map((r) => (
              <article key={r.releaseId} className="rounded-lg border border-plane-200 bg-white p-5 ">
                <header className="flex flex-wrap items-center gap-2">
                  <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-xs">{r.releaseId}</MonoCode>
                  <IntelBadge tone={RELEASE_TONE(r)}>{r.status.replace("_", " ")}</IntelBadge>
                  <IntelBadge tone={r.approvalState === "approved" ? "ok" : "warn"}>
                    {r.approvalState === "approved" ? t("releases.approved2") : t("releases.approvalPending")}
                  </IntelBadge>
                  {r.containsRevokedSource ? <IntelBadge tone="danger">{t("releases.revokedSource")}</IntelBadge> : null}
                  {r.containsDeletedRecords ? (
                    <IntelBadge tone="danger">{t("releases.recordsDeleted", { n: r.deletedRecordCount ?? "?" })}</IntelBadge>
                  ) : null}
                  {r.clockSource === "override" ? <IntelBadge tone="warn">{t("releases.clockOverride")}</IntelBadge> : null}
                  {r.releaseManifestDigest ? (
                    <MonoCode title={r.releaseManifestDigest}>{t("releases.manifestDigest", { digest: r.releaseManifestDigest.slice(0, 14) })}</MonoCode>
                  ) : null}
                </header>
                <p className="mt-1.5 text-sm font-semibold text-slate-500">
                  {FAMILY_LABEL[r.family] ? t(`families.${FAMILY_LABEL[r.family]}`) : common("unknown")} · <MonoCode>{r.manifestKind}</MonoCode>
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-6">
                  <Fact label={t("releases.facts.records")} value={r.recordCount?.toLocaleString() ?? "—"} />
                  <Fact label={t("releases.facts.shards")} value={r.shardCount?.toLocaleString() ?? "—"} />
                  <Fact
                    label={t("releases.facts.gates")}
                    value={
                      r.gates.total
                        ? `${t("releases.gatesPass", { pass: r.gates.pass, total: r.gates.total })}${r.gates.fail ? ` · ${t("releases.gatesFail", { n: r.gates.fail })}` : ""}${r.gates.notRun ? ` · ${t("releases.gatesNotRun", { n: r.gates.notRun })}` : ""}`
                        : "—"
                    }
                  />
                  <Fact label={t("releases.facts.store")} value={r.storeKind ?? "—"} />
                  <Fact label={t("releases.facts.principal")} value={r.principal ?? "—"} />
                  <Fact label={t("releases.facts.released")} value={r.releasedAt ? r.releasedAt.slice(0, 10) : "—"} />
                </dl>
                {r.storagePrefix ? (
                  <div className="mt-2 text-xs font-semibold text-slate-500">
                    {t("releases.prefix")} <MonoCode>{r.storagePrefix}</MonoCode>
                    {r.consumerCount ? ` · ${t("releases.consumers", { n: r.consumerCount })}` : ""}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="mt-4 rounded-lg border border-plane-200 bg-white ">
        <ConsoleFooter>
          <span>
            {t("footer.governed")}
          </span>
          <span>
            {t("footer.roles")}
          </span>
        </ConsoleFooter>
      </div>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-extrabold text-slate-500">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-bold text-ink" title={value}>{value}</dd>
    </div>
  );
}
