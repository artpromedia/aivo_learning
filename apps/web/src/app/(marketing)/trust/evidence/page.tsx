import { PilotSummary } from "@/components/public-site/Experiences";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { TrustStatement } from "@/components/public-site/TrustStatement";
import Pilot from "@/components/gate3/Pilot";
import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";
import { STATUS_CHIP_OVERRIDES } from "@/components/marketing/inner/sharedOverrides";
import { EvidenceChip, type EvidenceLevel } from "@/components/marketing/primitives/StatusChip";

const STATUS_OVERRIDES =
  STATUS_CHIP_OVERRIDES;

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("trustEvidence", "/trust/evidence");

/**
 * Evidence & outcomes — the five-level model, each area labeled with the level
 * its evidence actually supports. Causal claims are absent until an independent
 * evaluation exists; unmeasured areas say "Not yet measured" rather than
 * rendering an invented figure (§8 honesty strings, §11 claims policy).
 */
// Four catalogues translated the capability identifier itself. Keep their
// titles and descriptions, and pass the stable key to the localized chip.
const translatedCapability = new Set(["القدرة", "功能", "क्षमता", "recurso"]);

async function EvidenceRows({ publicView = false }: { publicView?: boolean }) {
  const t = await getTranslations("marketing.gtm.trustEvidence");
  const areas = t.raw("areas") as { title: string; body: string; level: EvidenceLevel }[];
  const levels = t.raw("model") as { title: string; body: string }[];

  return (
    <>
      <section className={`@container bg-surface ${STATUS_OVERRIDES}`}>
        <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
          <h2 className="font-heading text-section-h2-sub font-bold text-ink">{t("modelTitle")}</h2>
          <p className="mt-3 max-w-[640px] font-body text-base leading-relaxed text-muted-strong">
            {t("modelBody")}
          </p>
          <ol className="mt-6 space-y-2.5">
            {levels.map((level, i) => (
              <li key={level.title} className="flex gap-3.5 rounded-card border border-default bg-card p-4">
                <span
                  aria-hidden
                  className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface font-body text-sm font-bold text-action"
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-body text-sm font-extrabold text-ink">{level.title}</h3>
                  <p className="mt-0.5 font-body text-sm leading-relaxed text-muted-strong">{level.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className={`@container bg-canvas ${STATUS_OVERRIDES}`}>
        <div className="mx-auto max-w-marketing-narrow px-6 py-section-y-sub">
          <h2 className="font-heading text-section-h2-sub font-bold text-ink">{t("areasTitle")}</h2>
          <div className="mt-6 space-y-3">
            {areas.map((area) => (
              <div
                key={area.title}
                className="flex flex-wrap items-start justify-between gap-3 rounded-card border border-default bg-card p-5"
              >
                <div className="min-w-0 max-w-[520px]">
                  <h3 className="font-body text-base font-extrabold text-ink">{area.title}</h3>
                  <p className="mt-1.5 font-body text-sm leading-relaxed text-muted-strong">{area.body}</p>
                </div>
                <EvidenceChip level={publicView && translatedCapability.has(area.level) ? "capability" : area.level} />
              </div>
            ))}
          </div>
          <p className="mt-6 font-body text-sm font-bold text-muted-strong">{t("honestyNote")}</p>
        </div>
      </section>
    </>
  );
}

export default async function TrustEvidencePage() {
  if (oneProductPublicSiteEnabled()) {
    return (
      <TrustStatement page="evidence">
        <PilotSummary locale={await getLocale()} />
        <EvidenceRows publicView />
      </TrustStatement>
    );
  }
  return (
    <InnerPage ns="trustEvidence" path="/trust/evidence" audience="trust" surface="dark">
      <Pilot locale={await getLocale()} evidenceOnly />
      <EvidenceRows />
    </InnerPage>
  );
}
