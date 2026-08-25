import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { Cta } from "@/components/marketing/primitives/Cta";
import { flag } from "@/lib/marketing/flags";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("pilots", "/institutions/pilots");

/**
 * Paid pilots — readiness pilot and outcomes pilot, success criteria first.
 * Price lines obey `pricing.pilot.state`: `public` renders approved ranges,
 * `gated` (the default) says pricing is shared in discovery, `hidden` says
 * nothing at all. No range is ever typed into markup.
 */
async function PilotTypes() {
  const t = await getTranslations("marketing.gtm.pilots");
  const pilotPricing = flag("pricing.pilot.state");
  const types = t.raw("types") as { title: string; body: string; points: string[] }[];

  return (
    <section className="@container bg-surface">
      <div className="mx-auto max-w-marketing-page px-6 py-section-y-sub">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-5">
          {types.map((type) => (
            <div key={type.title} className="flex flex-col rounded-card border border-subtle bg-card p-7 shadow-card">
              <h3 className="font-heading text-lg font-bold text-ink">{type.title}</h3>
              <p className="mt-2 font-body text-sm leading-relaxed text-muted-strong">{type.body}</p>
              <ul className="mt-4 flex-1 space-y-2">
                {type.points.map((point) => (
                  <li key={point} className="flex items-start gap-2 font-body text-sm text-muted-strong">
                    <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-pill bg-primary" />
                    {point}
                  </li>
                ))}
              </ul>
              <div className="mt-6">
                <Cta href="/institutions/discovery" variant="secondary" className="w-full">
                  {t("scopeCta", { type: type.title })}
                </Cta>
              </div>
            </div>
          ))}
        </div>
        {pilotPricing === "gated" ? (
          <p className="mt-6 text-center font-body text-[13px] text-muted">{t("pricingGatedNote")}</p>
        ) : null}
      </div>
    </section>
  );
}

export default function PilotsPage() {
  return (
    <GtmSubPage ns="pilots" path="/institutions/pilots" audience="institution" surface="dark" glow="cyan">
      <PilotTypes />
    </GtmSubPage>
  );
}
