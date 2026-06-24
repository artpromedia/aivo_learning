"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const fmt = (n: number) => n.toLocaleString();

/** District schools — real, tenant-scoped GET /api/district/schools (identity-svc). */
export default function DistrictSchoolsPage() {
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const [input, setInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  React.useEffect(() => {
    const id = setTimeout(() => setSearch(input.trim()), 300);
    return () => clearTimeout(id);
  }, [input]);
  const schools = useResult(() => api.listDistrictSchools(search || undefined), [search]);
  const rows = schools.status === "success" ? schools.data ?? [] : [];

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("schoolsTitle")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("schoolsSub")}</p>

      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={t("search")}
        aria-label={t("search")}
        className="mb-4 w-full max-w-sm rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {schools.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {schools.status === "error" && (
          <ErrorState
            onRetry={schools.reload}
            retryLabel={tc("actions.tryAgain")}
            onGetHelp={() => undefined}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {schools.status === "success" &&
          (rows.length === 0 ? (
            <EmptyState title={t("schoolsTitle")} body={t("schoolsSub")} />
          ) : (
            <>
              <div className="grid grid-cols-[2fr_1fr_1fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{tcol("school")}</span>
                <span>{tcol("learners")}</span>
                <span>{t("staffCol")}</span>
              </div>
              {rows.map((s) => (
                <Link
                  key={s.id}
                  href={`/admin/district/schools/${s.id}`}
                  className="grid grid-cols-[2fr_1fr_1fr] items-center gap-2.5 rounded-lg border-b border-subtle py-3 transition-colors last:border-0 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div>
                    <div className="text-[13.5px] font-extrabold text-ink">{s.name}</div>
                    <div className="text-[11px] text-muted-faint">
                      {[s.city, s.state].filter(Boolean).join(", ") || "—"}
                    </div>
                  </div>
                  <span className="text-[13px] font-bold text-ink">{fmt(s.learnerCount)}</span>
                  <span className="text-[13px] font-bold text-ink">{fmt(s.staffCount)}</span>
                </Link>
              ))}
            </>
          ))}
      </div>
    </div>
  );
}
