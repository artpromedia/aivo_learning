"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { NotificationMatrix, SchoolNotifications as SchoolNotificationsData } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { useAdminSectionSource } from "@/components/admin/ui/AdminSectionState";
import {
  AdminEmptyPanel,
  AdminNotConfiguredPanel,
  AdminUnavailablePanel,
} from "@/components/admin/ui/AdminStatePanels";
import { ADMIN_PANEL, ADMIN_PANEL_TITLE, ADMIN_PRIMARY_BUTTON } from "@/components/admin/ui/admin-console-classes";

const titleCase = (s: string) =>
  s.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const clone = (m: NotificationMatrix): NotificationMatrix => JSON.parse(JSON.stringify(m));

/**
 * School notifications — real, school-scoped preference matrix (event type ×
 * staff role → email on/off) from GET /admin/schools/:id/notifications, edited
 * locally and saved with PUT. The backend persists to Postgres and writes a
 * WORM audit event on every change. Non-platform admins are pinned to their own
 * school by the backend.
 */
export function SchoolNotifications({ schoolId }: { schoolId: string | null }) {
  const t = useTranslations("admin.school.pages");
  const tc = useTranslations("common");
  const ts = useTranslations("admin.schoolConsole");

  const res = useResult<SchoolNotificationsData>(
    () =>
      schoolId
        ? api.getSchoolNotifications(schoolId)
        : Promise.resolve({
            status: "error",
            error: { code: "NO_TENANT", message: "No school context", ref: "AIVO-NO-TENANT" },
          } satisfies Result<SchoolNotificationsData>),
    [schoolId],
  );

  const [draft, setDraft] = React.useState<NotificationMatrix | null>(null);
  const [saved, setSaved] = React.useState<NotificationMatrix | null>(null);
  const [saveState, setSaveState] = React.useState<"idle" | "saving" | "ok" | "error">("idle");

  // Re-seed the editable draft whenever a fresh matrix loads (initial or reload).
  React.useEffect(() => {
    if (res.status === "success" && res.data) {
      setDraft(clone(res.data.matrix));
      setSaved(clone(res.data.matrix));
      setSaveState((prev) => (prev === "ok" ? "ok" : "idle"));
    }
  }, [res.status, res.data]);
  useAdminSectionSource(
    "school-notifications",
    !schoolId
      ? null
      : res.status === "loading"
        ? { kind: "list", status: "loading", freshness: "live" }
        : res.status === "error"
          ? { kind: "list", status: "failed", freshness: "unavailable" }
          : { kind: "list", status: "ready", freshness: "live" },
    res.reload,
  );

  const data = res.status === "success" ? res.data : undefined;
  const dirty = draft && saved ? JSON.stringify(draft) !== JSON.stringify(saved) : false;

  function toggle(evt: string, role: string) {
    setDraft((prev) => {
      if (!prev) return prev;
      const row = { ...(prev[evt] ?? {}) };
      row[role] = !row[role];
      return { ...prev, [evt]: row };
    });
    setSaveState("idle");
  }

  async function save() {
    if (!schoolId || !draft) return;
    setSaveState("saving");
    const r = await api.saveSchoolNotifications(schoolId, draft);
    if (r.status === "success") {
      setSaved(clone(draft));
      setSaveState("ok");
      // Read-back: the matrix on screen is what the server now stores.
      res.reload();
    } else {
      setSaveState("error");
    }
  }

  const header = <AdminPageHeader title={t("notificationsTitle")} lede={t("notificationsSub")} />;
  if (!schoolId)
    return (
      <div>
        {header}
        <AdminNotConfiguredPanel title={ts("noSchoolTitle")} body={ts("noSchoolBody")} />
      </div>
    );
  if (res.status === "loading")
    return (
      <div>
        {header}
        <p role="status" className="text-sm text-ink-2">{tc("states.loading")}</p>
      </div>
    );
  if (res.status === "error")
    return (
      <div>
        {header}
        <AdminUnavailablePanel reason={ts("notifications.unavailableReason")} reference={res.error?.ref} onRetry={res.reload} />
      </div>
    );
  if (!data || !draft || data.eventTypes.length === 0 || data.staffRoles.length === 0)
    return (
      <div>
        {header}
        <AdminEmptyPanel title={ts("notifications.emptyTitle")} body={ts("notifications.emptyBody")} />
      </div>
    );
  const events = data.eventTypes;
  const roles = data.staffRoles;

  return (
    <div>
      {header}

      <section aria-labelledby="school-notifications-matrix" className={ADMIN_PANEL}>
        <h2 id="school-notifications-matrix" className={ADMIN_PANEL_TITLE}>{ts("notifications.matrixHeading")}</h2>
        <div
          className="mt-3 overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          tabIndex={0}
          role="region"
          aria-labelledby="school-notifications-matrix"
        >
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-default text-start text-xs font-bold text-ink-2">
                <th scope="col" className="py-2.5 pe-4 text-start">{t("eventCol")}</th>
                {roles.map((role) => (
                  <th key={role} scope="col" className="px-3 py-2.5 text-center">
                    {titleCase(role)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {events.map((evt) => (
                <tr key={evt} className="border-b border-subtle last:border-0">
                  <th scope="row" className="py-3 pe-4 text-start text-sm font-bold text-ink">{titleCase(evt)}</th>
                  {roles.map((role) => (
                    <td key={role} className="px-3 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={Boolean(draft[evt]?.[role])}
                        onChange={() => toggle(evt, role)}
                        aria-label={`${titleCase(evt)} — ${titleCase(role)}`}
                        className="size-5 cursor-pointer accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-default pt-4">
          <button
            type="button"
            onClick={save}
            disabled={!dirty || saveState === "saving"}
            className={ADMIN_PRIMARY_BUTTON}
          >
            {saveState === "saving" ? t("saving") : t("saveChanges")}
          </button>
          {dirty && saveState !== "saving" && (
            <span className="text-sm font-bold text-amber-800" role="status">{t("unsaved")}</span>
          )}
          {!dirty && saveState === "ok" && (
            <span className="text-sm font-bold text-emerald-800" role="status">{t("savedOk")}</span>
          )}
          {saveState === "error" && <span className="text-sm font-bold text-red-700" role="alert">{t("saveFailed")}</span>}
        </div>
      </section>
    </div>
  );
}
