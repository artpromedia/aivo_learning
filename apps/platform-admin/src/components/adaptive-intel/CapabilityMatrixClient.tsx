"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { IntelBadge, MonoCode, ConsoleFooter } from "@/components/intel/IntelChrome";
import {
  CAPABILITY_STATE_META,
  CAPABILITY_STATES,
  facetValues,
  type CapabilityRow,
  type CapabilityState,
} from "@/lib/adaptive-intel/capability-shared";
import { cn } from "@/lib/cn";

/**
 * Capability Matrix client island (ADMIN-CAP-01): facet filters
 * (surface / locale / modality / state) + free-text search over the
 * model-serving capability registry, with per-row state chips mapped onto
 * the intel consoles' badge vocabulary.
 *
 * Honesty invariants:
 *   · a failed registry read renders the DESIGNED unavailable console state
 *     with its reason code — never an empty (implicitly healthy) table;
 *   · rows the adapter downgraded (unknown state, live-without-receipt)
 *     carry their downgrade reason inline;
 *   · verification columns render absence as absence ("No receipt"), never
 *     as a dash that could read as fine.
 */

const FACETS = ["surface", "locale", "modality", "state"] as const;
type Facet = (typeof FACETS)[number];

const dtf = (iso: string | null): string => (iso ? iso.replace("T", " ").slice(0, 16) + " UTC" : "");

