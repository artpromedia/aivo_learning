import localFont from "next/font/local";
import "@aivo/design-tokens/tokens.css";
import "./globals.css";
import "@aivo/design-tokens/approved-frontend.css";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { LanguageLiveRegion } from "@aivo/language-picker";
import { dirForLocale } from "@/i18n/config";
import { SITE_URL, SITE_NAME } from "@/lib/site";

const manrope = localFont({ src: "./fonts/manrope.woff2", weight: "200 800", display: "swap", variable: "--font-manrope" });
const dmSans = localFont({ src: "./fonts/dm-sans.woff2", weight: "100 1000", display: "swap", variable: "--font-dm-sans" });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("help.meta");
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t("title"), template: `%s · ${SITE_NAME}` },
    description: t("description"),
    applicationName: SITE_NAME,
    robots: { index: true, follow: true },
    openGraph: { siteName: SITE_NAME, type: "website", images: ["/assets/aivo-logo-purple.png"] },
    twitter: { card: "summary_large_image", images: ["/assets/aivo-logo-purple.png"] },
    // Favicon comes from the app-dir convention files (src/app/favicon.ico +
    // icon.png — the AIVO mark, same asset as apps/web). The full wordmark
    // logo stays for social cards only; as a favicon it rendered illegibly.
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const messages = await getMessages();
  const dir = dirForLocale(locale);

  return (
    <html data-aivo-app="help-center" lang={locale} dir={dir} data-workspace-theme="warm" className={`${manrope.variable} ${dmSans.variable}`}>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          {/* Mounted ONCE at the root: the single live-region pair every language change
              announces through — never once per switcher instance. */}
          <LanguageLiveRegion>{children}</LanguageLiveRegion>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
