"use client";

// Audit & Governance console island (spec 12, screen 16). The immutable
// event table with on-page filters (actor / action / target / date range —
// they narrow the served page only; the server cursor stays authoritative),
// and the export explanation: export runs ONLY through the audited export
// queue, so the button opens an explanation — never a synchronous download.
// Honest states: unavailable names the reason code + Retry; empty is a
// truthful zero; filtered-empty says the filters (not the service) hid rows.
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/primitives";
import { UnavailableValue } from "@/components/ui/FreshnessBadge";
import { ConsoleFooter, IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { SignatureStateCell } from "@/components/model-ops/ModelOpsBits";
import type { ModelOpsAuditFeed } from "@/lib/platform-api/model-ops-shared";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import { COPY } from "@/copy";

const FILTER_FIELDS = [
  { key: "actor", label: "actor" },
  { key: "action", label: "action" },
  { key: "target", label: "target" },
] as const;
type FilterKey = (typeof FILTER_FIELDS)[number]["key"];

export function AuditClient({ read }: { read: OverviewSourceResult<ModelOpsAuditFeed> }) {
  const router = useRouter();
  const [filters, setFilters] = useState<Record<FilterKey, string>>({
    actor: "",
    action: "",
    target: "",
  });
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [exportOpen, setExportOpen] = useState(false);

  const events = useMemo(() => read.data?.events ?? [], [read.data]);
  const filtered = useMemo(() => {
    const norm = (s: string) => s.trim().toLowerCase();
    return events.filter((e) => {
      if (norm(filters.actor) && !e.actor.toLowerCase().includes(norm(filters.actor))) return false;
      if (norm(filters.action) && !e.action.toLowerCase().includes(norm(filters.action))) return false;
      if (
        norm(filters.target) &&
        !(e.target ?? "").toLowerCase().includes(norm(filters.target))
      ) {
        return false;
      }
      // Date-range filters compare the UTC timestamp lexicographically (ISO).
      if (fromDate && e.at.slice(0, 10) < fromDate) return false;
      if (toDate && e.at.slice(0, 10) > toDate) return false;
      return true;
    });
  }, [events, filters, fromDate, toDate]);
  const isFiltered =
    Object.values(filters).some((v) => v.trim() !== "") || fromDate !== "" || toDate !== "";

  if (read.data == null) {
    return (
      <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center shadow-sm">
        <div className="text-[13.5px] font-semibold text-freshness-unavailable">
          {COPY.modelOps.unavailableTitle}
          {read.reasonCode ? (
            <MonoCode className="ml-1.5 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
          . {COPY.modelOps.unavailableBody}
        </div>
        <div className="mt-3 flex justify-center">
          <UnavailableValue onRetry={() => router.refresh()} />
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Filter bar + export note (screen 16) */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <IntelBadge tone="violet" title="This console reads the model-ops scope of the audit chain">
          scope: model-ops
        </IntelBadge>
        {FILTER_FIELDS.map((f) => (
          <label key={f.key} className="inline-flex items-center gap-1.5">
            <span className="text-[11px] font-extrabold text-slate-400">+ {f.label}</span>
            <input
              type="text"
              value={filters[f.key]}
              onChange={(e) => setFilters((prev) => ({ ...prev, [f.key]: e.target.value }))}
              aria-label={`Filter by ${f.label}`}
              className="h-8 w-32 rounded-xl border border-plane-200 bg-white px-2.5 text-[12px] font-semibold text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
            />
          </label>
        ))}
        <label className="inline-flex items-center gap-1.5">
          <span className="text-[11px] font-extrabold text-slate-400">+ date range</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date (UTC)"
            className="h-8 rounded-xl border border-plane-200 bg-white px-2 text-[12px] font-semibold text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
          />
          <span className="text-[11px] font-bold text-slate-400" aria-hidden>
            →
          </span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date (UTC)"
            className="h-8 rounded-xl border border-plane-200 bg-white px-2 text-[12px] font-semibold text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
          />
        </label>
        <span className="ml-auto flex items-center gap-2">
          <span className="hidden text-[11.5px] font-semibold text-slate-400 md:inline">
            {COPY.modelOps.auditExportTitle} — no synchronous download
          </span>
          <Button variant="secondary" onClick={() => setExportOpen(true)}>
            Export…
          </Button>
        </span>
      </div>

      {events.length === 0 ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
          {COPY.modelOps.auditEmpty}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
          {COPY.grid.emptyFiltered}{" "}
          <button
            type="button"
            onClick={() => {
              setFilters({ actor: "", action: "", target: "" });
              setFromDate("");
              setToDate("");
            }}
            className="font-bold text-aivo-primary underline decoration-dotted underline-offset-2"
          >
            {COPY.grid.clearFilters}
          </button>
        </div>
      ) : (
        <div className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <caption className="sr-only">
                Model operations audit events — immutable, signature-chained
              </caption>
              <thead>
                <tr className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                  <th scope="col" className="px-5 py-3">When (UTC)</th>
                  <th scope="col" className="px-3 py-3">Actor · role</th>
                  <th scope="col" className="px-3 py-3">Action</th>
                  <th scope="col" className="px-3 py-3">Target</th>
                  <th scope="col" className="px-3 py-3">Before → after</th>
                  <th scope="col" className="px-3 py-3">Reason</th>
                  <th scope="col" className="px-3 py-3">Correlation · receipt</th>
                  <th scope="col" className="px-3 py-3">Signature</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e) => (
                  <tr
                    key={e.eventId}
                    className="border-t border-plane-100 align-top text-[12px] font-semibold text-slate-600"
                  >
                    <td className="whitespace-nowrap px-5 py-2.5">
                      <MonoCode className="tabular-nums">{e.at}</MonoCode>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-extrabold text-ink">{e.actor}</div>
                      <div className="text-[10.5px] font-bold text-slate-400">
                        {e.actorKind === "service"
                          ? "service identity"
                          : e.actorRole ?? (e.actorKind === "human" ? "human operator" : "—")}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <MonoCode className="text-aivo-primary">{e.action}</MonoCode>
                    </td>
                    <td className="px-3 py-2.5">
                      {e.target ? <MonoCode>{e.target}</MonoCode> : "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <MonoCode>
                        {e.before ?? "—"} → {e.after ?? "—"}
                      </MonoCode>
                    </td>
                    <td className="max-w-[220px] px-3 py-2.5 text-[12px] leading-snug">
                      {e.reason ?? "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      {e.correlationId ? <MonoCode>{e.correlationId}</MonoCode> : "—"}
                      {e.receiptRef ? (
                        <div className="mt-0.5">
                          <MonoCode>{e.receiptRef}</MonoCode>
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5">
                      <SignatureStateCell state={e.signatureState} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ConsoleFooter>
            <span>{COPY.modelOps.footerReadOnlyAudit}</span>
            <span>
              {isFiltered
                ? `${filtered.length} of ${events.length} on this page · ${COPY.modelOps.auditFiltersLocalNote}`
                : read.data.total == null
                  ? `${events.length} on this page · server total not served`
                  : `1–${events.length} of ${read.data.total.toLocaleString("en-US")} · server cursor`}
            </span>
          </ConsoleFooter>
        </div>
      )}

      {/* Export explanation — the audited export queue, never a sync download */}
      {exportOpen ? (
        <>
          <div
            className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-[2px]"
            onClick={() => setExportOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={COPY.modelOps.auditExportTitle}
            className="fixed left-1/2 top-1/2 z-[101] w-[480px] max-w-[calc(100vw-40px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-plane-200 bg-white p-6 shadow-2xl"
          >
            <h2 className="font-heading text-[17px] font-semibold text-ink">
              {COPY.modelOps.auditExportTitle}
            </h2>
            <p className="mt-2 text-[13px] font-semibold leading-relaxed text-slate-600">
              {COPY.modelOps.auditExportBody}
            </p>
            <div className="mt-4 flex justify-end">
              <Button variant="ghost" onClick={() => setExportOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
