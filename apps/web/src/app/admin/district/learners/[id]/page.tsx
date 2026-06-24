"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const roleLabel = (r: string) =>
  r.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function fmtDate(s: string | null): string {
  if (!s) return "—";
  const d = new Date(s);
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

/** District → learner detail. Real GET /api/district/learners/:id (tenant-scoped). */
export default function DistrictLearnerDetailPage() {
  const params = useParams<{ id: string }>();
  const id = (params?.id as string) ?? "";
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const res = useResult(() => api.getDistrictLearner(id), [id]);

  const back = (
    <Link
      href="/admin/district/learners"
      className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <ArrowLeft className="size-4" aria-hidden /> {tc("actions.back")}
    </Link>
  );

  if (res.status === "loading") return <div>{back}<Loading label={tc("states.loading")} /></div>;
  if (res.status === "error")
    return (
      <div>
        {back}
        <ErrorState
          onRetry={res.reload}
          retryLabel={tc("actions.tryAgain")}
          onGetHelp={() => undefined}
          helpLabel={tc("actions.getHelp")}
        />
      </div>
    );
  const d = res.data;
  if (!d) return <div>{back}<EmptyState title={t("learnerNotFound")} /></div>;

  return (
    <div>
      {back}
      <h1 className="font-heading text-[28px] font-bold text-ink">{d.learner.name}</h1>
      <div className="mb-5 text-sm text-muted-faint">
        {[d.learner.gradeLevel, d.learner.functioningLevel].filter(Boolean).join(" · ") || "—"}
      </div>

      {/* profile */}
      <div className="mb-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label={tcol("school")} value={d.school?.name ?? null} href={d.school ? `/admin/district/schools/${d.school.id}` : undefined} />
          <Field label={t("parent")} value={d.parent?.name ?? null} sub={d.parent?.email} />
          <Field label={t("grade")} value={d.learner.gradeLevel} />
          <Field label={tcol("level")} value={d.learner.functioningLevel} />
        </div>
      </div>

      {/* IEP */}
      <Section title={t("iep")} empty={d.ieps.length === 0} emptyBody={t("noneRecorded")}>
        <TableHead cols={[tcol("status"), t("disability"), t("placement"), t("reviewDate")]} grid="grid-cols-[0.9fr_1.2fr_1fr_1fr]" />
        {d.ieps.map((r) => (
          <div key={r.id} className="grid grid-cols-[0.9fr_1.2fr_1fr_1fr] items-center gap-2.5 border-b border-subtle py-2.5 last:border-0">
            <span className="text-[12.5px] font-bold text-muted-strong">{r.status ? roleLabel(r.status) : "—"}</span>
            <span className="truncate text-[13px] text-ink">{r.disabilityCategory ?? "—"}</span>
            <span className="truncate text-[13px] text-muted-strong">{r.placement ?? "—"}</span>
            <span className="text-[13px] text-muted-strong">{fmtDate(r.reviewDate)}</span>
          </div>
        ))}
      </Section>

      {/* interventions */}
      <Section title={t("interventions")} empty={d.interventions.length === 0} emptyBody={t("noneRecorded")}>
        <TableHead cols={[t("type"), t("tier"), tcol("status"), t("start"), t("end")]} grid="grid-cols-[1.4fr_0.6fr_1fr_1fr_1fr]" />
        {d.interventions.map((i) => (
          <div key={i.id} className="grid grid-cols-[1.4fr_0.6fr_1fr_1fr_1fr] items-center gap-2.5 border-b border-subtle py-2.5 last:border-0">
            <span className="truncate text-[13px] font-extrabold text-ink">{i.type ?? "—"}</span>
            <span className="text-[13px] text-muted-strong">{i.tier ?? "—"}</span>
            <span className="text-[12.5px] font-bold text-muted-strong">{i.status ? roleLabel(i.status) : "—"}</span>
            <span className="text-[13px] text-muted-strong">{fmtDate(i.startDate)}</span>
            <span className="text-[13px] text-muted-strong">{fmtDate(i.endDate)}</span>
          </div>
        ))}
      </Section>

      {/* sensory */}
      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-2 font-heading text-base font-bold text-ink">{t("sensory")}</div>
        <p className="text-[13px] text-muted-strong">
          {d.sensoryProfile
            ? d.sensoryProfile.name || d.sensoryProfile.presetId || t("sensory")
            : t("noneRecorded")}
        </p>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  sub,
  href,
}: {
  label: string;
  value: string | null;
  sub?: string | null;
  href?: string;
}) {
  return (
    <div>
      <div className="text-xs font-extrabold text-muted">{label}</div>
      {href && value ? (
        <Link href={href} className="text-[14px] font-bold text-primary hover:underline">
          {value}
        </Link>
      ) : (
        <div className="text-[14px] font-bold text-ink">{value || "—"}</div>
      )}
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

function TableHead({ cols, grid }: { cols: string[]; grid: string }) {
  return (
    <div className={`grid ${grid} gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint`}>
      {cols.map((c) => (
        <span key={c}>{c}</span>
      ))}
    </div>
  );
}
