import "@fontsource-variable/rubik/wght.css";
import "@fontsource-variable/nunito/wght.css";
import "@fontsource-variable/quicksand/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "./globals.css";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { LanguageLiveRegion } from "@aivo/language-picker";
import { dirForLocale } from "@/i18n/config";
import { SITE_URL, SITE_NAME } from "@/lib/site";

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
    <html lang={locale} dir={dir}>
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
