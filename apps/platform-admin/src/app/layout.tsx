import type { Metadata } from "next";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import type { SupportedLocale } from "@aivo/i18n-contract";
import { LanguageLiveRegion } from "@aivo/language-picker";
import { htmlAttrsFor } from "@/i18n/config";
import { clientMessages, type Messages } from "@/i18n/messages";
import { resolveWorkspaceTheme } from "@/lib/theme/workspace-theme";
import { ControlPlaneProvider } from "@/components/ui/ControlPlaneMode";
import { controlPlaneEnabled } from "@/lib/control-plane";
import "./globals.css";
import "@aivo/design-tokens/approved-frontend.css";
import "./control-plane.css";

/**
 * Metadata pins noindex at the document level too (defense-in-depth with
 * middleware X-Robots-Tag, next.config headers, and robots.ts). The
 * description follows the operator's locale; the title is the brand name.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shell");
  const copy = await getTranslations("platformB.metadata");
  return {
    title: copy("title"),
    description: t("meta.description"),
    robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  };
}

/**
 * Root layout. Locale is resolved by src/i18n/request.ts (aivo_admin_locale
 * cookie → Accept-Language → en, cookie-only — no locale-prefixed routes), and
 * `<html lang dir>` follows it so `ar` flips the document direction. The
 * LanguageLiveRegion mounts ONCE here, inside the intl provider — every
 * language change announces through this single pair of regions.
 */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = (await getLocale()) as SupportedLocale;
  const messages = await getMessages();
  const { lang, dir } = htmlAttrsFor(locale);
  const v2 = controlPlaneEnabled();

  return (
    <html
      data-aivo-app="platform-admin"
      data-control-plane={v2 ? "v2" : undefined}
      lang={lang}
      dir={dir}
      data-workspace-theme={resolveWorkspaceTheme()}
    >
      <body className="font-sans antialiased">
        <NextIntlClientProvider locale={locale} messages={clientMessages(messages as Messages) as AbstractIntlMessages}>
          <ControlPlaneProvider enabled={v2}>
            <LanguageLiveRegion>{children}</LanguageLiveRegion>
          </ControlPlaneProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
