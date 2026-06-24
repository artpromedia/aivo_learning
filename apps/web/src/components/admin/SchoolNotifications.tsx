"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { NotificationMatrix, SchoolNotifications as SchoolNotificationsData } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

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
      setSaveState("idle");
    }
  }, [res.status, res.data]);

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
    } else {
      setSaveState("error");
    }
  }

  const header = (
    <>
      <h1 className="font-heading text-[28px] font-bold text-ink">{t("notificationsTitle")}</h1>
      <p className="mb-5 text-sm text-muted-faint">{t("notificationsSub")}</p>
    </>
  );

  if (res.status === "loading") return <div>{header}<Loading label={tc("states.loading")} /></div>;
  if (res.status === "error")
    return (
      <div>
        {header}
        {schoolId ? (
          <ErrorState
            onRetry={res.reload}
            retryLabel={tc("actions.tryAgain")}
            onGetHelp={() => undefined}
            helpLabel={tc("actions.getHelp")}
          />
        ) : (
          <EmptyState title={t("notificationsTitle")} body={t("notificationsSub")} />
        )}
      </div>
    );
  if (!data || !draft)
    return <div>{header}<EmptyState title={t("notificationsTitle")} body={t("notificationsSub")} /></div>;

  const events = data.eventTypes;
  const roles = data.staffRoles;

  return (
    <div>
      {header}

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-subtle text-left text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <th className="py-2.5 pr-4">{t("eventCol")}</th>
                {roles.map((role) => (
                  <th key={role} className="px-3 py-2.5 text-center">
                    {titleCase(role)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {events.map((evt) => (
                <tr key={evt} className="border-b border-subtle last:border-0">
                  <td className="py-3 pr-4 text-[13px] font-bold text-ink">{titleCase(evt)}</td>
                  {roles.map((role) => (
                    <td key={role} className="px-3 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={Boolean(draft[evt]?.[role])}
                        onChange={() => toggle(evt, role)}
                        aria-label={`${titleCase(evt)} — ${titleCase(role)}`}
                        className="size-4 cursor-pointer accent-primary"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex items-center gap-3 border-t border-subtle pt-4">
          <button
            type="button"
            onClick={save}
            disabled={!dirty || saveState === "saving"}
            className="rounded-[12px] bg-primary px-4 py-2 text-[13px] font-extrabold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {saveState === "saving" ? t("saving") : t("saveChanges")}
          </button>
          {dirty && saveState !== "saving" && (
            <span className="text-[13px] font-bold text-amber-600">{t("unsaved")}</span>
          )}
          {!dirty && saveState === "ok" && (
            <span className="text-[13px] font-bold text-emerald-600">{t("savedOk")}</span>
          )}
          {saveState === "error" && <span className="text-[13px] font-bold text-red-600">{t("saveFailed")}</span>}
        </div>
      </div>
    </div>
  );
}