export function CapabilityMatrixClient({
  rows,
  readState,
  reasonCode,
}: {
  rows: CapabilityRow[] | null;
  readState: string;
  reasonCode: string | null;
}) {
  const [filters, setFilters] = useState<Record<Facet, string>>({
    surface: "all",
    locale: "all",
    modality: "all",
    state: "all",
  });
  const [q, setQ] = useState("");

  const all = useMemo(() => rows ?? [], [rows]);
  const facetOptions = useMemo(
    () => ({
      surface: facetValues(all, "surface"),
      locale: facetValues(all, "locale"),
      modality: facetValues(all, "modality"),
      state: CAPABILITY_STATES.filter((s) => all.some((r) => r.state === s)),
    }),
    [all],
  );

  const visible = useMemo(() => {
    const query = q.trim().toLowerCase();
    return all
      .filter((r) => filters.surface === "all" || r.surface === filters.surface)
      .filter((r) => filters.locale === "all" || r.locale === filters.locale)
      .filter((r) => filters.modality === "all" || r.modality === filters.modality)
      .filter((r) => filters.state === "all" || r.state === filters.state)
      .filter(
        (r) =>
          !query ||
          r.capability.toLowerCase().includes(query) ||
          (r.tutorSubject ?? "").toLowerCase().includes(query) ||
          (r.worker ?? "").toLowerCase().includes(query) ||
          (r.owner ?? "").toLowerCase().includes(query),
      );
  }, [all, filters, q]);

  if (rows == null) {
    // The designed unavailable console state — itself a deliverable. The
    // registry could not be read, so capability states are UNKNOWN here:
    // that is not an all-clear and it is not an outage claim either.
    return (
      <div className="rounded-[20px] border border-plane-200 bg-white p-8 text-center shadow-sm">
        <h2 className="font-heading text-lg font-semibold text-ink">
          The capability registry could not be read
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-[13px] font-semibold leading-relaxed text-slate-500">
          Capability states are unknown from this console right now — unknown, not green and not
          red. No capability is claimed live and none is claimed down; states come only from the
          registry&apos;s signed verification receipts, and a route&apos;s existence never renders
          green.
        </p>
        <p className="mt-3 text-[12px] font-semibold text-slate-400">
          Read state: <MonoCode className="text-red-600">{readState.toUpperCase()}</MonoCode>
          {reasonCode ? (
            <>
              {" · "}
              <MonoCode className="text-red-600">{reasonCode.toUpperCase()}</MonoCode>
            </>
          ) : null}
        </p>
        <p className="mt-1 text-[12px] font-semibold text-slate-400">
          Runbook: model-serving-svc must serve the capability registry
          (28-CLAUDE-CODE-BACKEND-DEPENDENCIES.md · item 9, verification receipts feed).
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b border-plane-100 px-5 py-3">
        <label className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search capability, tutor, worker, owner…"
            className="h-9 w-64 rounded-xl border border-plane-200 bg-plane-50/50 pl-8 pr-3 text-[12.5px] font-semibold text-ink placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-aivo-primary/30"
          />
        </label>
        {FACETS.map((facet) => (
          <label key={facet} className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.05em] text-slate-400">
            {facet}
            <select
              value={filters[facet]}
              onChange={(e) => setFilters((f) => ({ ...f, [facet]: e.target.value }))}
              className="h-9 rounded-xl border border-plane-200 bg-white px-2 text-[12.5px] font-bold normal-case tracking-normal text-ink focus:outline-none focus:ring-2 focus:ring-aivo-primary/30"
            >
              <option value="all">All</option>
              {facetOptions[facet].map((v) => (
                <option key={v} value={v}>
                  {facet === "state" ? CAPABILITY_STATE_META[v as CapabilityState].word : v}
                </option>
              ))}
            </select>
          </label>
        ))}
        <span className="ml-auto text-[11.5px] font-semibold text-slate-400">
          {visible.length} of {all.length} rows
        </span>
      </div>

      {visible.length === 0 ? (
        <div className="px-5 py-10 text-center text-[13px] font-semibold text-slate-400">
          {all.length === 0
            ? "The registry answered with zero capability rows — a truthful empty, not a failure."
            : "No rows match the current filters."}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px] text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                <th className="sticky left-0 bg-white px-5 py-2.5">Capability</th>
                <th className="px-3 py-2.5">Surface</th>
                <th className="px-3 py-2.5">Tutor / subject</th>
                <th className="px-3 py-2.5">Grade band</th>
                <th className="px-3 py-2.5">Locale</th>
                <th className="px-3 py-2.5">Modality</th>
                <th className="px-3 py-2.5">Worker</th>
                <th className="px-3 py-2.5">State</th>
                <th className="px-3 py-2.5">Last verified</th>
                <th className="px-3 py-2.5">Evidence</th>
                <th className="px-3 py-2.5">Fallback</th>
                <th className="px-3 py-2.5">Owner</th>
                <th className="px-3 py-2.5">Runbook</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const meta = CAPABILITY_STATE_META[r.state];
                return (
                  <tr key={`${r.capability}·${r.surface}·${r.locale ?? ""}·${r.modality ?? ""}·${r.tutorSubject ?? ""}`} className="border-b border-plane-50 align-top">
                    <td className="sticky left-0 bg-white px-5 py-2.5 font-bold text-ink">{r.capability}</td>
                    <td className="px-3 py-2.5 font-semibold text-slate-600">{r.surface}</td>
                    <td className="px-3 py-2.5 font-semibold text-slate-600">{r.tutorSubject ?? "—"}</td>
                    <td className="px-3 py-2.5 font-semibold text-slate-600">{r.gradeBand ?? "—"}</td>
                    <td className="px-3 py-2.5"><MonoCode>{r.locale ?? "—"}</MonoCode></td>
                    <td className="px-3 py-2.5 font-semibold text-slate-600">{r.modality ?? "—"}</td>
                    <td className="px-3 py-2.5"><MonoCode>{r.worker ?? "—"}</MonoCode></td>
                    <td className="px-3 py-2.5">
                      <IntelBadge tone={meta.tone} title={r.stateReason ?? undefined}>
                        {meta.word}
                      </IntelBadge>
                      {r.claimedState ? (
                        <div className="mt-1 text-[10.5px] font-bold text-slate-400">
                          claimed <MonoCode>{r.claimedState}</MonoCode> · {r.stateReason}
                        </div>
                      ) : null}
                    </td>
                    <td className={cn("px-3 py-2.5 font-semibold", r.lastVerifiedAt ? "text-slate-600" : "text-slate-400")}>
                      {r.lastVerifiedAt ? dtf(r.lastVerifiedAt) : "Never verified"}
                    </td>
                    <td className="px-3 py-2.5">
                      {r.evidenceRef ? (
                        <MonoCode title={r.evidenceRef}>{r.evidenceRef}</MonoCode>
                      ) : (
                        <span className="text-[11px] font-bold text-slate-400">No receipt</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-600">{r.fallback ?? "—"}</td>
                    <td className="px-3 py-2.5 font-semibold text-slate-600">{r.owner ?? "—"}</td>
                    <td className="px-3 py-2.5">{r.runbookRef ? <MonoCode>{r.runbookRef}</MonoCode> : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConsoleFooter>
        <span>
          States come from signed verification receipts — a route&apos;s existence never renders
          green. Rows without a receipt render Not run by construction.
        </span>
        <span>Read-only console · aggregate only, no learner data on this wire.</span>
      </ConsoleFooter>
    </div>
  );
}
