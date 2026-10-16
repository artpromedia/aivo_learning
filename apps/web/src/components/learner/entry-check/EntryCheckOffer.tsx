"use client";
/**
 * D01 entry-check offer (design handoff §15/§16, brief P2b). Shown on the
 * learner music (Cadence) tutor start surface when the domain summary says
 * a check is available — Start offers the session and routes to the runner;
 * "Not now" dismisses without creating anything. Read-only on adults.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { offerEntryCheck } from "@/lib/api/entry-check";

export function EntryCheckOffer({ learnerId, domain }: { learnerId: string; domain: string }) {
  const t = useTranslations("entryCheck");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <section data-testid="entry-check-offer" className="rounded-card border p-4" style={{ borderColor: "var(--learner-warm-divider, #EDE7DF)", background: "var(--learner-warm-card, #FFF)" }}>
      <h3 className="font-heading text-lg font-semibold">{t("title", { domain })}</h3>
      <p className="mt-1 text-sm" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>{t("body")}</p>
      <p className="text-xs" style={{ color: "var(--learner-warm-ink-faint, #9B8F7E)" }}>{t("sub")}</p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={busy}
          data-testid="entry-check-start"
          className="inline-flex min-h-11 items-center rounded-pill px-5 text-sm font-extrabold text-white"
          style={{ background: "var(--aivo-primary, #7C3AED)" }}
          onClick={async () => {
            setBusy(true);
            const r = await offerEntryCheck(learnerId, domain);
            setBusy(false);
            if (r.status === "success" && r.data?.session) {
              router.push(`/learner/entry-check/${r.data.session.id}`);
            } else if (r.status === "success" && r.data?.status === "unavailable") {
              setErr(t("unavailable"));
            } else setErr(t("unavailable"));
          }}
        >
          {t("start")}
        </button>
        <button
          type="button"
          className="inline-flex min-h-11 items-center rounded-pill bg-white px-4 text-sm font-extrabold"
          style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)", color: "var(--learner-warm-ink-soft, #6B6459)" }}
          onClick={() => setDismissed(true)}
        >
          {t("notNow")}
        </button>
      </div>
      {err ? <p role="alert" className="mt-2 text-sm">{err}</p> : null}
    </section>
  );
}

/** Read-only offer status for adult surfaces — never offers a start. */
export function EntryCheckOfferStatus({ available, status }: { available: boolean; status: string | null }) {
  const t = useTranslations("entryCheck.adult");
  if (!available) return null;
  return (
    <p data-testid="entry-check-offer-status" className="text-xs font-semibold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
      {status ? t(`status.${status}`) : t("offerPending")}
    </p>
  );
}
