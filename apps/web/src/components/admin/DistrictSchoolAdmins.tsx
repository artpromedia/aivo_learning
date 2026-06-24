"use client";

import * as React from "react";
import { UserCog, AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { SchoolAssignmentRow } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";

/**
 * District school-admin / SPED-lead assignment management page
 * (ADMIN-SCOPE-001 / Inc 28). UI surface over the Inc 27 endpoints:
 *   GET    /api/district/school-assignments
 *   POST   /api/district/school-assignments
 *   POST   /api/district/school-assignments/:id/revoke
 *
 * The page is intentionally a power-user surface: ids are typed by the
 * district admin (look up via the existing staff + schools pages). A
 * search picker is tracked as a follow-up so we don't ship a fake
 * search experience here.
 *
 * Mutations may require a step-up token at the identity-svc layer; the
 * BFF forwards whatever the browser has. If a request 4xx's the toast
 * surfaces the server's error message verbatim — when step-up is the
 * blocker the user knows to complete it before retrying.
 */

const ROLE_OPTIONS = ["SCHOOL_ADMIN", "SPED_LEAD"] as const;
type AssignableRole = (typeof ROLE_OPTIONS)[number];

export function DistrictSchoolAdmins() {
  const t = useTranslations("admin.district.pages");
  const tcommon = useTranslations("common");
  const { toast } = useToast();

  const [schoolFilter, setSchoolFilter] = React.useState("");
  const res = useResult(
    () => api.listSchoolAssignments(schoolFilter ? { schoolId: schoolFilter } : {}),
    [schoolFilter],
  );
  const assignments: SchoolAssignmentRow[] =
    res.status === "success" && res.data ? res.data : [];

  // Build the school-filter options from the current result set so we
  // don't render dropdown values that came from somewhere else (no
  // hardcoded school list).
  const schoolOptions = React.useMemo(() => {
    const seen = new Map<string, string>();
    for (const a of assignments) {
      if (!seen.has(a.schoolId)) seen.set(a.schoolId, a.schoolName);
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [assignments]);

  const [addOpen, setAddOpen] = React.useState(false);
  const [userId, setUserId] = React.useState("");
  const [schoolId, setSchoolId] = React.useState("");
  const [role, setRole] = React.useState<AssignableRole>("SCHOOL_ADMIN");
  const [adding, setAdding] = React.useState(false);

  const submitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adding || !userId.trim() || !schoolId.trim()) return;
    setAdding(true);
    try {
      const r = await api.createSchoolAssignment({
        userId: userId.trim(),
        schoolId: schoolId.trim(),
        role,
      });
      if (r.status === "success") {
        toast(t("schoolAdminsAdded"), { tone: "success" });
        setUserId("");
        setSchoolId("");
        setAddOpen(false);
        res.reload();
      } else {
        // Show the server's error message verbatim — when step-up is
        // the blocker the user needs the exact reason to act on it.
        toast(r.error?.message ?? t("schoolAdminsAddFailed"), { tone: "error" });
      }
    } finally {
      setAdding(false);
    }
  };

  const [revoking, setRevoking] = React.useState<SchoolAssignmentRow | null>(null);
  const [revokeBusy, setRevokeBusy] = React.useState(false);
  const submitRevoke = async () => {
    if (!revoking || revokeBusy) return;
    setRevokeBusy(true);
    try {
      const r = await api.revokeSchoolAssignment(revoking.id);
      if (r.status === "success") {
        toast(t("schoolAdminsRevoked"), { tone: "success" });
        setRevoking(null);
        res.reload();
      } else {
        toast(r.error?.message ?? t("schoolAdminsRevokeFailed"), { tone: "error" });
      }
    } finally {
      setRevokeBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 font-heading text-[28px] font-bold text-ink">
            <UserCog className="size-7 text-primary" aria-hidden />
            {t("schoolAdminsTitle")}
          </h1>
          <p className="max-w-3xl text-sm text-muted-faint">{t("schoolAdminsSub")}</p>
        </div>
        <Button onClick={() => setAddOpen(true)} variant="dark" size="sm">
          {t("schoolAdminsAdd")}
        </Button>
      </div>

      {schoolOptions.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2.5">
          <select
            value={schoolFilter}
            onChange={(e) => setSchoolFilter(e.target.value)}
            aria-label={t("schoolAdminsColSchool")}
            className="rounded-[11px] border border-default bg-card px-3 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <option value="">{t("schoolAdminsFilterAll")}</option>
            {schoolOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tcommon("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState
            onRetry={res.reload}
            retryLabel={tcommon("actions.tryAgain")}
          />
        )}
        {res.status === "success" && (
          assignments.length === 0 ? (
            <EmptyState title={t("schoolAdminsEmpty")} />
          ) : (
            <>
              <div className="grid grid-cols-[1.6fr_1.6fr_1fr_1fr_auto] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{t("schoolAdminsCol")}</span>
                <span>{t("schoolAdminsColSchool")}</span>
                <span>{t("schoolAdminsColRole")}</span>
                <span>{t("schoolAdminsColAssigned")}</span>
                <span aria-hidden="true">{" "}</span>
              </div>
              {assignments.map((a) => (
                <div
                  key={a.id}
                  className="grid grid-cols-[1.6fr_1.6fr_1fr_1fr_auto] items-center gap-2.5 border-b border-subtle py-3 last:border-0"
                >
                  <span className="truncate">
                    <span className="block truncate text-[13.5px] font-extrabold text-ink">
                      {a.userName ?? a.userId}
                    </span>
                    <span className="block truncate text-[12px] text-muted-faint">
                      {a.userEmail ?? a.userId}
                    </span>
                  </span>
                  <span className="truncate text-[13px] text-muted-strong">{a.schoolName}</span>
                  <span className="text-[12.5px] font-bold text-muted-strong">
                    {a.role === "SPED_LEAD"
                      ? t("schoolAdminsRoleSped")
                      : t("schoolAdminsRolePrincipal")}
                  </span>
                  <span className="tabular-nums text-[12.5px] text-muted-faint">
                    {formatShortDate(a.assignedAt)}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setRevoking(a)}
                  >
                    {t("schoolAdminsRevoke")}
                  </Button>
                </div>
              ))}
            </>
          )
        )}
      </div>

      {/* Add-assignment modal — power-user shape (typed ids). A search
          picker is tracked as Inc 29+. */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={t("schoolAdminsAdd")}
      >
        <form onSubmit={submitAdd} className="space-y-4">
          <div>
            <label className="block text-[13px] font-bold text-ink">
              {t("schoolAdminsFieldUser")}
            </label>
            <input
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              required
              className="mt-1 w-full rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            <p className="mt-1 text-xs text-muted-faint">
              {t("schoolAdminsFieldUserHelp")}
            </p>
          </div>
          <div>
            <label className="block text-[13px] font-bold text-ink">
              {t("schoolAdminsFieldSchool")}
            </label>
            <input
              value={schoolId}
              onChange={(e) => setSchoolId(e.target.value)}
              required
              className="mt-1 w-full rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            <p className="mt-1 text-xs text-muted-faint">
              {t("schoolAdminsFieldSchoolHelp")}
            </p>
          </div>
          <div>
            <label className="block text-[13px] font-bold text-ink">
              {t("schoolAdminsFieldRole")}
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AssignableRole)}
              className="mt-1 w-full rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="SCHOOL_ADMIN">{t("schoolAdminsRolePrincipal")}</option>
              <option value="SPED_LEAD">{t("schoolAdminsRoleSped")}</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setAddOpen(false)}
            >
              {tcommon("actions.cancel")}
            </Button>
            <Button type="submit" variant="dark" size="sm" disabled={adding}>
              {adding ? t("schoolAdminsAdding") : t("schoolAdminsAdd")}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Revoke confirmation. The body interpolates the school name so
          a misclick is obvious before the request goes out. */}
      <Modal
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        title={t("schoolAdminsRevokeTitle")}
      >
        <p className="text-sm text-muted-strong">
          {revoking
            ? t("schoolAdminsRevokeBody", { schoolName: revoking.schoolName })
            : ""}
        </p>
        <div className="mt-4 flex items-start gap-2 rounded-[11px] border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span>
            {revoking
              ? `${revoking.userName ?? revoking.userId} → ${revoking.schoolName}`
              : ""}
          </span>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setRevoking(null)}
          >
            {tcommon("actions.cancel")}
          </Button>
          <Button
            type="button"
            variant="dark"
            size="sm"
            disabled={revokeBusy}
            onClick={submitRevoke}
          >
            {revokeBusy ? t("schoolAdminsRevoking") : t("schoolAdminsRevoke")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

/** Short date formatter matching the rest of the district console. */
function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
