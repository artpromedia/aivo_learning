import { useTranslations } from "next-intl";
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
  const copy = useTranslations("paA.corrections");
  return (
    <section className="rounded-xl border border-plane-200 bg-white p-5 ">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-heading text-lg font-semibold text-ink">
            {" "}{copy("impactPreview")}{" "}</h3>
          <p className="mt-1 text-xs text-slate-500">
            {" "}{copy("asOf")}{" "}
            {impact?.asOf
              ? new Date(impact.asOf).toLocaleString()
              : copy("notReportedByTheServer")}
          </p>
        </div>
        {canPreview ? (
          <button
            type="button"
            disabled={busy}
            onClick={onPreview}
            className="rounded-lg border border-plane-300 px-3 py-2 text-sm font-bold disabled:opacity-50"
          >
            {" "}{copy("runPreview")}{" "}</button>
        ) : null}
      </div>
      {!impact ? (
        <p className="mt-4 text-sm text-slate-500">
          {" "}{copy("noImpactPreviewIsAvailableYet")}{" "}</p>
      ) : (
        <>
          {impact.coverage === "partial" ? (
            <p
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
              {" "}{copy("coverageIsPartialSomeRecordsMayNot")}{" "}</p>
          ) : null}
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [copy("knownAffected"), impact.counts.knownAffected],
              [copy("uncertainLineage"), impact.counts.uncertainLineage],
              [copy("alreadyCorrected"), impact.counts.alreadyCorrected],
              [copy("unaffected"), impact.counts.unaffected],
            ].map(([label, count]) => (
              <div key={label} className="rounded-xl bg-plane-50 p-4">
                <dt className="text-xs font-bold text-slate-500">
                  {label}
                </dt>
                <dd className="mt-1 font-heading text-xl font-semibold tabular-nums text-ink">
                  {typeof count === "number" && Number.isFinite(count) ? count : copy("notReportedByTheServer")}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-slate-500">
            {" "}{copy("report")}{" "}{impact.reportId} {" "}{copy("run")}{" "}{impact.runNo} {" "}{copy("coverage")}{" "}
            {impact.coverage}
          </p>
        </>
      )}
    </section>
  );
}
