import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { CheckCircle2, ArrowRight, Paperclip, ShieldCheck, ShieldAlert, CircleHelp } from "lucide-react";
import { Container } from "@/components/ui";
import { openHcToken } from "@/lib/cookie-crypto";
import { getRequestForConfirmation } from "@/lib/support";
import { resolveRequestConfirmation } from "@/lib/request-confirmation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("help.requestStatus");
  return {
    title: t("title"),
    robots: { index: false, follow: false },
  };
}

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
 * unlocks the record). Anything short of a verified, persisted, owned record
 * renders a recovery state — never the success copy or the URL's id.
 */
export default async function ContactSuccessPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const t = await getTranslations("help.contactSuccess");

  const token = id ? (await cookies()).get(OWNER_COOKIE)?.value : undefined;
  const claims = id ? await openHcToken<{ rid?: string }>(token, "hc-request-owner") : null;
  const confirmation = await resolveRequestConfirmation(id, claims, getRequestForConfirmation);

  if (confirmation.kind !== "verified") {
    return (
      <Container className="py-12 sm:py-16">
        <div className="mx-auto max-w-xl rounded-lg border border-default bg-canvas p-6 text-center sm:p-8" data-confirmation={confirmation.kind}>
          <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-sm bg-[var(--status-warn-bg)]">
            <CircleHelp className="size-9 text-[var(--status-warn-fg)]" aria-hidden />
          </div>
          <h1 className="font-heading text-2xl font-bold text-ink">{t("unconfirmedTitle")}</h1>
          <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-muted">
            {confirmation.kind === "unavailable" ? t("unavailableBody") : t("unconfirmedBody")}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/contact" className="inline-flex min-h-[44px] items-center rounded-sm bg-action px-5 py-2.5 text-sm font-semibold text-action-fg transition hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("contactAgain")}</Link>
            <Link href="/" className="inline-flex min-h-[44px] items-center rounded-sm border border-default px-5 py-2.5 text-sm font-semibold text-ink-2 transition hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("backHome")}</Link>
          </div>
        </div>
      </Container>
    );
  }
  const { requestId, attachments } = confirmation;

  return (
    <Container className="py-12 sm:py-16">
      <div className="mx-auto max-w-xl rounded-lg border border-default bg-canvas p-6 text-center sm:p-8">
        <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-sm bg-[var(--status-ok-bg)]">
          <CheckCircle2 className="size-9 text-[var(--status-ok-fg)]" aria-hidden />
        </div>
        <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
        <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-muted">{t("body")}</p>

        <div className="mx-auto mt-6 inline-flex flex-col items-center rounded-md border border-default bg-surface px-6 py-4">
          <span className="text-xs font-semibold text-muted">{t("requestId")}</span>
          <span className="mt-1 font-mono text-lg font-bold text-ink">{requestId}</span>
        </div>

        {attachments.length > 0 ? (
          <div className="mx-auto mt-6 max-w-md rounded-md border border-default bg-surface p-5 text-left">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Paperclip className="size-4 text-muted" aria-hidden /> {t("attachedTitle")}
            </h2>
            <ul className="mt-3 flex flex-col gap-2">
              {attachments.map((a) => (
                <li key={a.id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate font-semibold text-ink">
                    {a.name} <span className="font-normal text-muted">· {humanSize(a.size)}</span>
                  </span>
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

        <p className="mt-6 text-sm text-muted">{t("emailNote")}</p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className="inline-flex min-h-[44px] items-center rounded-sm bg-action px-5 py-2.5 text-sm font-semibold text-action-fg transition hover:bg-action-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("backHome")}</Link>
          {requestId ? <Link href={`/requests/${encodeURIComponent(requestId)}`} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-default px-5 py-2.5 text-sm font-semibold text-ink-2 transition hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t("viewStatus")} <ArrowRight className="size-4" aria-hidden /></Link> : null}
        </div>
      </div>
    </Container>
  );
}
