import * as React from "react";
import { cookies } from "next/headers";
import { AUTH_STATE_COOKIE, decodeAuthState } from "@/lib/auth/signed-return";
import { knownDistrictReturn } from "@/lib/auth/district-invite-link";
import { accessFrameLabels } from "./access-frame";
import { getLocale, getTranslations } from "next-intl/server";
import { resolveAppStoreLinks } from "@/lib/app-stores";
import { AuthAppDownloadPrompt } from "@/components/marketing/app-download/AuthAppDownloadPrompt";
import { appDownloadLabels } from "@/components/marketing/app-download/labels";
import { AuthAppPromptGate } from "./AuthAppPromptGate";

/**
 * The auth zone's single app-download mount.
 *
 * Server component: resolves the verified store links once per request
 * (server-only env read, fail-closed validation) and hands the localized,
 * serializable module to the client route gate. Mounted ONCE from
 * app/(auth)/layout.tsx — and mirrored by the one auth-styled route that
 * lives outside the group (/invite/[token]) — so the legacy AuthShell and the
 * Clerk AuthScreenShell share the identical module. Returns null when no
 * store is live, leaving the layout exactly as it was.
 */
export async function AuthAppPrompt({ oneProduct = false }: { oneProduct?: boolean } = {}) {
  const links = resolveAppStoreLinks();
  if (links.length === 0) return null;
  // Clerk verification pages may no longer carry the entry query after provider redirects.
  const authState = await decodeAuthState((await cookies()).get(AUTH_STATE_COOKIE)?.value);
  if (knownDistrictReturn(authState?.returnTo)) return null;
  const [t, ta] = await Promise.all([getTranslations("auth.appPrompt"), getTranslations("marketing.appDownload")]);
  const title = oneProduct ? accessFrameLabels(await getLocale()).app : t("title");
  return (
    <AuthAppPromptGate>
      <AuthAppDownloadPrompt links={links} title={title} subtitle={t("subtitle")} labels={appDownloadLabels(ta)} />
    </AuthAppPromptGate>
  );
}
