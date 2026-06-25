import * as React from "react";
import { getTranslations } from "next-intl/server";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ConsentBanner } from "@/components/Analytics";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("help.common");
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#1C1733]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-pill focus:bg-gradient-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white">
        {t("skipToContent")}
      </a>
      <Header />
      <main id="main" className="flex-1">{children}</main>
      <Footer />
      <ConsentBanner />
    </div>
  );
}
