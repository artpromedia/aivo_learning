import * as React from "react";
import { getTranslations } from "next-intl/server";

/**
 * Homepage section 4 — why Aivo is different.
 *
 * A CATEGORY comparison, not a competitor comparison. Legal constraint from the
 * GTM plan: no competitor is named without approval, and no superiority claim
 * is made that we cannot support. So the columns describe generic approaches
 * ("generic AI chatbot", "practice app", "single-subject tool") and the rows
 * describe what each category structurally does — a claim about architecture,
 * which is defensible, rather than about quality, which is not.
 *
 * The footnote is load-bearing, not boilerplate: it is what keeps this table on
 * the right side of comparative-advertising rules.
 *
 * Implementation: a real <table> so it is navigable by screen reader with row
 * and column context; horizontal scroll inside a labelled region below 760px
 * rather than squashing cells to unreadable widths.
 */

const ROWS = ["understanding", "adaptation", "alignment", "evidence", "iep", "authority"] as const;
const COLUMNS = ["chatbot", "practice", "singleSubject"] as const;

export async function DifferenceSection() {
  const t = await getTranslations("marketing.home.difference");

  return (
    <section className="@container bg-card">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <div className="mb-8 max-w-[680px]">
          <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">
            {t("eyebrow")}
          </p>
          <h2 className="mt-2.5 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
          <p className="mt-2.5 font-body text-base leading-relaxed text-muted">{t("body")}</p>
        </div>

        <div
          role="region"
          aria-label={t("tableLabel")}
          tabIndex={0}
          className="overflow-x-auto rounded-panel border border-subtle"
        >
          <table className="w-full min-w-[760px] border-collapse text-[13px]">
            <caption className="sr-only">{t("tableCaption")}</caption>
            <thead>
              <tr>
                <th scope="col" className="w-[22%] bg-surface p-3.5 text-start font-body font-extrabold text-muted">
                  <span className="sr-only">{t("dimensionHeader")}</span>
                </th>
                {COLUMNS.map((col) => (
                  <th
                    key={col}
                    scope="col"
                    className="bg-surface p-3.5 text-start font-body font-extrabold text-ink-2"
                  >
                    {t(`columns.${col}`)}
                  </th>
                ))}
                <th
                  scope="col"
                  className="w-[24%] bg-violet-50 p-3.5 text-start font-body font-extrabold text-primary-dark"
                >
                  {t("columns.aivo")}
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row} className="border-t border-subtle">
                  <th scope="row" className="p-3 text-start font-body font-extrabold text-ink">
                    {t(`rows.${row}.label`)}
                  </th>
                  {COLUMNS.map((col) => (
                    <td key={col} className="p-3 align-top font-body text-muted">
                      {t(`rows.${row}.${col}`)}
                    </td>
                  ))}
                  <td className="border-s border-violet-100 bg-card-selected p-3 align-top font-body font-bold text-ink-2">
                    {t(`rows.${row}.aivo`)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-2.5 font-body text-xs font-semibold text-muted-faint">{t("footnote")}</p>
      </div>
    </section>
  );
}
