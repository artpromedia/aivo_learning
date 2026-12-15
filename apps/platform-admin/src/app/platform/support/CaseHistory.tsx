"use client";

import { Timeline, type TimelineProps } from "@aivo/admin-ui";
import { useLocale, useNow, useTranslations } from "next-intl";
import type { SupportTicketDetail } from "@/lib/platform-api/types";

export function CaseTime({ value }: { value: string }) {
  const locale = useLocale();
  const t = useTranslations("platformB.support.casework");
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return <>{t("unavailable")}</>;
  return (
    <time dateTime={value}>
      {new Intl.DateTimeFormat(locale, {
        year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
        timeZoneName: "short",
      }).format(time)}
    </time>
  );
}

export function CaseAge({ opened }: { opened: string }) {
  const locale = useLocale();
  const t = useTranslations("platformB.support.casework");
  const now = useNow({ updateInterval: 60_000 });
  const minutes = Math.floor((now.getTime() - Date.parse(opened)) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 0) return <>{t("unavailable")}</>;
  const [amount, unit] = minutes < 60 ? [minutes, "minute"] as const
    : minutes < 1440 ? [Math.floor(minutes / 60), "hour"] as const
    : [Math.floor(minutes / 1440), "day"] as const;
  return (
    <time dateTime={opened}>
      {new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(amount)}
    </time>
  );
}

type CaseLabels = {
  statusLabels: Record<SupportTicketDetail["status"], string>;
  priorityLabels: Record<SupportTicketDetail["priority"], string>;
};

// admin-svc stores legacy audit events as prose. Translate only the known
// templates. In particular, an assignment event contains a private operator ID.
function CaseEvent({ body, statusLabels, priorityLabels }: { body: string } & CaseLabels) {
  const t = useTranslations("platformB.support");
  if (body.startsWith("Case received via ")) return <>{t("casework.opened")}</>;
  if (body.startsWith("Assigned to ")) return <>{t("casework.assigned")}</>;
  if (body === "Unassigned.") return <>{t("casework.unassigned")}</>;
  for (const [key, label] of Object.entries(statusLabels)) {
    if (body === `Status → ${key}.`) return <>{t("columns.status")} · {label}</>;
  }
  for (const [key, label] of Object.entries(priorityLabels)) {
    if (body === `Priority → ${key}.`) return <>{t("columns.priority")} · {label}</>;
    if (body === `Case opened (${key} priority).`) return <>{t("casework.opened")} · {label}</>;
  }
  const reopened = "Resolution note cleared on reopen. Previous note: ";
  if (body.startsWith(reopened)) {
    return <>{t("casework.previousResolution")} · <bdi>{body.slice(reopened.length)}</bdi></>;
  }
  return <>{t("casework.eventUpdate")}</>;
}

export function CaseHistory({ ticket, fromHelpCenter, ...labels }: {
  ticket: SupportTicketDetail;
  fromHelpCenter?: boolean;
} & CaseLabels) {
  const t = useTranslations("platformB.support");
  // The service returns oldest first. The case sample puts recent activity
  // above the original request. Existing comments are always staff-only.
  const items: TimelineProps["items"][number][] = ticket.comments.slice().reverse().map((entry) => {
    const event = entry.kind === "event";
    return {
      id: entry.id,
      kind: event ? "event" : "note",
      label: event ? t("casework.event") : t("casework.internal"),
      meta: (
        <>
          {!entry.authorEmail.endsWith("@internal.aivo") && (
            <bdi>{entry.authorEmail || t("drawer.operator")}</bdi>
          )}
          <CaseTime value={entry.createdAt} />
        </>
      ),
      body: event ? <CaseEvent {...labels} body={entry.body} /> : <bdi>{entry.body}</bdi>,
    };
  });
  // The help center attaches an internal delivery header (request key,
  // attachment instructions) before the customer's actual description.
  const message = fromHelpCenter
    ? ticket.body?.replace(/^From: [^\n]+\nRequest: [^\n]+\n(?:Attachments: [^\n]+\n)?\n/, "")
    : ticket.body;
  if (message) {
    items.push({
      id: "request",
      kind: "request",
      label: t("casework.request"),
      meta: <CaseTime value={ticket.createdAt} />,
      body: <bdi>{message}</bdi>,
    });
  }
  return (
    <section className="support-panel">
      <h3>{t("casework.conversation")}</h3>
      <Timeline label={t("casework.conversation")} items={items} empty={t("drawer.emptyActivity")} />
    </section>
  );
}
