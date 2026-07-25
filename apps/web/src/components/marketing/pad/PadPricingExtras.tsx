"use client";

/**
 * Client add-ons for the (otherwise server-rendered) pricing section:
 *   - a viewport tracker that fires `pricing_section_viewed` once;
 *   - the primary CTA + optional deposit link (variant-aware);
 *   - the school-inquiry link with its analytics event.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AIVO_PAD_CONFIG } from "@/lib/aivo-pad";
import { trackPadEvent } from "@/lib/pad-analytics";
import { PadPrimaryCta, PadReserveLink } from "./PadReserveCta";

export function PadPricingViewTracker() {
  const ref = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    const el = ref.current?.closest("section");
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          trackPadEvent({ event: "pricing_section_viewed" });
          io.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <span ref={ref} aria-hidden className="hidden" />;
}

export function PadPricingCtas() {
  const t = useTranslations("marketing.aivoPad");
  return (
    <div>
      <PadPrimaryCta placement="pricing" className="px-[30px] py-3.5 text-base">
        {t("common.cta")}
      </PadPrimaryCta>
      {AIVO_PAD_CONFIG.depositEnabled && (
        <div className="mt-3.5">
          <PadReserveLink placement="deposit_link" deposit className="text-[14.5px] font-extrabold text-primary hover:underline">
            {t("pricingSection.depositLink", { amount: `$${AIVO_PAD_CONFIG.minDeposit}` })}
          </PadReserveLink>
        </div>
      )}
    </div>
  );
}

export function PadSchoolInquiryLink({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <Link href="/contact" className={className} onClick={() => trackPadEvent({ event: "school_inquiry_clicked" })}>
      {children}
    </Link>
  );
}

export function PadFinalCtaButtons() {
  const t = useTranslations("marketing.aivoPad");
  return (
    <div className="flex flex-wrap items-center justify-center gap-[18px]">
      <PadReserveLink
        placement="final"
        className="rounded-pill bg-white px-8 py-4 font-heading text-lg font-semibold text-primary transition hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
      >
        {t("common.cta")}
      </PadReserveLink>
      <PadSchoolInquiryLink className="rounded-pill border-[1.5px] border-white/40 px-7 py-[15px] font-heading text-[17px] font-semibold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
        {t("finalCta.talk")}
      </PadSchoolInquiryLink>
    </div>
  );
}
