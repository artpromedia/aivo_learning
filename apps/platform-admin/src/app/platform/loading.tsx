import { getTranslations } from "next-intl/server";

/**
 * Route-level skeleton for every console: the platform layout awaits the
 * session and notifications, and most consoles await their source reads, so
 * without this the shell looked frozen while the server worked.
 */
export default async function PlatformLoading() {
  const t = await getTranslations("errorBoundary");
  return (
    <div role="status" aria-live="polite" aria-busy="true" data-testid="platform-route-loading" className="w-full">
      <span className="sr-only">{t("loading")}</span>
      <div aria-hidden className="space-y-6">
        <div className="h-9 w-1/3 animate-pulse rounded-card bg-plane-100 motion-reduce:animate-none" />
        <div className="h-32 animate-pulse rounded-card bg-plane-50 ring-1 ring-inset ring-plane-100 motion-reduce:animate-none" />
        <div className="h-32 animate-pulse rounded-card bg-plane-50 ring-1 ring-inset ring-plane-100 motion-reduce:animate-none" />
        <div className="h-32 animate-pulse rounded-card bg-plane-50 ring-1 ring-inset ring-plane-100 motion-reduce:animate-none" />
      </div>
    </div>
  );
}
