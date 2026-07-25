import type { Metadata } from "next";
import { Fredoka, Nunito, JetBrains_Mono, Quicksand } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { ToastProvider } from "@/components/primitives/Toast";
import { SITE_URL } from "@/lib/seo";
import { dirForLocale, ogLocale } from "@/i18n/config";
// Design tokens first: every variable globals.css and Tailwind read is defined
// by @aivo/design-tokens, the same source apps/mobile compiles its theme from.
import "@aivo/design-tokens/tokens.css";
import "./globals.css";

/**
 * Typography per the design-system decision record (03): Fredoka is the display
 * face (branded headings, learner display, big numerals), Nunito is adult body
 * copy, Quicksand stays the learner/onboarding body. Rubik — which the web app
 * loaded for headings while mobile already shipped Fredoka — is gone; the
 * mismatch it caused is the gap this closes. The families are only ever
 * referenced through --font-display / --font-body-adult / --font-body-learner,
 * so a swap is a token change, not a code change.
 */
const fredoka = Fredoka({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-fredoka",
  display: "swap",
});
const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-nunito",
  display: "swap",
});
const quicksand = Quicksand({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-quicksand",
  display: "swap",
});
const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "600"],
  variable: "--font-jetbrains",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common");
  const locale = await getLocale();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t("appName"), template: `%s · ${t("appName")}` },
    description: t("tagline"),
    openGraph: { locale: ogLocale[locale as keyof typeof ogLocale] ?? "en_US" },
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html
      lang={locale}
      dir={dirForLocale(locale)}
      className={`${fredoka.variable} ${nunito.variable} ${quicksand.variable} ${jetbrains.variable}`}
    >
      <body>
        {/* Apply the saved sensory mode before paint to avoid a flash (see src/lib/sensory.ts). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=localStorage.getItem('aivo_sensory');if(m==='calm'||m==='standard'||m==='focus')document.documentElement.dataset.sensory=m;}catch(e){}})();`,
          }}
        />
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ToastProvider>{children}</ToastProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
