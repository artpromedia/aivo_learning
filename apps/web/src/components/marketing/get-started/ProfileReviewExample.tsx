import * as React from "react";
import { getTranslations } from "next-intl/server";
import { SyntheticBadge } from "@/components/marketing/primitives/StatusChip";

/**
 * The review step's example: the three provenance labels (demonstrated /
 * reported by you / not yet assessed) on a synthetic first profile, badged
 * as such. Never collapsed into one undifferentiated list — the distinction
 * is what the step teaches. `rows` are the catalog's example details, in
 * label order.
 */
const PROVENANCE = [
  { key: "demonstrated", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  { key: "reported", cls: "border-violet-200 bg-violet-50 text-violet-800" },
  { key: "notAssessed", cls: "border-dashed border-slate-300 bg-slate-100 text-slate-600" },
] as const;

export async function ProfileReviewExample({ rows }: { rows: readonly string[] }) {
  const t = await getTranslations("marketing.gtm.getStarted.example");
  return (
    <div className="relative mt-3 rounded-input border border-subtle bg-surface px-4 py-3" data-testid="get-started-profile-example">
      <SyntheticBadge />
      <p className="pe-28 font-body text-[11px] font-extrabold uppercase tracking-[0.08em] text-muted">{t("title")}</p>
      <ul className="mt-2.5 flex flex-col gap-2">
        {PROVENANCE.map((p, i) => (
          <li key={p.key} className="flex flex-wrap items-center gap-2 font-body text-[13.5px] leading-snug text-ink-2">
            <span
              data-provenance={p.key}
              className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-pill border px-[11px] py-1 text-[10.5px] font-extrabold ${p.cls}`}
            >
              {t(p.key)}
            </span>
            <span>{rows[i]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
