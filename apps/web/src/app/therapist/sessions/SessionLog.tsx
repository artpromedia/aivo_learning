"use client";

import { useFormatter, useTranslations } from "next-intl";
import { CalendarDays, History } from "lucide-react";
import { WorkspaceTable } from "@/components/adult-workspace/patterns/WorkspaceTable";
import type { Session } from "@/lib/contracts/types";
import styles from "./SessionLog.module.css";

export function SessionTime({ at }: { at: string }) {
  const format = useFormatter();
  const t = useTranslations("states.data");
  if (!Number.isFinite(Date.parse(at))) return <>{t("unavailable")}</>;
  return (
    <time dateTime={at}>
      {format.dateTime(new Date(at), {
        year: "numeric", month: "short", day: "numeric",
        hour: "numeric", minute: "2-digit", timeZoneName: "short",
      })}
    </time>
  );
}

/** Scheduled time cannot prove delivery. Keep the existing session and note
 * actions, and only show an end when the session record provides one. */
export function SessionLog({ rows, now, onOpen }: {
  rows: Session[];
  now: number;
  onOpen: (session: Session) => void;
}) {
  const t = useTranslations("therapist.sessions");
  const labels = useTranslations();
  return (
    <section className={styles.log}>
      <WorkspaceTable caption={t("title")}>
        <thead>
          <tr>
            <th scope="col">{labels("therapist.notes.sessionLabel")}</th>
            <th scope="col">{labels("iep.canonical.providerWorkspace.scheduledLabel")}</th>
            <th scope="col">{labels("therapist.nav.notes")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => {
            const start = Date.parse(row.startsAt);
            const upcoming = start >= now;
            const Icon = upcoming ? CalendarDays : History;
            return (
              <tr key={row.id}>
                <th scope="row">
                  <bdi>{row.title}</bdi>
                  {row.focus && <p><bdi>{row.focus}</bdi></p>}
                </th>
                <td>
                  {Number.isFinite(start) && (
                    <span className={styles.period}>
                      <Icon size={18} aria-hidden />
                      {upcoming ? t("upcoming") : labels("parent.sessions.pastTitle")}
                    </span>
                  )}
                  <SessionTime at={row.startsAt} />
                  {row.endsAt && Date.parse(row.endsAt) > start && (
                    <> – <SessionTime at={row.endsAt} /></>
                  )}
                </td>
                <td>
                  <button type="button" onClick={() => onOpen(row)}>
                    {upcoming ? t("prep") : t("note")}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </WorkspaceTable>
    </section>
  );
}
