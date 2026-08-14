import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Lock, CheckCircle2, Clock, Paperclip, ShieldCheck, ShieldAlert } from "lucide-react";
import { Container } from "@/components/ui";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { getSession } from "@/lib/auth";
import { getOwnSupportRequest } from "@/lib/support";
import { SIGNIN_URL } from "@/lib/site";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Request status", robots: { index: false, follow: false } };

export default async function RequestStatusPage({ params }: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await params;
  const t = await getTranslations("help.requestStatus");
  const tc = await getTranslations("help.common");
  const session = await getSession();

  // Authentication required to view a request's status.
  if (!session) {
    return (
      <Container className="py-16">
        <div className="mx-auto max-w-md text-center">
          <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-full bg-[#F3EEFE]"><Lock className="size-7 text-primary" aria-hidden /></div>
          <h1 className="font-heading text-[26px] font-bold text-[#1C1733]">{t("authTitle")}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-[#5B5470]">{t("authBody")}</p>
          <a href={SIGNIN_URL} className="mt-6 inline-block rounded-pill bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-white shadow-purple">{tc("signIn")}</a>
        </div>
      </Container>
    );
  }

  const result = await getOwnSupportRequest(requestId, session.email);
  if (result === undefined) notFound();

  // Cross-user access is denied (you can only view your own requests).
  if (result === "forbidden") {
    return (
      <Container className="py-16">
        <div className="mx-auto max-w-md text-center">
          <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-full bg-[#FEF2F2]"><Lock className="size-7 text-error" aria-hidden /></div>
          <h1 className="font-heading text-[26px] font-bold text-[#1C1733]">{t("forbiddenTitle")}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-[#5B5470]">{t("forbiddenBody")}</p>
          <Link href="/contact" className="mt-6 inline-block rounded-pill bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-white shadow-purple">{tc("contactSupport")}</Link>
        </div>
      </Container>
    );
  }

  const statusDone = result.status === "ticket_created";

  return (
    <Container className="py-8">
      <Breadcrumbs items={[{ name: tc("helpHome"), href: "/" }, { name: tc("contactSupport"), href: "/contact" }, { name: requestId }]} />
      <div className="mx-auto mt-6 max-w-2xl">
        <h1 className="font-heading text-[28px] font-bold text-[#1C1733]">{t("title")}</h1>
        <div className="mt-5 rounded-[16px] border border-[#EFEAF8] bg-white p-6 shadow-card">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[15px] font-bold text-[#1C1733]">{result.requestId}</span>
            <span className={`inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-[13px] font-bold ${statusDone ? "bg-[#E9FBF1] text-[#15803D]" : "bg-[#FFF8EE] text-[#B45309]"}`}>
              {statusDone ? <CheckCircle2 className="size-4" aria-hidden /> : <Clock className="size-4" aria-hidden />}
              {statusDone ? t("statusTicket") : t("statusReceived")}
            </span>
          </div>
          <dl className="mt-5 grid gap-3 text-[14px] sm:grid-cols-2">
            <div><dt className="font-bold text-[#6B6485]">{t("subject")}</dt><dd className="text-[#1C1733]">{result.subject}</dd></div>
            <div><dt className="font-bold text-[#6B6485]">{t("submitted")}</dt><dd className="text-[#1C1733]">{formatDate(result.createdAt)}</dd></div>
            <div className="sm:col-span-2"><dt className="font-bold text-[#6B6485]">{t("message")}</dt><dd className="whitespace-pre-wrap text-[#3A3553]">{result.description}</dd></div>
          </dl>
          {result.attachments && result.attachments.length > 0 ? (
            <div className="mt-5 border-t border-[#EFEAF8] pt-4">
              <h2 className="flex items-center gap-2 text-[14px] font-bold text-[#6B6485]">
                <Paperclip className="size-4" aria-hidden /> {t("attachmentsTitle")}
              </h2>
              <ul className="mt-2 flex flex-col gap-2">
                {result.attachments.map((a) => (
                  <li key={a.id} className="flex items-center gap-2 text-[13.5px]">
                    {/* Download rides the authenticated streaming endpoint —
                        this page already proved session ownership. */}
                    <a
                      href={`/api/support/attachments/${encodeURIComponent(a.id)}/download`}
                      className="min-w-0 flex-1 truncate font-semibold text-primary hover:underline"
                    >
                      {a.name}
                    </a>
                    <span className="text-[#6B6485]">{a.size >= 1024 * 1024 ? `${(a.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(a.size / 1024))} KB`}</span>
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
        </div>
        <p className="mt-4 text-[14px] text-[#5B5470]">{t("note")}</p>
      </div>
    </Container>
  );
}
