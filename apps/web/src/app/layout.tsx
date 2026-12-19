import type { Metadata } from "next";
import localFont from "next/font/local";
import { ClerkProvider } from "@clerk/nextjs";
import type { AbstractIntlMessages } from "next-intl";
import { getLocale, getMessages, getNow, getTimeZone, getTranslations } from "next-intl/server";
import { IntlClientProvider } from "@/i18n/IntlClientProvider";
import { headers } from "next/headers";
import { ToastProvider } from "@/components/primitives/Toast";
import { LocaleLiveRegion } from "@/hooks/useLocalePreferences";
import { SITE_URL } from "@/lib/seo";
import { clientAuthMode } from "@/lib/auth/provider-mode";
import { resolveWorkspaceTheme } from "@/lib/theme/workspace-theme";
import { dirForLocale, ogLocale } from "@/i18n/config";
import {
  pickAuthClientMessages,
  pickMarketingClientMessages,
  type ClientSurface,
} from "@/lib/i18n/client-namespaces";
import { SurfaceMessagesGuard } from "@/components/i18n/SurfaceMessagesGuard";
import { metadataRobotsForDeployEnv } from "@/lib/robots-policy";
// Design tokens first: every variable globals.css and Tailwind read is defined
// by @aivo/design-tokens, the same source apps/mobile compiles its theme from.
import "@aivo/design-tokens/tokens.css";
import "./globals.css";
import "@aivo/design-tokens/approved-frontend.css";
import "./account-access.css";

// Shared CSS serves Inter and Noto Sans Arabic. Keep the optional rounded,
// reading and monospace faces local and load them only when used.
const fredoka = localFont({
  src: "./fonts/fredoka.woff2",
  weight: "300 700",
  variable: "--font-fredoka",
  display: "swap",
  preload: false,
});
const nunito = localFont({
  src: "./fonts/nunito.woff2",
  weight: "200 1000",
  variable: "--font-nunito",
  display: "swap",
  preload: false,
});
const jetbrains = localFont({
  src: "./fonts/jetbrains-mono.woff2",
  weight: "100 800",
  variable: "--font-jetbrains",
  display: "swap",
  preload: false,
});
const atkinsonHyperlegible = localFont({
  src: [
    { path: "./fonts/atkinson-hyperlegible-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/atkinson-hyperlegible-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-atkinson-hyperlegible",
  display: "swap",
  preload: false,
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common");
  const locale = await getLocale();
  return {
    metadataBase: new URL(SITE_URL),
    robots: metadataRobotsForDeployEnv(process.env.AIVO_DEPLOY_ENV),
    title: { default: t("appName"), template: `%s · ${t("appName")}` },
    description: t("tagline"),
    openGraph: { locale: ogLocale[locale as keyof typeof ogLocale] ?? "en_US" },
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  const messages = await getMessages();
  const surface = (await headers()).get("x-aivo-surface");
  const shippedSurface: ClientSurface = surface === "marketing" || surface === "auth" ? surface : "app";
  const clientMessages =
    shippedSurface === "marketing"
      ? pickMarketingClientMessages(messages as Record<string, unknown>)
      : shippedSurface === "auth"
        ? pickAuthClientMessages(messages as Record<string, unknown>)
        : messages;

  // Clerk adult-auth rollout (ADR 0022 Phase 6): the provider mounts ONLY when
  // the public rollout switch is on AND the publishable key exists — otherwise
  // the tree renders exactly as before (legacy flows, zero Clerk JS).
  // `dynamic` keeps auth state request-bound instead of build-time-static.
  const clerkOn =
    clientAuthMode() !== "legacy" && Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

  const tree = (
    <html
      data-aivo-app="web"
      lang={locale}
      dir={dirForLocale(locale)}
      data-workspace-theme={resolveWorkspaceTheme()}
      suppressHydrationWarning
      className={`${fredoka.variable} ${nunito.variable} ${jetbrains.variable} ${atkinsonHyperlegible.variable}`}
    >
      <body>
        {/* Apply the saved sensory mode before paint to avoid a flash (see src/lib/sensory.ts). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=localStorage.getItem('aivo_sensory');if(m==='calm'||m==='standard'||m==='focus')document.documentElement.dataset.sensory=m;}catch(e){}})();`,
          }}
        />
        <IntlClientProvider locale={locale} messages={clientMessages as AbstractIntlMessages} now={await getNow()} timeZone={await getTimeZone()}>
          {/* Mounted exactly ONCE, inside the locale provider: every language switcher on
              every surface announces through this pair of regions, so a change is spoken
              exactly once — never once per switcher, and never a toast plus a region. */}
          <LocaleLiveRegion>
            <ToastProvider>
              <SurfaceMessagesGuard surface={shippedSurface}>{children}</SurfaceMessagesGuard>
            </ToastProvider>
          </LocaleLiveRegion>
        </IntlClientProvider>
      </body>
    </html>
  );

  return clerkOn ? <ClerkProvider dynamic>{tree}</ClerkProvider> : tree;
}
