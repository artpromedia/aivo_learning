"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

/**
 * District families — Phase 2 of the admin-review plan (Inc 37).
 *
 * Real, tenant-scoped GET /api/district/families. Each row is a parent
 * with their roster of learners; the backend joins through
 * `learners.parentId` in the parent's tenant so a district admin in
 * tenant A can't see tenant B's parents. Search filters by parent
 * name/email; learners are joined server-side so we don't N+1 from
 * the client.
 */
export default function DistrictFamiliesPage() {
  const t = useTranslations("admin.district.pages");
  const tc = useTranslations("common");
  const [input, setInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  React.useEffect(() => {
    const id = setTimeout(() => setSearch(input.trim()), 300);
    return () => clearTimeout(id);
  }, [input]);

  const res = useResult(
    () => api.listDistrictFamilies(search || undefined),
    [search],
  );
  const families = res.status === "success" && res.data ? res.data : [];

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">
        {t("familiesTitle")}
      </h1>
      <p className="mb-5 text-sm text-muted-faint">{t("familiesSub")}</p>

      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={t("familiesSearch")}
        aria-label={t("familiesSearch")}
        className="mb-4 w-full max-w-sm rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState
            onRetry={res.reload}
            retryLabel={tc("actions.tryAgain")}
          />
        )}
        {res.status === "success"
          && (families.length === 0 ? (
            <EmptyState title={t("familiesEmpty")} />
          ) : (
            <>
              <div className="grid grid-cols-[1.8fr_2fr_1.2fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{t("familiesColParent")}</span>
                <span>{t("familiesColLearners")}</span>
                <span>{t("familiesColLastLogin")}</span>
              </div>
              {families.map((f) => (
                <div
                  key={f.id}
                  className="grid grid-cols-[1.8fr_2fr_1.2fr] items-start gap-2.5 border-b border-subtle py-3 last:border-0"
                >
                  <div>
                    <div className="truncate text-[13.5px] font-extrabold text-ink">
                      {f.name}
                    </div>
                    {f.email && (
                      <div className="truncate text-[12px] text-muted-faint">
                        {f.email}
                      </div>
                    )}
                  </div>
                  <div className="text-[13px] text-muted-strong">
                    {f.learners.length === 0
                      ? t("familiesNoLearners")
                      : f.learners.map((l) => l.name).join(", ")}
                  </div>
                  <div className="text-[12.5px] tabular-nums text-muted-faint">
                    {formatLogin(f.lastLoginAt)}
                  </div>
                </div>
              ))}
            </>
          ))}
      </div>
    </div>
  );
}

function formatLogin(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
