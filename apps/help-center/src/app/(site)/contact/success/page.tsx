import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { CheckCircle2, ArrowRight, Paperclip, ShieldCheck, ShieldAlert } from "lucide-react";
import { Container } from "@/components/ui";
import { openHcToken } from "@/lib/cookie-crypto";
import { getRequestForConfirmation, type AttachmentSummary } from "@/lib/support";

export const metadata: Metadata = {
  title: "Request received",
  robots: { index: false, follow: false },
};

const OWNER_COOKIE = "aivo_hc_request_owner";

function humanSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/**
 * Post-submit confirmation. The attachment list renders from the PERSISTED
 * record — never client memory — and only when the signed owner cookie the
 * submit route set matches the ?id in the URL (the requestId alone never
 * unlocks the record).
 */
export default async function ContactSuccessPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const t = await getTranslations("help.contactSuccess");

  let attachments: AttachmentSummary[] | null = null;
  if (id) {
    const token = (await cookies()).get(OWNER_COOKIE)?.value;
    const claims = await openHcToken<{ rid?: string }>(token, "hc-request-owner");
    if (claims?.rid === id) {
      const record = await getRequestForConfirmation(id);
      if (record) attachments = record.attachments ?? [];
    }
  }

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
            <span className="text-[13px] font-bold uppercase tracking-wide text-[#6B6485]">{t("requestId")}</span>
            <span className="mt-1 font-mono text-lg font-bold text-[#1C1733]">{id}</span>
          </div>
        ) : null}

        {attachments && attachments.length > 0 ? (
          <div className="mx-auto mt-6 max-w-md rounded-[16px] border border-[#EFEAF8] bg-white p-5 text-left">
            <h2 className="flex items-center gap-2 text-[14px] font-bold text-[#1C1733]">
              <Paperclip className="size-4 text-[#6B6485]" aria-hidden /> {t("attachedTitle")}
            </h2>
            <ul className="mt-3 flex flex-col gap-2">
              {attachments.map((a) => (
                <li key={a.id} className="flex items-center gap-2 text-[13.5px]">
                  <span className="min-w-0 flex-1 truncate font-semibold text-[#1C1733]">
                    {a.name} <span className="font-normal text-[#6B6485]">· {humanSize(a.size)}</span>
                  </span>
                  {a.scanStatus === "clean" ? (
                    <span className="inline-flex items-center gap-1 rounded-pill bg-[#E9FBF1] px-2 py-0.5 text-[11.5px] font-bold text-[#15803D]">
                      <ShieldCheck className="size-3" aria-hidden /> {t("scanClean")}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-pill bg-[#FFF8EE] px-2 py-0.5 text-[11.5px] font-bold text-[#B45309]">
                      <ShieldAlert className="size-3" aria-hidden /> {t("scanUnscanned")}
                    </span>
                  )}
                </li>
              ))}
            </ul>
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
