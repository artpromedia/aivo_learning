import * as React from "react";
import type { FamilyPlanVM } from "@/lib/marketing/family-pricing-types";
import {
  buildSupportCostComparisonRows,
  COST_COMPARISON_CHECKED_DATE,
  COST_COMPARISON_CHECKED_LABEL,
} from "@/lib/marketing/support-cost-comparison";

/**
 * Plain-language U.S. monthly support cost comparison table.
 *
 * Renders an accessible semantic table on md+ viewports and zero-horizontal-scroll
 * stacked cards retaining explicit row & column labels on 320–390px screens.
 * Never sums alternatives as "savings" and explicitly clarifies that Aivo's
 * optional therapist/teacher accounts are collaboration seats, not hired labor.
 */
export function SupportCostComparisonTable({
  plans,
  omitComparatorIds,
}: {
  plans: readonly FamilyPlanVM[];
  omitComparatorIds?: readonly string[];
}) {
  const rows = buildSupportCostComparisonRows(plans, { omitComparatorIds });
  if (rows.length === 0) return null;

  return (
    <section
      aria-labelledby="support-cost-comparison-heading"
      data-testid="support-cost-comparison"
      data-checked-date={COST_COMPARISON_CHECKED_DATE}
      className="mx-auto mt-14 max-w-[1240px] px-6"
    >
      <div className="rounded-2xl border border-subtle bg-surface p-6 sm:p-8">
        <div className="max-w-[72ch]">
          <p className="font-body text-xs font-extrabold uppercase tracking-wider text-muted-strong">
            U.S. monthly cost context · Checked {COST_COMPARISON_CHECKED_LABEL}
          </p>
          <h2
            id="support-cost-comparison-heading"
            className="mt-2 font-heading text-2xl font-bold text-ink"
          >
            How Aivo compares with common U.S. learning and tutoring options
          </h2>
          <p className="mt-2 font-body text-sm leading-relaxed text-muted-strong">
            Different tools solve different parts of a week. Use this table to compare typical monthly U.S. costs side by side — not as a bundle of savings.
          </p>
        </div>

        {/* Desktop semantic table */}
        <div className="mt-6 hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left font-body text-sm">
            <thead>
              <tr className="border-b border-strong text-xs font-extrabold uppercase tracking-wider text-muted-strong">
                <th scope="col" className="py-3 pe-4">Option</th>
                <th scope="col" className="py-3 pe-4">Category</th>
                <th scope="col" className="py-3 pe-4">Typical U.S. monthly cost</th>
                <th scope="col" className="py-3">What it covers</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  data-testid={`cost-row-${row.id}`}
                  className={`border-b border-subtle align-top ${
                    row.isAivo ? "bg-card font-semibold" : ""
                  }`}
                >
                  <th scope="row" className="py-3.5 pe-4 font-heading text-sm font-bold text-ink">
                    {row.provider}
                  </th>
                  <td className="py-3.5 pe-4 text-muted-strong">{row.category}</td>
                  <td className="whitespace-nowrap py-3.5 pe-4 font-bold text-ink">
                    {row.monthlyCost}
                  </td>
                  <td className="py-3.5 text-ink-2">
                    <p className="leading-relaxed">{row.scopeSummary}</p>
                    <p className="mt-1 text-xs text-muted">{row.citation}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile zero-horizontal-scroll stacked cards retaining row & column headers */}
        <div className="mt-5 flex flex-col gap-3 md:hidden" data-testid="support-cost-comparison-mobile">
          {rows.map((row) => (
            <article
              key={row.id}
              data-testid={`cost-card-${row.id}`}
              className={`rounded-xl border p-4 ${
                row.isAivo ? "border-primary bg-card shadow-sm" : "border-subtle bg-card"
              }`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-heading text-base font-bold text-ink">{row.provider}</h3>
                <p className="font-body text-sm font-extrabold text-ink">{row.monthlyCost}</p>
              </div>
              <dl className="mt-2.5 space-y-1.5 font-body text-xs">
                <div>
                  <dt className="inline font-bold text-muted-strong">Category: </dt>
                  <dd className="inline text-ink-2">{row.category}</dd>
                </div>
                <div>
                  <dt className="font-bold text-muted-strong">What it covers</dt>
                  <dd className="mt-0.5 leading-relaxed text-ink-2">{row.scopeSummary}</dd>
                </div>
                <div>
                  <dt className="sr-only">Source</dt>
                  <dd className="text-muted">{row.citation}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>

        <p className="mt-5 border-t border-subtle pt-4 font-body text-xs leading-relaxed text-muted-strong">
          For context only — these options are not interchangeable and are not summed as savings. Optional therapist and teacher seats on Aivo Premium provide read/collaboration access for adults your family invites and do not include hired clinical or tutoring labor. Aivo Focus is sold separately.
        </p>
      </div>
    </section>
  );
}
