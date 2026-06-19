import * as React from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/marketing/PageHero";

interface Tier {
  name: string;
  for: string;
  price: string;
  per: string;
  features: string[];
  cta: string;
  featured: boolean;
}

export default async function PricingPage() {
  const t = await getTranslations("marketing.pricing");
  const tiers = t.raw("tiers") as Tier[];

  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("sub")} sub={t("body")} />
      <div className="mx-auto max-w-[1080px] px-6 pb-16 pt-2">
        <div className="grid items-start gap-[22px] md:grid-cols-3">
          {tiers.map((tier) => {
            const href = tier.price === "Custom" ? "/contact" : "/signup";
            return (
              <div
                key={tier.name}
                className={`rounded-[24px] bg-white p-8 ${
                  tier.featured
                    ? "border-2 border-primary shadow-[0_18px_40px_rgba(124,58,237,0.14)]"
                    : "border border-[#EFEAF8] shadow-card"
                }`}
              >
                {tier.featured && (
                  <span className="mb-3 inline-block rounded-pill bg-primary px-3 py-1 text-[11px] font-extrabold uppercase text-white">
                    {t("popular")}
                  </span>
                )}
                <div className="font-heading text-[22px] font-bold text-[#1C1733]">{tier.name}</div>
                <div className="mb-3.5 text-sm text-[#8A82A0]">{tier.for}</div>
                <div className="font-heading text-[38px] font-bold text-[#1C1733]">
                  {tier.price}
                  <span className="text-base font-semibold text-[#8A82A0]">{tier.per}</span>
                </div>
                <div className="my-5 h-px bg-[#EFEAF8]" />
                <ul className="mb-6 flex flex-col gap-2.5">
                  {tier.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-[14.5px] text-[#3A3553]">
                      <Check className="mt-0.5 size-[18px] shrink-0 text-emerald-500" strokeWidth={2.4} aria-hidden />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href={href}
                  className={`block rounded-input py-3.5 text-center font-heading text-[15px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
                    tier.featured
                      ? "bg-gradient-primary text-white shadow-purple"
                      : "border-[1.5px] border-[#E4DDF4] bg-white text-primary"
                  }`}
                >
                  {tier.cta}
                </Link>
              </div>
            );
          })}
        </div>
        <p className="mt-7 text-center text-sm text-[#A8A2BC]">{t("disclaimer")}</p>
      </div>
    </>
  );
}
