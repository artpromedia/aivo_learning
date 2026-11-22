"use client";

/**
 * The family's own persisted requests for a learner (B06
 * `GET /learners/:id/family-requests`). Only server rows render; an empty
 * list says so, and a failed read offers a retry — never a placeholder row.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { listFamilyRequests, isCanonicalNotEnabled, type FamilyRequestWire } from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { isPermissionDenied, fmtDateTime, newestFirst } from "@/components/family-iep/decide/shared";
import { familyRequestPlainStatus } from "@/components/family-iep/home/familyHomeState";

export function FamilyRequestList({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.engage.track");
  const result = useResult(() => listFamilyRequests(learnerId), [learnerId], {
    identity: learnerId,
  });

  if (result.status === "loading") {
    return (
      <p role="status" className="text-xs font-semibold text-muted">
        {t("listLoading")}
      </p>
    );
  }
  if (result.status === "error") {
    // Not-enabled and no-decision-right are rendered by the surrounding page.
    if (isCanonicalNotEnabled(result.error) || isPermissionDenied(result.error)) return null;
    return (
      <div role="alert" className="flex flex-wrap items-center gap-2 text-xs font-bold text-error">
        {t("listFailed")}
        <button type="button" onClick={result.reload} className="min-h-[44px] rounded-sm border border-default bg-card px-3 text-ink">
          {t("retry")}
        </button>
      </div>
    );
  }
  const rows: FamilyRequestWire[] = newestFirst(result.data?.requests ?? [], (r) => r.createdAt);
  return (
    <section aria-labelledby="family-request-list" className="rounded-card border border-default bg-card p-4">
      <h2 id="family-request-list" className="text-sm font-extrabold text-ink">
        {t("listTitle")}
      </h2>
      {rows.length === 0 ? (
        <p className="mt-1 text-xs font-semibold text-ink-2">{t("listEmpty")}</p>
      ) : (
        <ul className="mt-2 divide-y divide-subtle">
          {rows.map((r) => {
            const awaiting = r.state === "submitted" || r.state === "acknowledged" || r.state === "in_review";
            return (
              <li key={r.id} className="py-2">
                <Link
                  href={`/family/${learnerId}/requests/${encodeURIComponent(r.id)}`}
                  className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 text-sm font-bold text-ink hover:underline"
                  data-family-request={r.id}
                >
                  <span>
                    {r.reference} · {t(`topic_${r.topic}`)}
                  </span>
                  <span className="text-xs font-semibold text-ink-2">
                    {t(`state_${r.state}`)}
                    {awaiting ? ` (${familyRequestPlainStatus(r.state)})` : ""} ·{" "}
                    {fmtDateTime(r.createdAt) ?? r.createdAt}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
