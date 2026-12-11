import "./guides.css";
import * as React from "react";
import { getTranslations } from "next-intl/server";
import { SkipLink } from "@/components/SkipLink";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ConsentBanner } from "@/components/Analytics";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("help.common");
  return (
    <div className="guide-site flex min-h-screen flex-col bg-canvas text-ink">
      <SkipLink label={t("skipToContent")} />
      <Header />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">{children}</main>
      <Footer />
      <ConsentBanner />
    </div>
  );
}
