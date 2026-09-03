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
 * the label only helps an operator scan the list. */
const FAMILY_LABEL: Record<string, string> = {
  curriculum_reference_graph: "Curriculum reference graph",
  aivo_educore_sft: "aivo-educore SFT",
  aivo_embed_pairs: "aivo-embed pairs",
  aivo_kt_event_sequences: "aivo-kt event sequences",
  aivo_policy_logged_decisions: "aivo-policy logged decisions",
  evaluation_only_suites: "Evaluation-only suites",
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
  const canManage = mayManage(view, "intel-datasets");
  const datasets = await getIntelDatasets();
  const rows = datasets.data ?? [];
  const releases = await getDatasetReleases();
  const releaseRows = releases.data?.releases ?? [];

  return (
    <>
      <PageHeader
        title="Training Data"
        subtitle="Dataset manifests with rights lineage. Consent is read at build AND re-checked at approval; a disputed grant structurally blocks approval until it resolves or the affected items are rebuilt out."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Manifests", value: datasets.data == null ? null : String(rows.length) },
          {
            label: "Approved",
            value: datasets.data == null ? null : String(rows.filter((d) => d.status === "approved").length),
            tone: "ok",
          },
          {
            label: "Blocked — rights",
            value: datasets.data == null ? null : String(rows.filter((d) => d.blockedReason || d.status === "blocked").length),
            tone: rows.some((d) => d.blockedReason || d.status === "blocked") ? "danger" : "ok",
          },
          {
            label: "Building",
            value: datasets.data == null ? null : String(rows.filter((d) => d.status === "building").length),
            tone: "info",
          },
        ]}
        provenance={{ state: datasets.state, source: datasets.source, readAt: datasets.readAt }}
      />

      {datasets.data == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          The dataset registry could not be read
          {datasets.reasonCode ? <MonoCode className="ml-1.5 text-red-600">{datasets.reasonCode.toUpperCase()}</MonoCode> : null}
          . Nothing here is real data.
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
          No dataset manifests registered. Manifests are created by the governed build pipeline
          (aivo-ml) with per-source rights lineage — never assembled ad hoc.
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((d) => {
            const blocked = Boolean(d.blockedReason) || d.status === "blocked";
            return (
              <article key={d.id} className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
                <header className="flex flex-wrap items-center gap-2">
                  <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">{d.id}</MonoCode>
                  <IntelBadge tone={STATUS_TONE(d.status, blocked)}>
                    {blocked ? "Blocked — rights" : d.status}
                  </IntelBadge>
                  {d.contentDigest ? (
                    <MonoCode title={d.contentDigest}>digest {d.contentDigest.slice(0, 14)}…</MonoCode>
                  ) : null}
                </header>
                {d.purpose ? <p className="mt-1.5 text-[13px] font-semibold text-slate-500">{d.purpose}</p> : null}
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <Fact label="Items" value={d.itemCount?.toLocaleString() ?? "—"} />
                  <Fact label="Sources" value={d.sourceCount?.toLocaleString() ?? "—"} />
                  <Fact label="Rights" value={d.rightsSummary ?? "per-source lineage"} />
                  <Fact label="Consent scope" value={d.consentScope ?? "—"} />
                  <Fact label="Built" value={d.builtAt ? d.builtAt.slice(0, 10) : "not built"} />
                </dl>
                {blocked ? (
                  <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] font-bold text-red-800">
                    {d.blockedReason ??
                      "This manifest cites a grant that is no longer clean. Approval is structurally blocked until the dispute resolves or the affected items are rebuilt out."}{" "}
                    <a href="/platform/intel/licenses" className="underline">
                      Review the grant in Licenses →
                    </a>
                  </div>
                ) : null}
                {d.lineage.length > 0 ? (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-[12.5px] font-bold text-aivo-primary">
                      Lineage ({d.lineage.length} sources)
                    </summary>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {d.lineage.map((s) => (
                        <div key={s.sourceId} className="rounded-xl border border-plane-100 px-3 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-ink">{s.sourceId}</span>
                            {s.grantId ? <MonoCode>{s.grantId}</MonoCode> : <IntelBadge tone="warn">no grant</IntelBadge>}
                          </div>
                          <div className="mt-0.5 text-[11.5px] font-semibold text-slate-400">
                            {s.items?.toLocaleString() ?? "—"} items{s.rights ? ` · ${s.rights}` : ""}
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
        <h2 id="release-families-heading" className="text-[15px] font-extrabold text-ink">
          Release families
        </h2>
        <p className="mt-1 text-[12.5px] font-semibold text-slate-500">
          Versioned dataset releases from the 0256 registry: one family per release, distinct manifest
          kind, storage prefix and principal. Only metadata is registered here — shards and indexes stay in
          the object store, and the console never reads a record.
        </p>
        <div className="mt-3">
          <StatStrip
            items={[
              { label: "Releases", value: releases.data == null ? null : String(releaseRows.length) },
              {
                label: "Active",
                value: releases.data == null ? null : String(releaseRows.filter((r) => r.status === "active").length),
                tone: "ok",
              },
              {
                label: "Awaiting approval",
                value: releases.data == null ? null : String(releaseRows.filter((r) => r.approvalState !== "approved").length),
                tone: "info",
              },
              {
                label: "Revoked / deleted",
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
          <div className="mt-3 rounded-[20px] border border-plane-200 bg-white px-5 py-8 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
            The release registry could not be read
            {releases.reasonCode ? <MonoCode className="ml-1.5 text-red-600">{releases.reasonCode.toUpperCase()}</MonoCode> : null}
            . Nothing here is real data.
          </div>
        ) : releaseRows.length === 0 ? (
          <div className="mt-3 rounded-[20px] border border-plane-200 bg-white px-5 py-8 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
            No dataset release has been seeded. Releases are produced by the governed release CLI
            (aivo-ml release_dataset → seed_canonical_stores) after every gate carried a real measurement and
            two distinct approvers signed the final manifest — never assembled here.
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {releaseRows.map((r) => (
              <article key={r.releaseId} className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
                <header className="flex flex-wrap items-center gap-2">
                  <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">{r.releaseId}</MonoCode>
                  <IntelBadge tone={RELEASE_TONE(r)}>{r.status.replace("_", " ")}</IntelBadge>
                  <IntelBadge tone={r.approvalState === "approved" ? "ok" : "warn"}>
                    {r.approvalState === "approved" ? "approved (2 signers)" : "approval pending"}
                  </IntelBadge>
                  {r.containsRevokedSource ? <IntelBadge tone="danger">revoked source</IntelBadge> : null}
                  {r.containsDeletedRecords ? (
                    <IntelBadge tone="danger">{`${r.deletedRecordCount ?? "?"} record(s) deleted`}</IntelBadge>
                  ) : null}
                  {r.clockSource === "override" ? <IntelBadge tone="warn">clock override (dev posture)</IntelBadge> : null}
                  {r.releaseManifestDigest ? (
                    <MonoCode title={r.releaseManifestDigest}>manifest {r.releaseManifestDigest.slice(0, 14)}…</MonoCode>
                  ) : null}
                </header>
                <p className="mt-1.5 text-[13px] font-semibold text-slate-500">
                  {FAMILY_LABEL[r.family] ?? r.family} · <MonoCode>{r.manifestKind}</MonoCode>
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-6">
                  <Fact label="Records" value={r.recordCount?.toLocaleString() ?? "—"} />
                  <Fact label="Shards" value={r.shardCount?.toLocaleString() ?? "—"} />
                  <Fact
                    label="Gates"
                    value={r.gates.total ? `${r.gates.pass}/${r.gates.total} pass${r.gates.fail ? ` · ${r.gates.fail} fail` : ""}${r.gates.notRun ? ` · ${r.gates.notRun} not run` : ""}` : "—"}
                  />
                  <Fact label="Store" value={r.storeKind ?? "—"} />
                  <Fact label="Principal" value={r.principal ?? "—"} />
                  <Fact label="Released" value={r.releasedAt ? r.releasedAt.slice(0, 10) : "—"} />
                </dl>
                {r.storagePrefix ? (
                  <div className="mt-2 text-[11.5px] font-semibold text-slate-400">
                    prefix <MonoCode>{r.storagePrefix}</MonoCode>
                    {r.consumerCount ? ` · ${r.consumerCount} consumer(s)` : ""}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            Builds + approvals run through the governed registry API (receipt-signed, RAI-gated) —
            this console never mutates a manifest.
          </span>
          <span>
            Approval: Platform Admin, Responsible AI Reviewer · Builds: ML Platform Engineer · Release
            approvals: legal/rights + educational/data, two distinct signers
          </span>
        </ConsoleFooter>
      </div>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">{label}</dt>
      <dd className="mt-0.5 truncate text-[13px] font-bold text-ink" title={value}>{value}</dd>
    </div>
  );
}
