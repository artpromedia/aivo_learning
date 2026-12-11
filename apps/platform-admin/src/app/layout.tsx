import type { Metadata } from "next";
import localFont from "next/font/local";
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
 * Self-hosted Aivo Design System fonts, vendored in ./fonts (latin-subset
 * variable WOFF2 — see fonts/README.md). next/font/local serves them from
 * `/_next/static/media/*.woff2` on the app's own origin — required by the
 * `font-src 'self'` directive in the strict CSP applied by `middleware.ts` —
 * and, unlike next/font/google, never fetches from fonts.gstatic.com at
 * build time (a network dependency that intermittently failed the Docker
 * image build in CI).
 *
 * Only latin subsets are vendored: CJK/Arabic/Devanagari locales render on
 * each face's system fallback stack, which is correct under the CSP.
 */
const fredoka = localFont({
  src: "./fonts/fredoka.woff2",
  weight: "300 700",
  variable: "--font-fredoka",
  display: "swap",
  // Classic-theme rollback face only; the warm theme renders Manrope/DM Sans.
  preload: false,
});

const nunito = localFont({
  src: "./fonts/nunito.woff2",
  weight: "200 1000",
  variable: "--font-nunito",
  display: "swap",
  preload: false,
});

const manrope = localFont({
  src: "./fonts/manrope.woff2",
  weight: "200 800",
  variable: "--font-manrope",
  display: "swap",
});

const dmSans = localFont({
  src: "./fonts/dm-sans.woff2",
  weight: "100 1000",
  variable: "--font-dm-sans",
  display: "swap",
});

/** IDs and code only (`font-mono`), so it is not preloaded. */
const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono.woff2",
  weight: "100 800",
  variable: "--font-jetbrains",
  display: "swap",
  preload: false,
});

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
      className={`${fredoka.variable} ${nunito.variable} ${manrope.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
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
