import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { Container } from "@/components/ui";

export const metadata: Metadata = {
  title: "Request received",
  robots: { index: false, follow: false },
};

export default async function ContactSuccessPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const t = await getTranslations("help.contactSuccess");

  return (
    <Container className="py-16">
      <div className="mx-auto max-w-xl text-center">
        <div className="mx-auto mb-5 flex size-16 items-center justify-center rounded-full bg-[#E9FBF1]">
          <CheckCircle2 className="size-9 text-[#15803D]" aria-hidden />
        </div>
        <h1 className="font-heading text-[30px] font-bold text-[#1C1733]">{t("title")}</h1>
        <p className="mx-auto mt-3 max-w-md text-[16px] leading-relaxed text-[#5B5470]">{t("body")}</p>

        {id ? (
          <div className="mx-auto mt-6 inline-flex flex-col items-center rounded-[16px] border border-[#EFEAF8] bg-[#FBFAFE] px-6 py-4">
            <span className="text-[13px] font-bold uppercase tracking-wide text-[#8A82A0]">{t("requestId")}</span>
            <span className="mt-1 font-mono text-lg font-bold text-[#1C1733]">{id}</span>
          </div>
        ) : null}

        <p className="mt-6 text-[14px] text-[#5B5470]">{t("emailNote")}</p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className="rounded-pill bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-white shadow-purple">{t("backHome")}</Link>
          {id ? <Link href={`/requests/${encodeURIComponent(id)}`} className="inline-flex items-center gap-1.5 rounded-pill border border-[#E6E0F4] px-5 py-2.5 text-sm font-bold text-[#3A3553] hover:border-primary hover:text-primary">{t("viewStatus")} <ArrowRight className="size-4" aria-hidden /></Link> : null}
        </div>
      </div>
    </Container>
  );
}
