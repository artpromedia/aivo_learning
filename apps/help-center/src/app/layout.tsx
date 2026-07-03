import "./globals.css";
import type { Metadata } from "next";
import { Rubik, Nunito, Quicksand, JetBrains_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { dirForLocale } from "@/i18n/config";
import { SITE_URL, SITE_NAME } from "@/lib/site";

const rubik = Rubik({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-rubik", display: "swap" });
const nunito = Nunito({ subsets: ["latin"], weight: ["400", "600", "700", "800"], variable: "--font-nunito", display: "swap" });
const quicksand = Quicksand({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-quicksand", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-jetbrains", display: "swap" });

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
    <html lang={locale} dir={dir} className={`${rubik.variable} ${nunito.variable} ${quicksand.variable} ${jetbrains.variable}`}>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
