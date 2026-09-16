"use client";

import * as React from "react";
import { Mail, AlertTriangle, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import type {
  DistrictInvitationRow,
  InvitationStatus,
} from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";
import { cn } from "@/lib/cn";

/**
 * Unified district invitation console (DoD §16). Aggregates every pending /
 * accepted / revoked / expired invite across all recipient types (district
 * admin, school admin, staff, parent) from the real, tenant-scoped
 * `GET /api/district/invitations`. Row actions (resend, revoke) hit the real
 * mutation endpoints, which rotate the token, re-email through the
 * role-appropriate template, and audit-log the action. No mock data.
 */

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
  // Reuse the already-localized generic "parent" label (no new cognate key).
  PARENT: "parent",
  GUARDIAN: "parent",
};

export function DistrictInvitations() {
  const t = useTranslations("admin.district.pages");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const tcol = useTranslations("admin.cols");
  const { toast } = useToast();

  const [status, setStatus] = React.useState<InvitationStatus | "all">("all");
  const [input, setInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  React.useEffect(() => {
    const id = setTimeout(() => setSearch(input.trim()), 300);
    return () => clearTimeout(id);
  }, [input]);

  const res = useResult(
    () =>
      api.listDistrictInvitations({
        status: status === "all" ? undefined : status,
        search: search || undefined,
      }),
    [status, search],
  );
  const data = res.status === "success" ? res.data : undefined;
  const rows = data?.invitations ?? [];
  const counts = data?.counts ?? { pending: 0, accepted: 0, revoked: 0, expired: 0, total: 0 };

  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [revoking, setRevoking] = React.useState<DistrictInvitationRow | null>(null);
  const [revokeBusy, setRevokeBusy] = React.useState(false);

  const roleLabel = (role: string) => {
    const key = ROLE_LABEL_KEY[(role || "").toUpperCase()];
    return key ? t(key) : role;
  };

  const onResend = async (row: DistrictInvitationRow) => {
    if (busyId) return;
    setBusyId(row.id);
    try {
      const r = await api.resendDistrictInvitation(row.id);
      if (r.status === "success" && r.data?.success) {
        toast(r.data.emailed ? t("invResendOk") : t("invResendNoEmail"), {
          tone: r.data.emailed ? "success" : "error",
        });
        res.reload();
      } else {
        toast(r.status === "error" ? (errorText(r.error, t("invActionFailed"))) : t("invActionFailed"), {
          tone: "error",
        });
      }
    } catch {
      toast(t("invActionFailed"), { tone: "error" });
    } finally {
      setBusyId(null);
    }
  };

  const onRevoke = async () => {
    if (!revoking || revokeBusy) return;
    setRevokeBusy(true);
    try {
      const r = await api.revokeDistrictInvitation(revoking.id);
      if (r.status === "success" && r.data?.success) {
        toast(t("invRevokeOk"), { tone: "success" });
        setRevoking(null);
        res.reload();
      } else {
        toast(r.status === "error" ? (errorText(r.error, t("invActionFailed"))) : t("invActionFailed"), {
          tone: "error",
        });
      }
    } catch {
      toast(t("invActionFailed"), { tone: "error" });
    } finally {
      setRevokeBusy(false);
    }
  };

  const cards: Array<{ key: InvitationStatus | "all"; label: string; value: number }> = [
    { key: "all", label: t("invFilterAll"), value: counts.total },
    { key: "pending", label: t("invStatusPending"), value: counts.pending },
    { key: "accepted", label: t("invStatusAccepted"), value: counts.accepted },
    { key: "expired", label: t("invStatusExpired"), value: counts.expired },
    { key: "revoked", label: t("invStatusRevoked"), value: counts.revoked },
  ];

  return (
    <div>
      <div className="mb-5">
        <h1 className="flex items-center gap-3 font-heading text-[28px] font-bold text-ink">
          <Mail className="size-7 text-primary" aria-hidden />
          {t("invTitle")}
        </h1>
        <p className="max-w-3xl text-sm text-muted-faint">{t("invSub")}</p>
      </div>

      {/* Summary cards double as the status filter (DoD §26 click-through). */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setStatus(c.key)}
            aria-pressed={status === c.key}
            className={cn(
              "rounded-[14px] border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              status === c.key ? "border-primary bg-surface" : "border-subtle bg-card hover:bg-surface",
            )}
          >
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{c.label}</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-ink">{c.value.toLocaleString()}</div>
          </button>
        ))}
      </div>

      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={t("invSearch")}
        aria-label={t("invSearch")}
        className="mb-4 w-full max-w-sm rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {res.status === "success" &&
          (rows.length === 0 ? (
            <EmptyState title={t("invEmptyTitle")} body={t("invEmptyBody")} />
          ) : (
            <div className="overflow-x-auto">
              <div className="grid min-w-[820px] grid-cols-[2fr_1.1fr_1.3fr_1.2fr_1fr_0.9fr_auto] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{t("invColRecipient")}</span>
                <span>{tcol("role")}</span>
                <span>{t("invColSchool")}</span>
                <span>{t("invColInvitedBy")}</span>
                <span>{t("invColSent")}</span>
                <span>{tcol("status")}</span>
                <span aria-hidden="true"> </span>
              </div>
              {rows.map((row) => (
                <div
                  key={row.id}
                  className="grid min-w-[820px] grid-cols-[2fr_1.1fr_1.3fr_1.2fr_1fr_0.9fr_auto] items-center gap-2.5 border-b border-subtle py-3 last:border-0"
                >
                  <span className="truncate">
                    <span className="block truncate text-[13.5px] font-extrabold text-ink">{row.name}</span>
                    <span className="block truncate text-[12px] text-muted-faint">{row.email}</span>
                  </span>
                  <span className="truncate text-[12.5px] font-bold text-muted-strong">{roleLabel(row.role)}</span>
                  <span className="truncate text-[12.5px] text-muted-strong">{row.schoolName ?? "—"}</span>
                  <span className="truncate text-[12.5px] text-muted-faint">{row.invitedByName ?? "—"}</span>
                  <span className="tabular-nums text-[12.5px] text-muted-faint">{formatShortDate(row.createdAt)}</span>
                  <span>
                    <span className={cn("inline-block rounded-full px-2 py-0.5 text-[11px] font-bold", STATUS_TONE[row.status])}>
                      {t(`invStatus${cap(row.status)}`)}
                    </span>
                  </span>
                  <span className="flex justify-end gap-1.5">
                    {row.status === "pending" || row.status === "expired" ? (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busyId === row.id}
                          onClick={() => onResend(row)}
                        >
                          <RefreshCw className="mr-1 size-3.5" aria-hidden />
                          {busyId === row.id ? t("invResending") : t("invResend")}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setRevoking(row)}>
                          {t("invRevoke")}
                        </Button>
                      </>
                    ) : (
                      // Accepted / revoked invites have no further action — the
                      // column is intentionally empty rather than a dead button.
                      <span aria-hidden="true"> </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          ))}
      </div>

      <Modal open={revoking !== null} onClose={() => setRevoking(null)} title={t("invRevokeTitle")}>
        <p className="text-sm text-muted-strong">
          {revoking ? t("invRevokeBody", { email: revoking.email }) : ""}
        </p>
        <div className="mt-4 flex items-start gap-2 rounded-[11px] border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span>{revoking ? `${revoking.name} · ${roleLabel(revoking.role)}` : ""}</span>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setRevoking(null)}>
            {tc("actions.cancel")}
          </Button>
          <Button type="button" variant="dark" size="sm" disabled={revokeBusy} onClick={onRevoke}>
            {revokeBusy ? t("invRevoking") : t("invRevoke")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
