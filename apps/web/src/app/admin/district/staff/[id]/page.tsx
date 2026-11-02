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
import { AccessMutationDialog } from "@/components/admin/AccessMutationDialog";
import { MutationReceiptPanel } from "@/components/admin/MutationReceiptPanel";
import { Button } from "@/components/primitives/Button";
import type { MutationReceipt } from "@/lib/api/mutation-receipt";

const roleLabel = (r: string) =>
  r.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function fmtDate(s: string | null): string {
  if (!s) return "—";
  const d = new Date(s);
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

/** District → staff member detail. Real GET /api/district/staff/:id (tenant-scoped). */
export default function DistrictStaffDetailPage() {
  const params = useParams<{ id: string }>();
  const id = (params?.id as string) ?? "";
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const tm = useTranslations("accessMutations");
  const [deactivate, setDeactivate] = React.useState(false);
  const [receipt, setReceipt] = React.useState<{ value: MutationReceipt | null } | null>(null);
  const receiptPanel = receipt ? <MutationReceiptPanel receipt={receipt.value} /> : null;
  const res = useResult(() => api.getDistrictStaffMember(id), [id]);

  const back = (
    <Link
      href="/admin/district/staff"
      className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-bold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <ArrowLeft className="size-4" aria-hidden /> {tc("actions.back")}
    </Link>
  );

  if (res.status === "loading") return <div>{back}{receiptPanel}<Loading label={tc("states.loading")} /></div>;
  if (res.status === "error")
    return (
      <div>
        {back}{receiptPanel}
        <ErrorState
          onRetry={res.reload}
          retryLabel={tc("actions.tryAgain")}
          helpLabel={tc("actions.getHelp")}
        />
      </div>
    );
  const d = res.data;
  if (!d) return <div>{back}{receiptPanel}<EmptyState title={t("staffNotFound")} /></div>;

  const status = d.user.deactivatedAt ? t("deactivated") : t("active");

  return (
    <div>
      {back}
      <h1 className="font-heading text-[28px] font-bold text-ink">{d.user.name}</h1>
      <div className="mb-5 text-sm text-muted-faint">{roleLabel(d.user.role)}</div>
      <Button variant="danger" disabled={!!d.user.deactivatedAt} onClick={() => setDeactivate(true)}>{tm("deactivate")}</Button>
      {receiptPanel}
      {deactivate ? <AccessMutationDialog id={id} kind="district" onClose={() => setDeactivate(false)}
        onSuccess={(value) => { setReceipt({ value }); res.reload(); }} /> : null}

      <div className="mb-5 rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label={t("email")} value={d.user.email} />
          <Field label={tcol("role")} value={roleLabel(d.user.role)} />
          <Field label={t("lastLogin")} value={fmtDate(d.user.lastLoginAt)} />
          <Field label={tcol("status")} value={status} />
        </div>
      </div>

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-3 font-heading text-base font-bold text-ink">{t("schoolAssignments")}</div>
        {d.schoolAssignments.length === 0 ? (
          <EmptyState title={t("schoolAssignments")} body={t("noneRecorded")} />
        ) : (
          <>
            <div className="grid grid-cols-[2fr_1fr_1fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              <span>{t("schoolCol")}</span>
              <span>{t("roleAtSchool")}</span>
              <span>{t("assignedAt")}</span>
            </div>
            {d.schoolAssignments.map((a) => (
              <div
                key={a.schoolId}
                className="grid grid-cols-[2fr_1fr_1fr] items-center gap-2.5 border-b border-subtle py-2.5 last:border-0"
              >
                <Link
                  href={`/admin/district/schools/${a.schoolId}`}
                  className="truncate text-[13px] font-extrabold text-primary hover:underline"
                >
                  {a.schoolName}
                </Link>
                <span className="text-[13px] text-muted-strong">
                  {a.roleAtSchool ? roleLabel(a.roleAtSchool) : "—"}
                </span>
                <span className="text-[13px] text-muted-strong">{fmtDate(a.assignedAt)}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <div className="text-xs font-extrabold text-muted">{label}</div>
      <div className="text-[14px] font-bold text-ink">{value || "—"}</div>
    </div>
  );
}
