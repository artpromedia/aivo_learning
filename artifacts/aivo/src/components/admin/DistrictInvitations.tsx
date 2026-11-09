"use client";

import * as React from "react";
import { AlertTriangle, RefreshCw, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import type { DistrictInvitationRow, InvitationStatus } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AdminConfirmDialog } from "@/components/admin/ui/AdminConfirmDialog";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { useToast } from "@/components/primitives/Toast";
import { gridStateFrom, statValue } from "@/lib/admin-dashboard/grid-state";
import { cn } from "@/lib/cn";

const STATUS_TONE: Record<InvitationStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  accepted: "bg-emerald-100 text-emerald-800",
  revoked: "bg-slate-200 text-slate-700",
  expired: "bg-red-100 text-red-800",
};

const ROLE_LABEL_KEY: Record<string, string> = {
  DISTRICT_ADMIN: "invRoleDistrictAdmin",
  SCHOOL_ADMIN: "invRoleSchoolAdmin",
  SPED_LEAD: "invRoleSpedLead",
  TEACHER: "invRoleTeacher",
  THERAPIST: "invRoleTherapist",
  CAREGIVER: "invRoleCaregiver",
  PARENT: "parent",
  GUARDIAN: "parent",
};

/** Unified district invitation console over the tenant-scoped invitation API. */
export function DistrictInvitations() {
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const locale = useLocale();
  const numberFormat = new Intl.NumberFormat(locale);
  const errorText = useErrorText();
  const { toast } = useToast();
  const [status, setStatus] = React.useState<InvitationStatus | "all">("all");
  const [input, setInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [revoking, setRevoking] = React.useState<DistrictInvitationRow | null>(null);
  const [revokeBusy, setRevokeBusy] = React.useState(false);

  React.useEffect(() => {
    const id = setTimeout(() => setSearch(input.trim()), 300);
    return () => clearTimeout(id);
  }, [input]);

  const res = useResult(
    () => api.listDistrictInvitations({
      status: status === "all" ? undefined : status,
      search: search || undefined,
    }),
    [status, search],
  );
  const data = res.status === "success" ? res.data : undefined;
  const state = gridStateFrom(res, (result) => ({ rows: result.invitations, total: result.total }));
  const countsUnknown = !data || (data.counts.total === 0 && data.total > 0);
  const count = (value: number) => countsUnknown ? null : statValue(value, numberFormat);
  const roleLabel = (role: string) => {
    const key = ROLE_LABEL_KEY[role.toUpperCase()];
    return key ? t(key) : t("invRoleOther");
  };

  const onResend = async (row: DistrictInvitationRow) => {
    if (busyId) return;
    setBusyId(row.id);
    try {
      const result = await api.resendDistrictInvitation(row.id);
      if (result.status === "success" && result.data?.success) {
        toast(result.data.emailed ? t("invResendOk") : t("invResendNoEmail"), {
          tone: result.data.emailed ? "success" : "default",
        });
        res.reload();
      } else {
        toast(result.status === "error" ? errorText(result.error, t("invActionFailed")) : t("invActionFailed"), {
          tone: "error",
        });
      }
    } catch {
      toast(t("invActionFailed"), { tone: "error" });
    } finally {
      setBusyId(null);
    }
  };

  const columns: AdminGridColumn<DistrictInvitationRow>[] = [
    {
      key: "recipient",
      label: t("invColRecipient"),
      cell: (row) => (
        <span className="flex flex-col">
          <span className="font-semibold text-ink">{row.name}</span>
          <span className="text-xs text-muted">{row.email}</span>
        </span>
      ),
      cardRole: "title",
    },
    { key: "role", label: tcol("role"), cell: (row) => roleLabel(row.role) },
    { key: "school", label: t("invColSchool"), cell: (row) => row.schoolName ?? t("notRecorded") },
    { key: "invitedBy", label: t("invColInvitedBy"), cell: (row) => row.invitedByName ?? t("notRecorded") },
    {
      key: "createdAt",
      label: t("invColSent"),
      cell: (row) => formatShortDate(row.createdAt, locale, t("notRecorded")),
    },
    {
      key: "status",
      label: tcol("status"),
      cell: (row) => (
        <span className={cn("inline-block rounded-chip px-2 py-0.5 text-xs font-bold", STATUS_TONE[row.status])}>
          {t(`invStatus${cap(row.status)}`)}
        </span>
      ),
      cardRole: "badge",
    },
  ];

  return (
    <div>
      <AdminPageHeader title={t("invTitle")} description={t("invSub")} />
      <AdminStatStrip
        sourceId="district-invitations"
        items={[
          { id: "pending", label: t("invStatusPending"), value: count(data?.counts.pending ?? Number.NaN) },
          { id: "accepted", label: t("invStatusAccepted"), value: count(data?.counts.accepted ?? Number.NaN) },
          { id: "revoked", label: t("invStatusRevoked"), value: count(data?.counts.revoked ?? Number.NaN) },
          { id: "expired", label: t("invStatusExpired"), value: count(data?.counts.expired ?? Number.NaN) },
        ]}
      />
      <AdminDataGrid
        heading={t("invTitle")}
        columns={columns}
        state={state}
        rowName={(row) => row.name}
        sourceId="district-invitations"
        onRetry={res.reload}
        emptyTitle={t("invEmptyTitle")}
        emptyBody={t("invEmptyBody")}
        toolbar={
          <>
            <div className="flex flex-wrap gap-1" role="group" aria-label={t("invFilterLabel")}>
              {(["all", "pending", "accepted", "revoked", "expired"] as const).map((value) => {
                const label = value === "all" ? t("invFilterAll") : t(`invStatus${cap(value)}`);
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={status === value}
                    onClick={() => setStatus(value)}
                    className={cn(
                      "rounded-sm px-2.5 py-1.5 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
                      status === value ? "bg-action text-action-fg" : "bg-ws-panel text-ink-2 hover:bg-surface",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t("invSearch")}
              aria-label={t("invSearch")}
              className="w-full max-w-sm rounded-sm border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            />
          </>
        }
        rowActions={(row) => row.status === "pending" || row.status === "expired" ? (
          <div className="flex justify-end gap-1">
            <button
              type="button"
              aria-label={`${t("invResend")} ${row.email}`}
              disabled={busyId === row.id}
              onClick={() => void onResend(row)}
              className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-default bg-card px-2 text-xs font-semibold text-ink hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:opacity-60"
            >
              <RefreshCw className="size-3.5 shrink-0" aria-hidden />
              <span className="sr-only min-[1024px]:not-sr-only">
                {busyId === row.id ? t("invResending") : t("invResend")}
              </span>
            </button>
            <button
              type="button"
              aria-label={`${t("invRevoke")} ${row.email}`}
              onClick={() => setRevoking(row)}
              className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-default bg-card px-2 text-xs font-semibold text-ink hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <X className="size-3.5 shrink-0" aria-hidden />
              <span className="sr-only min-[1024px]:not-sr-only">{t("invRevoke")}</span>
            </button>
          </div>
        ) : <span aria-hidden="true"> </span>}
      />

      {revoking ? (
        <AdminConfirmDialog
          title={t("invRevokeTitle")}
          body={t("invRevokeBody", { email: revoking.email })}
          details={[{ label: t("invColRecipient"), value: `${revoking.name} · ${roleLabel(revoking.role)}` }]}
          tone="danger"
          confirmLabel={revokeBusy ? t("invRevoking") : t("invRevoke")}
          onConfirm={async () => {
            if (revokeBusy) return { ok: false, error: t("invActionFailed") };
            setRevokeBusy(true);
            try {
              const result = await api.revokeDistrictInvitation(revoking.id);
              if (result.status === "success" && result.data?.success) {
                toast(t("invRevokeOk"), { tone: "success" });
                res.reload();
                return { ok: true };
              }
              return {
                ok: false,
                error: result.status === "error" ? errorText(result.error, t("invActionFailed")) : t("invActionFailed"),
              };
            } catch {
              return { ok: false, error: t("invActionFailed") };
            } finally {
              setRevokeBusy(false);
            }
          }}
          onClose={() => setRevoking(null)}
        />
      ) : null}
    </div>
  );
}

function cap(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatShortDate(iso: string, locale: string, fallback: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric" }).format(date);
}
