import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import { getIntelDatasets } from "@/lib/platform-api/intel";

const STATUS_TONE = (status: string, blocked: boolean): IntelTone =>
  blocked ? "danger" : status === "approved" ? "ok" : status === "building" ? "info" : "neutral";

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

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            Builds + approvals run through the governed registry API (receipt-signed, RAI-gated) —
            this console never mutates a manifest.
          </span>
          <span>Approval: Platform Admin, Responsible AI Reviewer · Builds: ML Platform Engineer</span>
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
