"use client";

import * as React from "react";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Pager } from "@/components/admin/DistrictPager";

/** District learners — real, paginated, tenant-scoped GET /api/district/learners. */
export default function DistrictLearnersPage() {
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const [input, setInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  React.useEffect(() => {
    const id = setTimeout(() => {
      setSearch(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [input]);
  const res = useResult(
    () => api.listDistrictLearners({ page, search: search || undefined }),
    [page, search],
  );
  const data = res.status === "success" ? res.data : undefined;

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-[28px] font-bold text-ink">{t("learnersTitle")}</h1>
          <p className="mb-5 text-sm text-muted-faint">{t("learnersSub")}</p>
        </div>
        <Link
          href="/admin/district/learners/provision"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-[11px] bg-gradient-primary px-4 py-2.5 font-heading text-[14px] font-semibold text-white shadow-purple"
        >
          <UserPlus className="size-4" aria-hidden /> Provision learner
        </Link>
      </div>

      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={t("search")}
        aria-label={t("search")}
        className="mb-4 w-full max-w-sm rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState
            onRetry={res.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {res.status === "success" && data && (
          data.items.length === 0 ? (
            <EmptyState title={t("learnersTitle")} body={t("learnersSub")} />
          ) : (
            <>
              <div className="grid grid-cols-[2fr_0.8fr_1.2fr_1.2fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{t("name")}</span>
                <span>{t("grade")}</span>
                <span>{tcol("school")}</span>
                <span>{t("parent")}</span>
              </div>
              {data.items.map((l) => (
                <Link
                  key={l.id}
                  href={`/admin/district/learners/${l.id}`}
                  className="grid grid-cols-[2fr_0.8fr_1.2fr_1.2fr] items-center gap-2.5 rounded-lg border-b border-subtle py-3 transition-colors last:border-0 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div>
                    <div className="text-[13.5px] font-extrabold text-ink">{l.name}</div>
                    {l.functioningLevel && (
                      <div className="text-[11px] text-muted-faint">{l.functioningLevel}</div>
                    )}
                  </div>
                  <span className="text-[13px] text-muted-strong">{l.gradeLevel ?? "—"}</span>
                  <span className="truncate text-[13px] text-muted-strong">{l.school?.name ?? "—"}</span>
                  <span className="truncate text-[13px] text-muted-strong">{l.parent?.name ?? "—"}</span>
                </Link>
              ))}
              <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
            </>
          )
        )}
      </div>
    </div>
  );
}
