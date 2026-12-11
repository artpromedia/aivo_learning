import { controlPlaneEnabled } from "@/lib/control-plane";
import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { getPlatformNotifications } from "@/lib/platform-api/server";
import { NotificationsPageClient } from "./NotificationsPageClient";
import { getTranslations } from "next-intl/server";

/**
 * /platform/notifications — the full notification feed (D-04): every operator's
 * own durable read/dismiss state over the platform signal feed, with URL-
 * persisted filters and cursor pagination. The topbar bell's "View all" target.
 */
export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; tone?: string }>;
}) {
  const session = await requireConsole("notifications");
  const t = await getTranslations("platformB.notificationsPage");
  // B10a. Do not fall back to the legacy cross-source feed in v2.
  if (controlPlaneEnabled()) {
    return (
      <>
        <PageHeader title={t("title")} subtitle={t("subtitle", { email: session.email })} />
        <section role="status" data-state="not_configured" className="rounded-xl border border-plane-200 p-6 text-sm text-ink">
          {t("scopedUnavailable")}
        </section>
      </>
    );
  }
  const sp = await searchParams;
  const filter = sp.filter === "unread" ? ("unread" as const) : undefined;
  const tone = sp.tone && ["danger", "warn", "info", "ok"].includes(sp.tone) ? sp.tone : undefined;
  const feed = await getPlatformNotifications({ filter, tone, limit: 20 });

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle", { email: session.email })}
      />
      <NotificationsPageClient
        initialFeed={feed}
        initialFilter={filter ?? "all"}
        initialTone={tone ?? ""}
      />
    </>
  );
}
