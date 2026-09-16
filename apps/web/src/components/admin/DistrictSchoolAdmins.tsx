"use client";

import * as React from "react";
import { UserCog, AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import type {
  SchoolAssignmentRow,
  DistrictStaffRow,
  DistrictSchoolRow,
} from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";
import { SearchPicker } from "@/components/admin/SearchPicker";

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
  const errorText = useErrorText();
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
        toast(errorText(r.error, t("schoolAdminsRevokeFailed")), { tone: "error" });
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
            <label className="block text-[13px] font-bold text-ink">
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
