"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Home, School, HeartHandshake } from "lucide-react";
import { selectAudiencePath, useAudiencePath } from "../nav/HeaderCtas";
import type { AudiencePath } from "@/lib/marketing/analytics";

/**
 * The audience router — the ONE "who is this for" band (D01 §1 "Homepage").
 *
 * It sits directly after band 2 (the free assessment, explained) and links
 * out; D01 does not count it among the seven content bands because it routes
 * rather than explains, which is why its test id is `home-audience-router`
 * and not `home-band-*`. The former FamilyContextCards duplicate is retired.
 *
 * Each route states a JOB TO BE DONE in the visitor's own words, not an
 * organisation type. "Schools and institutions" alone tells a superintendent
 * nothing about whether this page is for them; the job does.
 *
 * Selecting a route is a real state change, not just navigation: it re-weights
 * the header CTA and the final CTA band (GTM: never three equally dominant
 * CTAs). Clicking the card both selects and navigates — selection first, so the
 * chrome is already correct if the visitor comes back.
 */

const ROUTES: { id: AudiencePath; href: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "family", href: "/families/iep-neurodiverse", Icon: Home },
  { id: "institution", href: "/institutions/schools-districts", Icon: School },
  { id: "partner", href: "/partners/foundations", Icon: HeartHandshake },
];

export function AudienceSection() {
  const t = useTranslations("marketing.home.audience");
  const router = useRouter();
  const selected = useAudiencePath();

  return (
    <section data-testid="home-audience-router" className="@container bg-surface">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <div className="mx-auto mb-9 max-w-[640px] text-center">
          <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">
            {t("eyebrow")}
          </p>
          <h2 className="mt-2.5 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
        </div>

        <ul className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-5">
          {ROUTES.map(({ id, href, Icon }) => {
            const isSelected = selected === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    selectAudiencePath(id);
                    router.push(href);
                  }}
                  className={`hit-target h-full w-full rounded-card p-6 text-start transition duration-fast ease-out ${
                    isSelected
                      ? "border-2 border-primary bg-card-selected shadow-selected"
                      : "border border-subtle bg-card shadow-sm hover:-translate-y-0.5 hover:shadow-lg"
                  }`}
                >
                  <Icon className="size-6 text-primary" aria-hidden />
                  <span className="mt-2.5 block font-heading text-[19px] font-semibold text-ink">
                    {t(`routes.${id}.title`)}
                  </span>
                  <span className="mt-1.5 block font-body text-sm leading-relaxed text-muted">
                    {t(`routes.${id}.job`)}
                  </span>
                  <span className="mt-3 block font-body text-[13px] font-extrabold text-primary">
                    {t(`routes.${id}.cta`)} →
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
