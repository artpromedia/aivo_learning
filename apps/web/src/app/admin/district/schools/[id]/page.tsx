"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import { readReturnParam } from "@aivo/admin-contracts";
import { CUSTOMER_RETURN_PREFIXES } from "@/lib/admin-dashboard/navigation";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const fmt = (n: number) => n.toLocaleString();
const roleLabel = (r: string) =>
  r.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** District → school detail. Real GET /api/district/schools/:id (tenant-scoped). */
export default function DistrictSchoolDetailPage() {
  const params = useParams<{ id: string }>();
  const id = (params?.id as string) ?? "";
  const searchParams = useSearchParams();
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const returnHref = readReturnParam(searchParams, CUSTOMER_RETURN_PREFIXES);
  const res = useResult(() => api.getDistrictSchool(id), [id]);

  const back = (
    <div className="mb-4 flex flex-wrap items-center gap-4">
      <Link
        href="/admin/district/schools"
        className="inline-flex items-center gap-1.5 text-[13px] font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <ArrowLeft className="size-4" aria-hidden /> {tc("actions.back")}
      </Link>
      {returnHref ? (
        <Link href={returnHref} className="text-[13px] font-bold text-primary hover:underline">
          {tc("actions.backToDashboard")}
        </Link>
      ) : null}
    </div>
  );

  if (res.status === "loading") return <div>{back}<Loading label={tc("states.loading")} /></div>;
  if (res.status === "error")
    return (
      <div>
        {back}
        <ErrorState
          onRetry={res.reload}
          retryLabel={tc("actions.tryAgain")}
          helpLabel={tc("actions.getHelp")}
        />
      </div>
    );
  const d = res.data;
  if (!d) return <div>{back}<EmptyState title={t("schoolNotFound")} /></div>;

  const location = [d.school.address, d.school.city, d.school.state, d.school.zip].filter(Boolean).join(", ");

  return (
    <div>
      {back}
      <h1 className="font-heading text-[28px] font-bold text-ink">{d.school.name}</h1>
      <div className="mb-5 text-sm text-muted-faint">{location || "—"}</div>

      {/* info + stats */}
      <div className="mb-5 grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: tcol("learners"), value: fmt(d.learnerCount) },
          { label: t("staffCol"), value: fmt(d.staff.length) },
          { label: t("classes"), value: fmt(d.classrooms.length) },
          { label: tcol("status"), value: d.school.status ?? "—" },
        ].map((s) => (
          <div key={s.label} className="rounded-[16px] border border-default bg-card p-[18px]">
            <div className="text-xs font-extrabold text-muted">{s.label}</div>
            <div className="mt-1 font-heading text-[22px] font-bold text-ink">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="mb-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("principal")} value={d.school.principalName} sub={d.school.principalEmail} />
          <Field label={t("capacity")} value={d.school.enrollmentCapacity != null ? fmt(d.school.enrollmentCapacity) : "—"} />
        </div>
      </div>

      {/* learners */}
      <Section title={t("learnersTitle")} empty={d.learners.length === 0} emptyBody={t("learnersSub")}>
        <Row head cols={[t("name"), t("grade")]} />
        {d.learners.map((l) => (
          <div key={l.id} className="grid grid-cols-[2fr_1fr] items-center gap-2.5 border-b border-subtle py-2.5 last:border-0">
            <div>
              <div className="text-[13px] font-extrabold text-ink">{l.name}</div>
              {l.functioningLevel && <div className="text-[11px] text-muted-faint">{l.functioningLevel}</div>}
            </div>
            <span className="text-[13px] text-muted-strong">{l.gradeLevel ?? "—"}</span>
          </div>
        ))}
      </Section>

      {/* staff */}
      <Section title={t("staffTitle")} empty={d.staff.length === 0} emptyBody={t("staffSub")}>
        <Row head cols={[t("name"), t("email"), tcol("role")]} grid="grid-cols-[1.4fr_1.6fr_1fr]" />
        {d.staff.map((u) => (
          <div key={u.id} className="grid grid-cols-[1.4fr_1.6fr_1fr] items-center gap-2.5 border-b border-subtle py-2.5 last:border-0">
            <span className="truncate text-[13px] font-extrabold text-ink">{u.name}</span>
            <span className="truncate text-[13px] text-muted-strong">{u.email}</span>
            <span className="text-[12.5px] font-bold text-muted-strong">{roleLabel(u.role)}</span>
          </div>
        ))}
      </Section>

      {/* classes */}
      <Section title={t("classes")} empty={d.classrooms.length === 0}>
        <Row head cols={[tcol("classCol"), t("grade"), t("subject")]} grid="grid-cols-[2fr_0.8fr_1fr]" />
        {d.classrooms.map((c) => (
          <div key={c.id} className="grid grid-cols-[2fr_0.8fr_1fr] items-center gap-2.5 border-b border-subtle py-2.5 last:border-0">
            <span className="text-[13px] font-extrabold text-ink">{c.name}</span>
            <span className="text-[13px] text-muted-strong">{c.gradeLevel ?? "—"}</span>
            <span className="text-[13px] text-muted-strong">{c.subject ?? "—"}</span>
          </div>
        ))}
      </Section>
    </div>
  );
}

function Field({ label, value, sub }: { label: string; value: string | null; sub?: string | null }) {
  return (
    <div>
      <div className="text-xs font-extrabold text-muted">{label}</div>
      <div className="text-[14px] font-bold text-ink">{value || "—"}</div>
      {sub && <div className="text-[12px] text-muted-faint">{sub}</div>}
    </div>
  );
}

function Section({
  title,
  empty,
  emptyBody,
  children,
}: {
  title: string;
  empty: boolean;
  emptyBody?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-3 font-heading text-base font-bold text-ink">{title}</div>
      {empty ? <EmptyState title={title} body={emptyBody} /> : children}
    </div>
  );
}

function Row({ head, cols, grid = "grid-cols-[2fr_1fr]" }: { head?: boolean; cols: string[]; grid?: string }) {
  if (!head) return null;
  return (
    <div className={`grid ${grid} gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint`}>
      {cols.map((c) => (
        <span key={c}>{c}</span>
      ))}
    </div>
  );
}
