"use client";

/**
 * ScopeMismatchNotice — the UI for `perm.wrongScope`.
 *
 * This is the one state in the whole admin design that does not already exist
 * in @aivo/state-contract, and it exists because of how multi-campus
 * administrators actually work: they follow a link, a bookmark or a saved view
 * into a record that belongs to a campus other than the one currently in
 * scope. Every other permission state answers "you may not"; this one answers
 * "you may, from a different scope" — so the remedy is the point.
 *
 * Three rules it follows:
 *  · It only renders when the record's campus is inside the caller's own
 *    availableSchoolIds. If it is not, the record is notFound instead — we do
 *    not confirm the existence of records in schools the caller has no claim
 *    on.
 *  · The remedy is one click that switches scope AND preserves the rest of the
 *    query, so filters and pagination survive the correction.
 *  · It is a notice, not a redirect. Silently re-scoping the whole session
 *    because someone opened one link is how administrators end up acting on
 *    the wrong campus without noticing.
 *
 * Requires: `perm.wrongScope` added to packages/state-contract
 * (adminSpec("perm.wrongScope", "blocked", true, "polite")).
 */
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { School } from "lucide-react";
import { cn } from "@/lib/cn";

export function ScopeMismatchNotice({
  recordLabel,
  recordCampusId,
  recordCampusName,
  className,
}: {
  /** What the operator was trying to reach, in their words ("this class"). */
  recordLabel: string;
  recordCampusId: string;
  /** Resolved name. Never fall back to the id — see SchoolScopeBar. */
  recordCampusName: string;
  className?: string;
}) {
  const t = useTranslations("admin.permission");
  const pathname = usePathname();
  const params = useSearchParams();

  const href = (() => {
    const next = new URLSearchParams(params.toString());
    next.set("school", recordCampusId);
    return `${pathname}?${next.toString()}`;
  })();

  return (
    <div
      role="status"
      data-state-id="perm.wrongScope"
      className={cn(
        "flex flex-col gap-3 rounded-card border border-amber-200 bg-amber-50 px-4 py-3.5 sm:flex-row sm:items-center",
        className,
      )}
    >
      <School className="size-5 shrink-0 text-amber-700" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-extrabold text-amber-900">
          {t("wrongScopeTitle", { campus: recordCampusName })}
        </p>
        <p className="mt-0.5 text-[12.5px] text-amber-800">
          {t("wrongScopeBody", { record: recordLabel, campus: recordCampusName })}
        </p>
      </div>
      <a
        href={href}
        className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-pill border border-amber-300 bg-card px-4 text-[12.5px] font-extrabold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {t("wrongScopeAction", { campus: recordCampusName })}
      </a>
    </div>
  );
}
