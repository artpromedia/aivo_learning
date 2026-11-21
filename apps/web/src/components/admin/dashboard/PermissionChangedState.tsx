/**
 * Rendered when a session's role/scope no longer authorizes the page it is
 * on (revoked mid-session, or a forbidden deep link) — an explanation and a
 * safe destination, never a silent redirect (journey SPL-06).
 */
import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { getTranslations } from "next-intl/server";

export async function PermissionChangedState({
  titleKey,
  bodyKey,
  safeHref,
  safeLabelKey,
}: {
  titleKey: string;
  bodyKey: string;
  safeHref: string;
  safeLabelKey: string;
}) {
  const t = await getTranslations();
  return (
    <div className="admin-permission-panel mx-auto max-w-lg rounded-card border border-default bg-card p-8 text-center">
      <div aria-hidden="true" className="mb-3 flex justify-center">
        <LockKeyhole className="size-8" />
      </div>
      <h1 className="font-heading text-xl font-bold text-ink">{t(titleKey)}</h1>
      <p className="mt-2 text-sm text-muted">{t(bodyKey)}</p>
      <Link
        href={safeHref}
        className="admin-primary-action mt-5 inline-flex min-h-[44px] items-center justify-center rounded-input bg-gradient-primary px-5 text-sm font-semibold text-white"
      >
        {t(safeLabelKey)}
      </Link>
    </div>
  );
}
