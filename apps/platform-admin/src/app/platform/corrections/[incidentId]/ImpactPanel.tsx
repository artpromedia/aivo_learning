import { AlertTriangle } from "lucide-react";
import type { ImpactReport } from "@/lib/platform-api/corrections";

export function ImpactPanel({
  impact,
  canPreview,
  busy,
  onPreview,
}: {
  impact: ImpactReport | null;
  canPreview: boolean;
  busy: boolean;
  onPreview: () => void;
}) {
  return (
    <section className="rounded-2xl border border-plane-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-heading text-lg font-semibold text-ink">
            Impact preview
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            As of{" "}
            {impact?.asOf
              ? new Date(impact.asOf).toLocaleString()
              : "not reported by the server"}
          </p>
        </div>
        {canPreview ? (
          <button
            type="button"
            disabled={busy}
            onClick={onPreview}
            className="rounded-lg border border-plane-300 px-3 py-2 text-sm font-bold disabled:opacity-50"
          >
            Run preview
          </button>
        ) : null}
      </div>
      {!impact ? (
        <p className="mt-4 text-sm text-slate-500">
          No impact preview is available yet.
        </p>
      ) : (
        <>
          {impact.coverage === "partial" ? (
            <p
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
              Coverage is partial. Some records may not be represented in this
              preview.
            </p>
          ) : null}
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Known affected", impact.counts.knownAffected],
              ["Uncertain lineage", impact.counts.uncertainLineage],
              ["Already corrected", impact.counts.alreadyCorrected],
              ["Unaffected", impact.counts.unaffected],
            ].map(([label, count]) => (
              <div key={label} className="rounded-xl bg-plane-50 p-4">
                <dt className="text-xs font-bold uppercase text-slate-500">
                  {label}
                </dt>
                <dd className="mt-1 font-heading text-2xl font-semibold tabular-nums text-ink">
                  {count}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-slate-500">
            Report {impact.reportId} · run {impact.runNo} · coverage{" "}
            {impact.coverage}
          </p>
        </>
      )}
    </section>
  );
}
