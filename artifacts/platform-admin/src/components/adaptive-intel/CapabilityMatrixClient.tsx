"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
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
 *
 * Localization boundary (audit UI-STR-06). Product-owned copy — headings,
 * filter labels, counts, empty and unavailable states, the state words —
 * comes from the admin catalogs. Operator DATA does not: worker names,
 * evidence references, locale tags, fallbacks, owners, runbook refs and the
 * raw read-state/reason codes stay verbatim, because those are precisely
 * what an authorized operator opened this console to read. Translating an
 * evidence reference would destroy it.
 *
 * The unavailable state used to end with an engineering handoff — a backend
 * instruction and the filename of an internal dependency document. That is
 * not a next action for the operator reading it. It is replaced by a real
 * one (retry, then escalate to the owning on-call), with the diagnostic
 * codes kept in an explicitly labelled technical-details area rather than
 * standing in for the explanation.
 */

const FACETS = ["surface", "locale", "modality", "state"] as const;
type Facet = (typeof FACETS)[number];

export function CapabilityMatrixClient({
  rows,
  readState,
  reasonCode,
  onRetry,
}: {
  rows: CapabilityRow[] | null;
  readState: string;
  reasonCode: string | null;
  /** Re-reads the registry. Omitted when the host page cannot re-fetch — the
   *  action is then not offered at all, rather than shown and doing nothing. */
  onRetry?: () => void;
}) {
  const t = useTranslations("platformB.intel");
  const common = useTranslations("platformB.common");
  const format = useFormatter();
  const [filters, setFilters] = useState<Record<Facet, string>>({
    surface: "all",
    locale: "all",
    modality: "all",
    state: "all",
  });
  const [q, setQ] = useState("");

  /** A verification timestamp, in the operator's locale and timezone.
   *  Previously this sliced the ISO string and appended " UTC", which is
   *  neither localized nor the reader's own clock. */
  const verifiedAt = (iso: string | null): string =>
    iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "";

  /** The reviewed word for a capability state; the raw code stays on the row. */
  const stateWord = (state: CapabilityState): string => t(`capability.states.${state}`);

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
      <div className="rounded-lg border border-plane-200 bg-white p-8 text-center ">
        <h2 className="font-heading text-lg font-semibold text-ink">
          {t("capability.unavailable.title")}
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm font-semibold leading-relaxed text-slate-500">
          {t("capability.unavailable.body")}
        </p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 min-h-[44px] rounded-xl border border-plane-200 px-4 text-sm font-bold text-ink hover:bg-plane-50 focus:outline-none focus:ring-2 focus:ring-aivo-primary/30"
          >
            {t("capability.unavailable.action")}
          </button>
        ) : null}
        <p className="mx-auto mt-3 max-w-xl text-xs font-semibold text-slate-500">
          {t("capability.unavailable.escalate")}
        </p>
        {/* Authorized operator diagnostics, kept and clearly labelled as such
            — available to the people who need them, without standing in for
            the explanation above. */}
        <details className="mx-auto mt-4 max-w-xl text-left">
          <summary className="cursor-pointer text-xs font-extrabold text-slate-500">
            {t("capability.technicalDetails")}
          </summary>
          <p className="mt-2 text-xs font-semibold text-slate-500">
            {t("capability.readState")}:{" "}
            <MonoCode className="text-red-700">{readState.toUpperCase()}</MonoCode>
            {reasonCode ? (
              <>
                {" · "}
                {t("capability.reasonCode")}:{" "}
                <MonoCode className="text-red-700">{reasonCode.toUpperCase()}</MonoCode>
              </>
            ) : null}
          </p>
        </details>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-plane-200 bg-white ">
      <div className="flex flex-wrap items-center gap-2 border-b border-plane-100 px-5 py-3">
        <label className="relative">
          <span className="sr-only">{t("search.capability")}</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("search.capability")}
            className="h-9 w-64 rounded-xl border border-plane-200 bg-plane-50/50 pl-8 pr-3 text-xs font-semibold text-ink placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-aivo-primary/30"
          />
        </label>
        {FACETS.map((facet) => (
          <label key={facet} className="flex items-center gap-1.5 text-xs font-extrabold text-slate-500">
            {t(`filters.${facet}`)}
            <select
              value={filters[facet]}
              onChange={(e) => setFilters((f) => ({ ...f, [facet]: e.target.value }))}
              className="h-9 rounded-xl border border-plane-200 bg-white px-2 text-xs font-bold normal-case tracking-normal text-ink focus:outline-none focus:ring-2 focus:ring-aivo-primary/30"
            >
              <option value="all">{t("filters.all")}</option>
              {facetOptions[facet].map((v) => (
                // A state gets its reviewed word; a surface/locale/modality is
                // registry DATA and is shown exactly as the registry has it.
                <option key={v} value={v}>
                  {facet === "state" ? stateWord(v as CapabilityState) : v}
                </option>
              ))}
            </select>
          </label>
        ))}
        <span className="ml-auto text-xs font-semibold text-slate-500">
          {t("rowCount", {
            visible: format.number(visible.length),
            total: format.number(all.length),
          })}
        </span>
      </div>

      {visible.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm font-semibold text-slate-500">
          {all.length === 0 ? t("capability.emptyRegistry") : t("capability.noMatches")}
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label={common("tableRegion")}
          className="overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          <table className="w-full min-w-[1080px] text-left text-xs">
            <thead>
              <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                <th scope="col" className="sticky left-0 bg-white px-5 py-2.5">{t("capability.columns.capability")}</th>
                <th scope="col" className="px-3 py-2.5">{t("capability.columns.surface")}</th>
                <th scope="col" className="px-3 py-2.5">{t("capability.columns.tutorSubject")}</th>
                <th scope="col" className="px-3 py-2.5">{t("capability.columns.gradeBand")}</th>
                <th scope="col" className="px-3 py-2.5">{t("capability.columns.locale")}</th>
                <th scope="col" className="px-3 py-2.5">{t("capability.columns.modality")}</th>
                <th scope="col" className="px-3 py-2.5">{t("capability.columns.worker")}</th>
                <th scope="col" className="px-3 py-2.5">{t("capability.columns.state")}</th>
                <th scope="col" className="px-3 py-2.5">{t("capability.columns.lastVerified")}</th>
                <th scope="col" className="px-3 py-2.5">{t("capability.columns.evidence")}</th>
                <th scope="col" className="px-3 py-2.5">{t("capability.columns.fallback")}</th>
                <th scope="col" className="px-3 py-2.5">{t("capability.columns.owner")}</th>
                <th scope="col" className="px-3 py-2.5">{t("capability.columns.runbook")}</th>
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
                    <td className="px-3 py-2.5" data-capability-state={r.state}>
                      <IntelBadge tone={meta.tone} title={r.stateReason ?? undefined}>
                        {stateWord(r.state)}
                      </IntelBadge>
                      {r.claimedState ? (
                        // The claim the adapter DOWNGRADED, kept visible so the
                        // downgrade is auditable. The claimed value and its
                        // reason are registry data and stay verbatim.
                        <div className="mt-1 text-xs font-bold text-slate-500">
                          {t("capability.claimed", {
                            state: r.claimedState,
                            reason: r.stateReason ?? "—",
                          })}
                        </div>
                      ) : null}
                    </td>
                    <td className={cn("px-3 py-2.5 font-semibold", r.lastVerifiedAt ? "text-slate-600" : "text-slate-500")}>
                      {r.lastVerifiedAt ? verifiedAt(r.lastVerifiedAt) : t("capability.neverVerified")}
                    </td>
                    <td className="px-3 py-2.5">
                      {r.evidenceRef ? (
                        <MonoCode title={r.evidenceRef}>{r.evidenceRef}</MonoCode>
                      ) : (
                        <span className="text-xs font-bold text-slate-500">
                          {t("capability.noReceipt")}
                        </span>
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
        <span>{t("capability.footer.receipts")}</span>
        <span>{t("capability.footer.scope")}</span>
      </ConsoleFooter>
    </div>
  );
}
