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
  operational: { icon: CheckCircle2, text: "text-[#15803D]", chip: "border-[#D6F0E2] bg-[#F1FBF6]" },
  degraded_performance: { icon: AlertTriangle, text: "text-[#B45309]", chip: "border-[#F5E5C8] bg-[#FDF7EC]" },
  partial_outage: { icon: AlertTriangle, text: "text-[#B45309]", chip: "border-[#F5E5C8] bg-[#FDF7EC]" },
  major_outage: { icon: XCircle, text: "text-[#B91C1C]", chip: "border-[#F4D2D2] bg-[#FDF1F1]" },
  under_maintenance: { icon: Wrench, text: "text-[#1D4ED8]", chip: "border-[#D4E0F7] bg-[#F2F6FE]" },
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
      <h1 className="mt-4 font-heading text-[28px] font-bold text-[#1C1733]">{t("title")}</h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[#5B5470]">{t("description")}</p>

      {summary === null ? (
        <div className="mt-6 rounded-[14px] border border-[#F5E5C8] bg-[#FDF7EC] px-5 py-4">
          <p className="flex items-center gap-2 text-[15px] font-bold text-[#B45309]">
            <AlertTriangle className="size-5 shrink-0" aria-hidden /> {t("unavailableTitle")}
          </p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-[#5B5470]">{t("unavailableBody")}</p>
          {externalStatus ? (
            <a href={externalStatus} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-bold text-primary hover:underline">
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
              <div className={`mt-6 flex items-center gap-2 rounded-[14px] border px-5 py-4 text-[15px] font-bold ${overall.chip} ${overall.text}`}>
                <OverallIcon className="size-5 shrink-0" aria-hidden /> {t(`overall.${summary.overall}`)}
              </div>
            );
          })()}

          {summary.activeIncidents.length > 0 ? (
            <section aria-labelledby="status-incidents">
              <h2 id="status-incidents" className="mt-7 font-heading text-[18px] font-bold text-[#1C1733]">
                {t("incidentsHeading")}
              </h2>
              <ul className="mt-3 flex flex-col gap-3">
                {summary.activeIncidents.map((incident) => (
                  <li key={incident.id} className="rounded-[14px] border border-[#F4D2D2] bg-white px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[15px] font-bold text-[#1C1733]">{incident.title}</span>
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#B45309]">
                        <AlertTriangle className="size-4 shrink-0" aria-hidden />
                        {t(`lifecycle.${incident.lifecycle}`)} · {t(`impact.${incident.impact}`)}
                      </span>
                    </div>
                    {incident.updates.length > 0 ? (
                      <ul className="mt-3 flex flex-col gap-2 border-t border-[#EFEAF8] pt-3">
                        {incident.updates.map((u) => (
                          <li key={u.id} className="text-[14px] leading-relaxed text-[#5B5470]">
                            <span className="font-bold text-[#1C1733]">{t(`lifecycle.${u.lifecycle}`)}</span>
                            {" — "}
                            {u.body}
                            <span className="ml-1.5 text-[12px] text-[#8A83A0]">{formatDateTime(u.createdAt, locale)}</span>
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
            <h2 id="status-components" className="mt-7 font-heading text-[18px] font-bold text-[#1C1733]">
              {t("componentsHeading")}
            </h2>
            <ul className="mt-3 flex flex-col gap-2.5">
              {summary.components.map((c) => {
                const s = statusStyle(c.status);
                const StatusIcon = s.icon;
                return (
                  <li key={c.id} className="flex items-center justify-between gap-3 rounded-[12px] border border-[#EFEAF8] bg-white px-5 py-3.5">
                    <span className="text-[15px] font-semibold text-[#1C1733]">{c.name}</span>
                    <span className={`inline-flex items-center gap-1.5 text-[13px] font-bold ${s.text}`}>
                      <StatusIcon className="size-4 shrink-0" aria-hidden /> {t(`componentStatus.${c.status}`)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          {summary.upcomingMaintenances.length > 0 ? (
            <section aria-labelledby="status-maintenance">
              <h2 id="status-maintenance" className="mt-7 font-heading text-[18px] font-bold text-[#1C1733]">
                {t("maintenanceHeading")}
              </h2>
              <ul className="mt-3 flex flex-col gap-2.5">
                {summary.upcomingMaintenances.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#D4E0F7] bg-[#F2F6FE] px-5 py-3.5">
                    <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#1C1733]">
                      <CalendarClock className="size-4 shrink-0 text-[#1D4ED8]" aria-hidden /> {m.title}
                    </span>
                    <span className="text-[13px] font-semibold text-[#5B5470]">
                      {formatDateTime(m.scheduledStart, locale)} – {formatDateTime(m.scheduledEnd, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {summary.generatedAt ? (
            <p className="mt-5 text-[13px] text-[#8A83A0]">
              {t("lastUpdated")}: {formatDateTime(summary.generatedAt, locale)}
            </p>
          ) : null}

          {externalStatus ? (
            <a href={externalStatus} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-bold text-primary hover:underline">
              {t("viewFull")} <ExternalLink className="size-4" aria-hidden />
            </a>
          ) : null}
        </>
      )}
    </Container>
  );
}
