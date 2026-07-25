"use client";

/**
 * AIVO Pad thank-you (AivoPadThankYou.dc.html): waitlist confirmation or
 * deposit receipt, read from the sessionStorage handoff written by the reserve
 * flow (never from the URL — no PII in query strings). A direct visit with no
 * record gets a friendly empty state inviting the visitor to join.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AIVO_PAD_VARIANTS, padVariantById } from "@/lib/aivo-pad";

interface HandoffEntry {
  type: "waitlist" | "deposit";
  /** Deposit charge state — only "held" is a settled payment; redirect/STK
   *  charges arrive "pending" until their webhook confirms. */
  status?: "held" | "pending" | "failed";
  email: string;
  color: string;
  first: string;
  amount?: number;
  resId?: string;
  gateway?: string;
}

const pillBtn =
  "rounded-pill px-6 py-[13px] font-heading text-[15.5px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";
const outlineBtn = `${pillBtn} border-[1.5px] border-[#E4DDF4] bg-white text-[#1C1733] hover:border-[#C4B5FD] hover:text-primary`;
const gradientBtn = `${pillBtn} bg-gradient-primary text-white shadow-purple`;

export function PadThankYou() {
  const t = useTranslations("marketing.aivoPad.thankYou");
  const [entry, setEntry] = React.useState<HandoffEntry | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const [ack, setAck] = React.useState("");
  const ackTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    try {
      setEntry(JSON.parse(sessionStorage.getItem("aivoPadWaitlist") || "null") as HandoffEntry | null);
    } catch {
      setEntry(null);
    }
    setLoaded(true);
  }, []);

  if (!loaded) return <div className="min-h-[50vh]" aria-hidden />;

  if (!entry) {
    return (
      <div className="mx-auto max-w-[680px] px-6 pb-[90px] pt-14">
        <div className="rounded-[30px] border border-[#EFEAF8] bg-white px-[46px] py-11 text-center shadow-[0_18px_48px_rgba(60,40,110,0.08)]">
          <span aria-hidden className="mb-5 inline-flex size-[74px] items-center justify-center rounded-full bg-[#F3EEFE]">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#7C3AED" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 6 12 13 2 6" />
              <rect x="2" y="4" width="20" height="16" rx="2" />
            </svg>
          </span>
          <h1 className="mb-3 font-heading text-[34px] font-bold text-[#1C1733]">{t("empty.title")}</h1>
          <p className="mx-auto mb-[26px] max-w-[440px] text-base leading-relaxed text-[#5B5470]">{t("empty.body")}</p>
          <div className="flex flex-wrap justify-center gap-[13px]">
            <Link href="/aivo-pad/reserve" className={gradientBtn}>{t("empty.join")}</Link>
            <Link href="/aivo-pad" className={outlineBtn}>{t("empty.explore")}</Link>
          </div>
        </div>
      </div>
    );
  }

  const variant = padVariantById(entry.color) ?? AIVO_PAD_VARIANTS[0];
  const isDeposit = entry.type === "deposit";
  // Older handoffs carried no status; they were only written on settled
  // sandbox charges, so absence means held.
  const depositHeld = isDeposit && (entry.status ?? "held") === "held";
  const title = isDeposit
    ? entry.first
      ? t("depositTitleNamed", { first: entry.first })
      : t("depositTitle")
    : entry.first
      ? t("waitlistTitleNamed", { first: entry.first })
      : t("waitlistTitle");

  const share = () => {
    const done = () => {
      setAck(t("actions.shareCopied"));
      if (ackTimer.current) clearTimeout(ackTimer.current);
      ackTimer.current = setTimeout(() => setAck(""), 1700);
    };
    const url = `${window.location.origin}/aivo-pad`;
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(done, done);
    else done();
  };

  return (
    <div className="mx-auto max-w-[680px] px-6 pb-[90px] pt-14">
      {ack && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[90] -translate-x-1/2 rounded-xl bg-[#1C1733] px-5 py-3 text-sm font-bold text-white shadow-[0_14px_34px_rgba(0,0,0,0.22)]">
          {ack}
        </div>
      )}
      <div className="rounded-[30px] border border-[#EFEAF8] bg-white px-[46px] py-11 text-center shadow-[0_18px_48px_rgba(60,40,110,0.08)]">
        <span aria-hidden className="mb-5 inline-flex size-[74px] items-center justify-center rounded-full bg-[#ECFDF5]">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </span>
        <h1 className="mb-3 font-heading text-[38px] font-bold text-[#1C1733]">{title}</h1>
        <p className="mx-auto mb-6 max-w-[500px] text-[16.5px] leading-[1.65] text-[#5B5470]">
          {depositHeld && <>{t("depositLead")} </>}
          {t.rich("body", {
            email: entry.email,
            color: variant.name,
            e: (chunks) => <b className="text-[#1C1733]">{chunks}</b>,
            c: (chunks) => <b className="text-primary">{chunks}</b>,
          })}
        </p>

        {isDeposit && (
          <div className="mb-[22px] rounded-[20px] border-[1.5px] border-[#E0D6F7] bg-[#F8F5FE] px-6 py-5 text-left">
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="font-heading text-base font-semibold text-[#1C1733]">{t("receipt.title")}</span>
              {depositHeld ? (
                <span className="rounded-pill bg-[#ECFDF5] px-3 py-1 text-[11px] font-extrabold text-[#047857]">{t("receipt.heldChip")}</span>
              ) : (
                <span className="rounded-pill bg-[#FFFBEB] px-3 py-1 text-[11px] font-extrabold text-[#92400E]">{t("receipt.pendingChip")}</span>
              )}
            </div>
            <div className="flex flex-col gap-[9px] text-sm">
              <div className="flex justify-between gap-3.5"><span className="font-bold text-[#8A82A0]">{t("receipt.resId")}</span><span className="font-extrabold text-[#1C1733]">{entry.resId}</span></div>
              <div className="flex justify-between gap-3.5"><span className="font-bold text-[#8A82A0]">{t("receipt.amount")}</span><span className="font-heading text-lg font-bold text-primary">${entry.amount}</span></div>
              <div className="flex justify-between gap-3.5"><span className="font-bold text-[#8A82A0]">{t("receipt.gateway")}</span><span className="font-extrabold text-[#1C1733]">{entry.gateway}</span></div>
            </div>
            <div className="mt-3 text-[12.5px] leading-normal text-[#8A82A0]">
              {depositHeld ? t("receipt.note") : t("receipt.pendingNote")}
            </div>
          </div>
        )}

        <div className="mb-[26px] rounded-[20px] border border-[#EFEAF8] bg-[#FBFAFE] p-4">
          <div
            role="img"
            aria-label={`AIVO Pad — ${variant.name}`}
            className="h-[210px] w-full bg-contain bg-center bg-no-repeat"
            style={{ backgroundImage: `url("${variant.images.hero}")` }}
          />
          <div className="mt-1 flex items-center justify-center gap-2.5">
            <span aria-hidden className="inline-block size-[18px] rounded-full border-2 border-white" style={{ background: variant.swatch, boxShadow: "0 0 0 1.5px #E4DDF4" }} />
            <span className="text-[14.5px] font-extrabold text-[#1C1733]">AIVO Pad · {variant.name}</span>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap justify-center gap-[13px]">
          {isDeposit && (
            <Link href="/parent/settings?tab=billing" className={gradientBtn}>{t("actions.viewBilling")}</Link>
          )}
          <Link href={`/aivo-pad/reserve?color=${variant.id}`} className={isDeposit ? outlineBtn : gradientBtn}>
            {t("actions.updateColor")}
          </Link>
          <button type="button" onClick={share} className={outlineBtn}>
            {t("actions.share")}
          </button>
        </div>

        {!isDeposit && (
          <div className="mb-[18px] rounded-2xl border border-[#E4DDF4] bg-[#F3EEFE] px-[18px] py-3.5 text-sm font-semibold text-[#4B4663]">
            {t("upsell.text")}{" "}
            <Link href={`/aivo-pad/reserve?color=${variant.id}&plan=deposit`} className="font-extrabold text-primary hover:underline">
              {t("upsell.cta")}
            </Link>
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-[22px] text-[14.5px] font-extrabold">
          <Link href="/aivo-pad" className="text-primary hover:underline">{t("actions.return")}</Link>
          <Link href="/contact" className="text-[#5B5470] hover:text-primary">{t("actions.contact")}</Link>
        </div>
      </div>
      <div className="mt-[18px] text-center text-[13px] text-[#A8A2BC]">
        {t("footNote")}{" "}
        <Link href="/privacy" className="font-bold text-[#8A82A0] hover:text-primary">{t("privacyLink")}</Link>
      </div>
    </div>
  );
}
