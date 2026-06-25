import * as React from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CheckCircle2, ExternalLink } from "lucide-react";
import { Container } from "@/components/ui";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { localizedAlternates } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("help.status");
  return { title: t("title"), description: t("description"), alternates: await localizedAlternates("/status") };
}

const COMPONENTS = ["app", "tutors", "billing", "auth", "comms"] as const;

export default async function StatusPage() {
  const t = await getTranslations("help.status");
  const tc = await getTranslations("help.common");
  // The authoritative status feed is status-page-svc; when configured externally,
  // the homepage/footer link points there. This in-app page is the fallback view.
  const externalStatus = process.env.NEXT_PUBLIC_STATUS_URL;

  return (
    <Container className="py-8">
      <Breadcrumbs items={[{ name: tc("helpHome"), href: "/" }, { name: t("title") }]} />
      <h1 className="mt-4 font-heading text-[28px] font-bold text-[#1C1733]">{t("title")}</h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[#5B5470]">{t("description")}</p>

      <div className="mt-6 flex items-center gap-2 rounded-[14px] border border-[#D6F0E2] bg-[#F1FBF6] px-5 py-4 text-[15px] font-bold text-[#15803D]">
        <CheckCircle2 className="size-5" aria-hidden /> {t("allOperational")}
      </div>

      <ul className="mt-5 flex flex-col gap-2.5">
        {COMPONENTS.map((c) => (
          <li key={c} className="flex items-center justify-between rounded-[12px] border border-[#EFEAF8] bg-white px-5 py-3.5">
            <span className="text-[15px] font-semibold text-[#1C1733]">{t(`components.${c}`)}</span>
            <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#15803D]"><CheckCircle2 className="size-4" aria-hidden /> {t("operational")}</span>
          </li>
        ))}
      </ul>

      {externalStatus ? (
        <a href={externalStatus} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-1.5 text-[14px] font-bold text-primary hover:underline">
          {t("viewFull")} <ExternalLink className="size-4" aria-hidden />
        </a>
      ) : null}
    </Container>
  );
}
