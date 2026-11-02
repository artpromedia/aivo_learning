"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import type {
  SchoolAssignmentRow,
  DistrictStaffRow,
  DistrictSchoolRow,
} from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AdminConfirmDialog } from "@/components/admin/ui/AdminConfirmDialog";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";
import { SearchPicker } from "@/components/admin/SearchPicker";
import { gridStateFrom } from "@/lib/admin-dashboard/grid-state";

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
  const locale = useLocale();
  const errorText = useErrorText();
  const tcommon = useTranslations("common");
  const { toast } = useToast();

  const [schoolFilter, setSchoolFilter] = React.useState("");
  const res = useResult(
    () => api.listSchoolAssignments(schoolFilter ? { schoolId: schoolFilter } : {}),
    [schoolFilter],
  );
  const state = gridStateFrom(res, (rows) => ({ rows }));

  // Build the school-filter options from the current result set so we
  // don't render dropdown values that came from somewhere else (no
  // hardcoded school list).
  const schoolOptions = React.useMemo(() => {
    const seen = new Map<string, string>();
    const assignments: SchoolAssignmentRow[] =
      res.status === "success" && res.data ? res.data : [];
    for (const a of assignments) {
      if (!seen.has(a.schoolId)) seen.set(a.schoolId, a.schoolName);
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [res.status, res.data]);

  const columns: AdminGridColumn<SchoolAssignmentRow>[] = [
    {
      key: "user",
      label: t("schoolAdminsCol"),
      cell: (assignment) => (
        <span className="flex flex-col">
          <span className="font-semibold text-ink">{assignment.userName ?? assignment.userId}</span>
          <span className="text-xs text-muted">{assignment.userEmail ?? assignment.userId}</span>
        </span>
      ),
      cardRole: "title",
    },
    { key: "school", label: t("schoolAdminsColSchool"), cell: (assignment) => assignment.schoolName },
    {
      key: "role",
      label: t("schoolAdminsColRole"),
      cell: (assignment) => assignment.role === "SPED_LEAD"
        ? t("schoolAdminsRoleSped")
        : t("schoolAdminsRolePrincipal"),
      cardRole: "badge",
    },
    {
      key: "assignedAt",
      label: t("schoolAdminsColAssigned"),
      cell: (assignment) => formatShortDate(assignment.assignedAt, locale, t("notRecorded")),
    },
  ];

  const [addOpen, setAddOpen] = React.useState(false);
  const [userPick, setUserPick] = React.useState<DistrictStaffRow | null>(null);
  const [schoolPick, setSchoolPick] = React.useState<DistrictSchoolRow | null>(null);
  const [role, setRole] = React.useState<AssignableRole>("SCHOOL_ADMIN");
  const [adding, setAdding] = React.useState(false);

  // Search fetchers wrap the existing district BFF endpoints. They're
  // memoised so the SearchPicker's effect dependency stays stable
  // across re-renders — otherwise it'd re-trigger debounce on every
  // keystroke (loop).
  const userSearch = React.useCallback(
    async (q: string): Promise<import("@/lib/contracts/types").Result<DistrictStaffRow[]>> => {
      const r = await api.listDistrictStaff({ page: 1, pageSize: 10, search: q });
      if (r.status === "success") {
        return { status: "success", data: r.data?.items ?? [] };
      }
      // Forward error envelope; only the generic param differs (Paged →
      // bare array), the error shape is identical.
      return { status: "error", error: r.error };
    },
    [],
  );
  const schoolSearch = React.useCallback(
    (q: string) => api.listDistrictSchools(q),
    [],
  );

  const submitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adding || !userPick || !schoolPick) return;
    setAdding(true);
    try {
      const r = await api.createSchoolAssignment({
        userId: userPick.id,
        schoolId: schoolPick.id,
        role,
      });
      if (r.status === "success") {
        toast(t("schoolAdminsAdded"), { tone: "success" });
        setUserPick(null);
        setSchoolPick(null);
        setAddOpen(false);
        res.reload();
      } else {
        // Show the server's error message verbatim — when step-up is
        // the blocker the user needs the exact reason to act on it.
        toast(errorText(r.error, t("schoolAdminsAddFailed")), { tone: "error" });
      }
    } catch {
      // Transport/network failure — the request never resolved to a Result.
      // Surface it so the admin can retry instead of the form going quiet.
      toast(t("schoolAdminsAddFailed"), { tone: "error" });
    } finally {
      setAdding(false);
    }
  };

  const [revoking, setRevoking] = React.useState<SchoolAssignmentRow | null>(null);
  const [revokeBusy, setRevokeBusy] = React.useState(false);
  const submitRevoke = async (): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (!revoking || revokeBusy) return { ok: false, error: t("schoolAdminsRevokeFailed") };
    setRevokeBusy(true);
    try {
      const r = await api.revokeSchoolAssignment(revoking.id);
      if (r.status === "success") {
        toast(t("schoolAdminsRevoked"), { tone: "success" });
        res.reload();
        return { ok: true };
      } else {
        return { ok: false, error: errorText(r.error, t("schoolAdminsRevokeFailed")) };
      }
    } catch {
      return { ok: false, error: t("schoolAdminsRevokeFailed") };
    } finally {
      setRevokeBusy(false);
    }
  };

  return (
    <div>
      <AdminPageHeader
        title={t("schoolAdminsTitle")}
        description={t("schoolAdminsSub")}
        actions={<Button onClick={() => setAddOpen(true)} variant="dark" size="sm">{t("schoolAdminsAdd")}</Button>}
      />
      <AdminDataGrid
        heading={t("schoolAdminsTitle")}
        columns={columns}
        state={state}
        rowName={(assignment) => assignment.userName ?? assignment.userId}
        sourceId="district-school-admins"
        onRetry={res.reload}
        emptyTitle={t("schoolAdminsEmpty")}
        toolbar={schoolOptions.length > 0 ? (
          <select
            value={schoolFilter}
            onChange={(event) => setSchoolFilter(event.target.value)}
            aria-label={t("schoolAdminsColSchool")}
            className="rounded-sm border border-default bg-card px-3 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <option value="">{t("schoolAdminsFilterAll")}</option>
            {schoolOptions.map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}
          </select>
        ) : undefined}
        rowActions={(assignment) => (
          <Button variant="ghost" size="sm" onClick={() => setRevoking(assignment)}>
            {t("schoolAdminsRevoke")}
          </Button>
        )}
      />

      {/* Add-assignment modal — power-user shape (typed ids). A search
          picker is tracked as Inc 29+. */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={t("schoolAdminsAdd")}
      >
        <form onSubmit={submitAdd} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-ink">
              {t("schoolAdminsFieldUser")}
            </label>
            <div className="mt-1">
              <SearchPicker<DistrictStaffRow>
                value={userPick}
                onChange={setUserPick}
                fetcher={userSearch}
                rowKey={(u) => u.id}
                renderRow={(u) => (
                  <div className="flex flex-col">
                    <span className="truncate font-bold text-ink">{u.name}</span>
                    <span className="truncate text-xs text-muted-faint">
                      {u.email} · {u.role.toLowerCase().replace(/_/g, " ")}
                    </span>
                  </div>
                )}
                renderSelected={(u) => (
                  <span className="truncate">
                    <span className="font-bold">{u.name}</span>
                    <span className="ml-2 text-xs text-muted-faint">{u.email}</span>
                  </span>
                )}
                placeholder={t("schoolAdminsFieldUserSearch")}
                noResultsLabel={t("schoolAdminsPickerNoResults")}
                searchingLabel={t("schoolAdminsPickerSearching")}
                clearLabel={t("schoolAdminsPickerClear")}
                required
              />
            </div>
            <p className="mt-1 text-xs text-muted-faint">
              {t("schoolAdminsFieldUserHelp")}
            </p>
          </div>
          <div>
            <label className="block text-sm font-bold text-ink">
              {t("schoolAdminsFieldSchool")}
            </label>
            <div className="mt-1">
              <SearchPicker<DistrictSchoolRow>
                value={schoolPick}
                onChange={setSchoolPick}
                fetcher={schoolSearch}
                rowKey={(s) => s.id}
                renderRow={(s) => (
                  <div className="flex flex-col">
                    <span className="truncate font-bold text-ink">{s.name}</span>
                    <span className="truncate text-xs text-muted-faint">
                      {[s.city, s.state].filter(Boolean).join(", ") || "—"}
                    </span>
                  </div>
                )}
                renderSelected={(s) => (
                  <span className="truncate">
                    <span className="font-bold">{s.name}</span>
                    {(s.city || s.state) && (
                      <span className="ml-2 text-xs text-muted-faint">
                        {[s.city, s.state].filter(Boolean).join(", ")}
                      </span>
                    )}
                  </span>
                )}
                placeholder={t("schoolAdminsFieldSchoolSearch")}
                noResultsLabel={t("schoolAdminsPickerNoResults")}
                searchingLabel={t("schoolAdminsPickerSearching")}
                clearLabel={t("schoolAdminsPickerClear")}
                required
              />
            </div>
            <p className="mt-1 text-xs text-muted-faint">
              {t("schoolAdminsFieldSchoolHelp")}
            </p>
          </div>
          <div>
            <label className="block text-sm font-bold text-ink">
              {t("schoolAdminsFieldRole")}
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AssignableRole)}
              className="mt-1 w-full rounded-sm border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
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
            <Button
              type="submit"
              variant="dark"
              size="sm"
              disabled={adding || !userPick || !schoolPick}
            >
              {adding ? t("schoolAdminsAdding") : t("schoolAdminsAdd")}
            </Button>
          </div>
        </form>
      </Modal>

      {revoking ? (
        <AdminConfirmDialog
          title={t("schoolAdminsRevokeTitle")}
          body={t("schoolAdminsRevokeBody", { schoolName: revoking.schoolName })}
          details={[
            { label: t("schoolAdminsCol"), value: revoking.userName ?? revoking.userId },
            { label: t("schoolAdminsColSchool"), value: revoking.schoolName },
          ]}
          tone="danger"
          confirmLabel={revokeBusy ? t("schoolAdminsRevoking") : t("schoolAdminsRevoke")}
          onConfirm={submitRevoke}
          onClose={() => setRevoking(null)}
        />
      ) : null}
    </div>
  );
}

function formatShortDate(iso: string, locale: string, fallback: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric" }).format(date);
}
