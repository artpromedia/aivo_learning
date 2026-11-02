import * as React from "react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Wrench,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { Container } from "@/components/ui";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { localizedAlternates } from "@/lib/seo";
import { fetchStatusSummary, type ComponentStatus } from "@/lib/status";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("help.status");
  return { title: t("title"), description: t("description"), alternates: await localizedAlternates("/status") };
}

/**
 * Live system status (WS5). Server component over status-page-svc's public
 * summary — the SAME store the platform operators manage. When the service is
 * unreachable (or STATUS_PAGE_SVC_URL is unset) the page says so explicitly;
 * it never falls back to a hardcoded "all systems operational".
 * Every status is conveyed as icon + text label, never color alone.
 */
export const revalidate = 60;

const STATUS_STYLE: Record<ComponentStatus, { icon: LucideIcon; text: string; chip: string }> = {
  operational: { icon: CheckCircle2, text: "text-[var(--status-ok-fg)]", chip: "border-[var(--status-ok-fg)] bg-[var(--status-ok-bg)]" },
  degraded_performance: { icon: AlertTriangle, text: "text-[var(--status-warn-fg)]", chip: "border-[var(--status-warn-fg)] bg-[var(--status-warn-bg)]" },
  partial_outage: { icon: AlertTriangle, text: "text-[var(--status-warn-fg)]", chip: "border-[var(--status-warn-fg)] bg-[var(--status-warn-bg)]" },
  major_outage: { icon: XCircle, text: "text-[var(--status-watch-fg)]", chip: "border-[var(--status-watch-fg)] bg-[var(--status-watch-bg)]" },
  under_maintenance: { icon: Wrench, text: "text-ink-2", chip: "border-default bg-surface" },
};

function statusStyle(status: string) {
  return STATUS_STYLE[status as ComponentStatus] ?? STATUS_STYLE.partial_outage;
}

function formatDateTime(iso: string, locale: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default async function StatusPage() {
  const t = await getTranslations("help.status");
  const tc = await getTranslations("help.common");
  const locale = await getLocale();
  // External status page (when hosted separately) — offered as a fallback
  // link whenever the live feed is down, and as "view full" otherwise.
  const externalStatus = process.env.NEXT_PUBLIC_STATUS_URL;
  const summary = await fetchStatusSummary();

  return (
    <Container className="py-8">
      <Breadcrumbs items={[{ name: tc("helpHome"), href: "/" }, { name: t("title") }]} />
      <h1 className="mt-4 font-heading text-2xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-2 max-w-2xl text-base leading-relaxed text-muted">{t("description")}</p>

      {summary === null ? (
        <div className="mt-6 rounded-lg border border-[var(--status-warn-fg)] bg-[var(--status-warn-bg)] px-5 py-4">
          <p className="flex items-center gap-2 text-base font-bold text-[var(--status-warn-fg)]">
            <AlertTriangle className="size-5 shrink-0" aria-hidden /> {t("unavailableTitle")}
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{t("unavailableBody")}</p>
          {externalStatus ? (
            <a href={externalStatus} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline">
              {t("viewFull")} <ExternalLink className="size-4" aria-hidden />
            </a>
          ) : null}
        </div>
      ) : (
        <>
          {(() => {
            const overall = statusStyle(summary.overall);
            const OverallIcon = overall.icon;
            return (
              <div className={`mt-6 flex items-center gap-2 rounded-lg border px-5 py-4 text-base font-bold ${overall.chip} ${overall.text}`}>
                <OverallIcon className="size-5 shrink-0" aria-hidden /> {t(`overall.${summary.overall}`)}
              </div>
            );
          })()}

          {summary.activeIncidents.length > 0 ? (
            <section aria-labelledby="status-incidents">
              <h2 id="status-incidents" className="mt-7 font-heading text-lg font-bold text-ink">
                {t("incidentsHeading")}
              </h2>
              <ul className="mt-3 flex flex-col gap-3">
                {summary.activeIncidents.map((incident) => (
                  <li key={incident.id} className="rounded-lg border border-[var(--status-watch-fg)] bg-canvas px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-base font-bold text-ink">{incident.title}</span>
                      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--status-warn-fg)]">
                        <AlertTriangle className="size-4 shrink-0" aria-hidden />
                        {t(`lifecycle.${incident.lifecycle}`)} · {t(`impact.${incident.impact}`)}
                      </span>
                    </div>
                    {incident.updates.length > 0 ? (
                      <ul className="mt-3 flex flex-col gap-2 border-t border-default pt-3">
                        {incident.updates.map((u) => (
                          <li key={u.id} className="text-sm leading-relaxed text-muted">
                            <span className="font-bold text-ink">{t(`lifecycle.${u.lifecycle}`)}</span>
                            {" — "}
                            {u.body}
                            <span className="ml-1.5 text-xs text-muted">{formatDateTime(u.createdAt, locale)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="status-components">
            <h2 id="status-components" className="mt-7 font-heading text-lg font-bold text-ink">
              {t("componentsHeading")}
            </h2>
            <ul className="mt-3 flex flex-col gap-2.5">
              {summary.components.map((c) => {
                const s = statusStyle(c.status);
                const StatusIcon = s.icon;
                return (
                  <li key={c.id} className="flex items-center justify-between gap-3 rounded-lg border border-default bg-canvas px-5 py-3.5">
                    <span className="text-base font-semibold text-ink">{c.name}</span>
                    <span className={`inline-flex items-center gap-1.5 text-sm font-bold ${s.text}`}>
                      <StatusIcon className="size-4 shrink-0" aria-hidden /> {t(`componentStatus.${c.status}`)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          {summary.upcomingMaintenances.length > 0 ? (
            <section aria-labelledby="status-maintenance">
              <h2 id="status-maintenance" className="mt-7 font-heading text-lg font-bold text-ink">
                {t("maintenanceHeading")}
              </h2>
              <ul className="mt-3 flex flex-col gap-2.5">
                {summary.upcomingMaintenances.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-default bg-surface px-5 py-3.5">
                    <span className="inline-flex items-center gap-1.5 text-base font-semibold text-ink">
                      <CalendarClock className="size-4 shrink-0 text-ink-2" aria-hidden /> {m.title}
                    </span>
                    <span className="text-sm font-semibold text-muted">
                      {formatDateTime(m.scheduledStart, locale)} – {formatDateTime(m.scheduledEnd, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {summary.generatedAt ? (
            <p className="mt-5 text-sm text-muted">
              {t("lastUpdated")}: {formatDateTime(summary.generatedAt, locale)}
            </p>
          ) : null}

          {externalStatus ? (
            <a href={externalStatus} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline">
              {t("viewFull")} <ExternalLink className="size-4" aria-hidden />
            </a>
          ) : null}
        </>
      )}
    </Container>
  );
}
