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
      <Container className="py-12 sm:py-16">
        <div className="mx-auto max-w-md rounded-card border border-default bg-card p-6 text-center sm:p-8">
          <div className="mx-auto mb-5 flex size-12 items-center justify-center rounded-sm bg-surface-hover"><Lock className="size-6 text-primary" aria-hidden /></div>
          <h1 className="font-heading text-2xl font-bold text-ink">{t("authTitle")}</h1>
          <p className="mt-2 text-base leading-relaxed text-muted">{t("authBody")}</p>
          <a href={SIGNIN_URL} className="mt-6 inline-flex min-h-[44px] items-center rounded-pill bg-action px-5 py-2.5 text-sm font-semibold text-action-fg transition hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{tc("signIn")}</a>
        </div>
      </Container>
    );
  }

  const result = await getOwnSupportRequest(requestId, session.email);
  if (result === undefined) notFound();

  // Cross-user access is denied (you can only view your own requests).
  if (result === "forbidden") {
    return (
      <Container className="py-12 sm:py-16">
        <div className="mx-auto max-w-md rounded-card border border-[var(--admin-status-danger-fg)]/40 bg-[var(--admin-status-danger-bg)] p-6 text-center sm:p-8">
          <div className="mx-auto mb-5 flex size-12 items-center justify-center rounded-sm bg-canvas"><Lock className="size-6 text-[var(--admin-status-danger-fg)]" aria-hidden /></div>
          <h1 className="font-heading text-2xl font-bold text-ink">{t("forbiddenTitle")}</h1>
          <p className="mt-2 text-base leading-relaxed text-muted">{t("forbiddenBody")}</p>
          <Link href="/contact" className="mt-6 inline-flex min-h-[44px] items-center rounded-pill bg-action px-5 py-2.5 text-sm font-semibold text-action-fg transition hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{tc("contactSupport")}</Link>
        </div>
      </Container>
    );
  }

  const statusDone = result.status === "ticket_created";

  return (
    <Container className="py-8">
      <Breadcrumbs items={[{ name: tc("helpHome"), href: "/" }, { name: tc("contactSupport"), href: "/contact" }, { name: requestId }]} />
      <div className="mx-auto mt-6 max-w-2xl">
        <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
        <div className="mt-5 rounded-card border border-default bg-card p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <span className="font-mono text-base font-bold text-ink">{result.requestId}</span>
            <span className={`inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-sm font-bold ${statusDone ? "bg-[var(--status-ok-bg)] text-[var(--status-ok-fg)]" : "bg-[var(--status-warn-bg)] text-[var(--status-warn-fg)]"}`}>
              {statusDone ? <CheckCircle2 className="size-4" aria-hidden /> : <Clock className="size-4" aria-hidden />}
              {statusDone ? t("statusTicket") : t("statusReceived")}
            </span>
          </div>
          <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="font-bold text-muted">{t("subject")}</dt><dd className="text-ink">{result.subject}</dd></div>
            <div><dt className="font-bold text-muted">{t("submitted")}</dt><dd className="text-ink">{formatDate(result.createdAt)}</dd></div>
            <div className="sm:col-span-2"><dt className="font-bold text-muted">{t("message")}</dt><dd className="whitespace-pre-wrap text-ink-2">{result.description}</dd></div>
          </dl>
          {result.attachments && result.attachments.length > 0 ? (
            <div className="mt-5 border-t border-default pt-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-muted">
                <Paperclip className="size-4" aria-hidden /> {t("attachmentsTitle")}
              </h2>
              <ul className="mt-2 flex flex-col gap-2">
                {result.attachments.map((a) => (
                  <li key={a.id} className="flex items-center gap-2 text-sm">
                    {/* Download rides the authenticated streaming endpoint —
                        this page already proved session ownership. */}
                    <a
                      href={`/api/support/attachments/${encodeURIComponent(a.id)}/download`}
                      className="min-w-0 flex-1 truncate font-semibold text-primary hover:underline"
                    >
                      {a.name}
                    </a>
                    <span className="text-muted">{a.size >= 1024 * 1024 ? `${(a.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(a.size / 1024))} KB`}</span>
                    {a.scanStatus === "clean" ? (
                      <span className="inline-flex items-center gap-1 rounded-pill bg-[var(--status-ok-bg)] px-2 py-0.5 text-xs font-bold text-[var(--status-ok-fg)]">
                        <ShieldCheck className="size-3" aria-hidden /> {t("scanClean")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-pill bg-[var(--status-warn-bg)] px-2 py-0.5 text-xs font-bold text-[var(--status-warn-fg)]">
                        <ShieldAlert className="size-3" aria-hidden /> {t("scanUnscanned")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        <p className="mt-4 text-sm text-muted">{t("note")}</p>
      </div>
    </Container>
  );
}
