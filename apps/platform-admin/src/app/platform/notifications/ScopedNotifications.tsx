import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { platformNotificationQuerySchema } from "@aivo/admin-contracts";
import { PageHeader } from "@/components/primitives";
import type { PlatformSessionView } from "@/lib/auth/console";
import { noticeQueryString, scopedNotifications } from "@/lib/platform-api/scoped-notifications";

const route = "/platform/notifications";

export async function scopedNotificationPage(view: PlatformSessionView, params: unknown) {
  const t = await getTranslations("platformB.notificationsPage");
  const states = await getTranslations("platformB.pipeline");
  const parsed = platformNotificationQuerySchema.safeParse(params);
  const header = <PageHeader title={t("title")} subtitle={t("scopedSummary")} />;
  if (!parsed.success)
    return (
      <>
        {header}
        <p role="alert">
          {t("invalidFilters")} <Link href={route}>{t("all")}</Link>
        </p>
      </>
    );
  const query = parsed.data;
  const result = await scopedNotifications(view, query);
  if (result.state !== "ok")
    return (
      <>
        {header}
        <section
          role="status"
          data-state={result.state}
          className="rounded-xl border border-plane-200 p-6 text-sm text-ink"
        >
          {result.state === "not_configured" ? t("scopedUnavailable") : states(result.state)}
          {result.state === "unavailable" && (
            <Link className="ms-3 underline" href={route} prefetch={false}>
              {t("retry")}
            </Link>
          )}
        </section>
      </>
    );
  const { audit, incidents, nextCursor } = result.feed;
  const rows = [...(incidents?.data ?? []), ...(audit?.data ?? [])].sort(
    (a, b) => b.at.localeCompare(a.at) || (a.ref > b.ref ? -1 : 1),
  );
  return (
    <>
      {header}
      <nav aria-label={t("filterLabel")} className="flex flex-wrap gap-3 py-3">
        {(["all", "unread"] as const).map((filter) => (
          <Link
            key={filter}
            prefetch={false}
            href={route + "?" + noticeQueryString({ ...query, filter, cursor: undefined })}
            aria-current={query.filter === filter ? "page" : undefined}
            className="rounded-lg border border-plane-200 px-4 py-2 aria-[current=page]:bg-aivo-primary aria-[current=page]:text-white"
          >
            {t(filter)}
          </Link>
        ))}
        {(["danger", "warn", "info", "ok"] as const).map((tone) => (
          <Link
            key={tone}
            prefetch={false}
            href={
              route +
              "?" +
              noticeQueryString({ ...query, tone: query.tone === tone ? undefined : tone, cursor: undefined })
            }
            aria-current={query.tone === tone ? "page" : undefined}
            className="rounded-lg border border-plane-200 px-4 py-2 aria-[current=page]:bg-aivo-primary aria-[current=page]:text-white"
          >
            {t("tone." + tone)}
          </Link>
        ))}
      </nav>
      <div role="status" className="mb-4 grid gap-2 text-sm">
        {(
          [
            ["incidents", incidents],
            ["audit", audit],
          ] as const
        ).map(
          ([key, value]) =>
            value && (
              <p key={key} data-state={value.state}>
                {t("source." + key)} · {states(value.state)} · {t("readTime")} <bdi>{value.readAt}</bdi>
                {value.sourceAsOf && (
                  <>
                    {" "}
                    · {t("sourceTime")} <bdi>{value.sourceAsOf}</bdi>
                  </>
                )}
              </p>
            ),
        )}
      </div>
      {rows.length > 0 && (
        <ul className="divide-y divide-plane-200 rounded-xl border border-plane-200 bg-white">
          {rows.map((row) => (
            <li key={row.ref} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div>
                <strong>{t(row.messageKey === "incident.open" ? "incidentOpen" : "reviewAudit")}</strong>
                <p>
                  {t("tone." + row.tone)} · {row.read ? t("read") : t("unread")}
                </p>
              </div>
              <time dateTime={row.at}>
                <bdi>{row.at}</bdi>
              </time>
            </li>
          ))}
        </ul>
      )}
      {nextCursor && (
        <Link
          prefetch={false}
          className="my-4 inline-block underline"
          href={route + "?" + noticeQueryString({ ...query, cursor: nextCursor })}
        >
          {t("loadMore")}
        </Link>
      )}
    </>
  );
}
