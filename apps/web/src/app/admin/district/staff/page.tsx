"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Pager } from "@/components/admin/DistrictPager";

// The staff-role universe the backend filters on (user_role enum values).
const ROLE_OPTIONS = ["TEACHER", "THERAPIST", "CAREGIVER", "DISTRICT_ADMIN"] as const;
const roleLabel = (r: string) =>
  r.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** District staff — real, paginated, tenant-scoped GET /api/district/staff. */
export default function DistrictStaffPage() {
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const [input, setInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [role, setRole] = React.useState("");
  const [page, setPage] = React.useState(1);
  React.useEffect(() => {
    const id = setTimeout(() => {
      setSearch(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [input]);
  const res = useResult(
    () => api.listDistrictStaff({ page, search: search || undefined, role: role || undefined }),
    [page, search, role],
  );
  const data = res.status === "success" ? res.data : undefined;

  return (
    <div>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("staffTitle")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("staffSub")}</p>

      <div className="mb-4 flex flex-wrap gap-2.5">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("search")}
          aria-label={t("search")}
          className="w-full max-w-sm rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
        <select
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
          aria-label={tcol("role")}
          className="rounded-[11px] border border-default bg-card px-3 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <option value="">{t("allRoles")}</option>
          {ROLE_OPTIONS.map((r) => (
            <option key={r} value={r}>
              {roleLabel(r)}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState
            onRetry={res.reload}
            retryLabel={tc("actions.tryAgain")}
            onGetHelp={() => undefined}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {res.status === "success" && data && (
          data.items.length === 0 ? (
            <EmptyState title={t("staffTitle")} body={t("staffSub")} />
          ) : (
            <>
              <div className="grid grid-cols-[1.6fr_1.6fr_1fr_1.2fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{t("name")}</span>
                <span>{t("email")}</span>
                <span>{tcol("role")}</span>
                <span>{t("schoolCol")}</span>
              </div>
              {data.items.map((u) => (
                <Link
                  key={u.id}
                  href={`/admin/district/staff/${u.id}`}
                  className="grid grid-cols-[1.6fr_1.6fr_1fr_1.2fr] items-center gap-2.5 rounded-lg border-b border-subtle py-3 transition-colors last:border-0 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="truncate text-[13.5px] font-extrabold text-ink">{u.name}</span>
                  <span className="truncate text-[13px] text-muted-strong">{u.email}</span>
                  <span className="text-[12.5px] font-bold text-muted-strong">{roleLabel(u.role)}</span>
                  <span className="truncate text-[13px] text-muted-strong">
                    {u.schoolAssignments.length > 0
                      ? u.schoolAssignments.map((a) => a.schoolName).join(", ")
                      : "—"}
                  </span>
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
