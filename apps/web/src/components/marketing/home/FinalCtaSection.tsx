"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Cta } from "../primitives/Cta";
import { useAudiencePath } from "../nav/HeaderCtas";
import { appHostUrl } from "@/lib/marketing-links";

/**
 * Homepage section 8 — audience-aware final CTA.
 *
 * The GTM plan requires this band to change with the visitor's selected path.
 * A family that has spent the page reading about IEP support should not be
 * closed with "book a discovery call", and a superintendent should not be closed
 * with "start free for my learner".
 *
 * Client component because it reads the session-scoped audience selection.
 * The unselected copy is written to stand alone — most visitors never click an
 * audience card, so the default must be a real close, not a fallback.
 *
 * `appDownload` is a server-resolved slot (HomepageAppDownload): the verified
 * App Store / Google Play actions sit BELOW the CTA pair inside the band,
 * quieter than the conversion goal, and the slot is simply absent when no
 * store is live — the band never reads env or store configuration itself.
 */

type PathKey = "unselected" | "family" | "institution" | "partner";

const CTAS: Record<PathKey, { primaryKey: string; primaryHref: string; primaryExternal?: boolean; secondaryKey: string; secondaryHref: string; secondaryExternal?: boolean }> = {
  unselected: {
    primaryKey: "startFree",
    primaryHref: appHostUrl("/signup"),
    primaryExternal: true,
    secondaryKey: "bookDiscoveryCall",
    secondaryHref: "/institutions/discovery",
  },
  family: {
    primaryKey: "startFreeForMyLearner",
    primaryHref: appHostUrl("/signup"),
    primaryExternal: true,
    secondaryKey: "seeFamilyPricing",
    secondaryHref: "/families/pricing",
  },
  institution: {
    primaryKey: "bookDiscoveryCall",
    primaryHref: "/institutions/discovery",
    secondaryKey: "reviewPilotOptions",
    secondaryHref: "/institutions/pilots",
  },
  partner: {
    primaryKey: "explorePartnership",
    primaryHref: "/partners/foundations",
    secondaryKey: "bookDiscoveryCall",
    secondaryHref: "/institutions/discovery",
  },
};

export function FinalCtaSection({ appDownload }: { appDownload?: React.ReactNode }) {
  const t = useTranslations("marketing.home.finalCta");
  const tc = useTranslations("marketing.cta");
  const path = useAudiencePath() as PathKey;
  const config = CTAS[path];

  return (
    <section className="@container bg-card">
      <div className="mx-auto max-w-marketing-home px-6 pb-[clamp(56px,6cqw,88px)] pt-[clamp(40px,5cqw,72px)]">
        <div className="relative overflow-hidden rounded-[28px] bg-hero px-6 py-[clamp(32px,4cqw,56px)] text-center">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-20 start-[20%] size-[380px] rounded-full bg-hero-glow-violet blur-[60px]"
          />
          <div className="relative mx-auto max-w-[620px]">
            <h2 className="font-heading text-section-h2 font-bold text-ink-inverse">{t(`${path}.title`)}</h2>
            <p className="mt-3 font-body text-base leading-relaxed text-pretty text-glass-fg-muted">
              {t(`${path}.body`)}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Cta
                href={config.primaryHref}
                external={config.primaryExternal}
                variant="primary"
                surface="dark"
              >
                {tc(config.primaryKey)}
              </Cta>
              <Cta
                href={config.secondaryHref}
                external={config.secondaryExternal}
                variant="secondary"
                surface="dark"
              >
                {tc(config.secondaryKey)}
              </Cta>
            </div>
            {appDownload}
          </div>
        </div>
      </div>
    </section>
  );
}
