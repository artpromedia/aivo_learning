import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("discovery", "/institutions/discovery");

const DISCOVERY_EMAIL = "hello@aivolearning.com";

/**
 * Institutional discovery — a two-step conversation, entered by email until the
 * discovery form backend ships. The page renders the §10 field list as
 * "come prepared" substance (organization, learner population, challenge,
 * sponsor status, procurement timeline, integrations…) so the first call is a
 * working session, and it promises only what operations delivers today: a reply
 * within one business day. Submission never implies qualification.
 */
async function PrepareBand() {
  const t = await getTranslations("marketing.gtm.discovery");
  const step1 = t.raw("step1") as { title: string; fields: string[] };
  const step2 = t.raw("step2") as { title: string; fields: string[] };
  const subject = t("emailSubject");

  return (
    <section id="intake" className="@container scroll-mt-24 bg-surface">
      <div className="mx-auto max-w-marketing-page px-6 py-section-y-sub">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-5">
          {[step1, step2].map((step, i) => (
            <div key={step.title} className="rounded-card border border-subtle bg-card p-6 shadow-card">
              <p className="font-body text-[11px] font-extrabold uppercase tracking-[0.1em] text-primary">
                {t("stepLabel", { n: i + 1 })}
              </p>
              <h3 className="mt-1.5 font-body text-[15px] font-extrabold text-ink">{step.title}</h3>
              <ul className="mt-3 space-y-1.5">
                {step.fields.map((field) => (
                  <li key={field} className="flex items-start gap-2 font-body text-sm text-muted-strong">
                    <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-pill bg-primary" />
                    {field}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-8 rounded-card border border-subtle bg-card p-6 text-center shadow-card">
          <p className="font-body text-base font-bold text-ink">{t("bookTitle")}</p>
          <p className="mx-auto mt-1.5 max-w-[520px] font-body text-sm text-muted-strong">{t("bookBody")}</p>
          <a
            href={`mailto:${DISCOVERY_EMAIL}?subject=${encodeURIComponent(subject)}`}
            className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-pill bg-gradient-primary-br px-[26px] py-3.5 font-body text-base font-bold text-ink-inverse shadow-purple transition duration-fast ease-out hover:-translate-y-0.5 hover:shadow-purple-lg"
          >
            {t("bookCta")}
          </a>
          <p className="mt-3.5 font-body text-[13px] text-muted">{t("fallbackNote")}</p>
        </div>
      </div>
    </section>
  );
}

export default function DiscoveryPage() {
  return (
    <GtmSubPage ns="discovery" path="/institutions/discovery" audience="institution" surface="dark" glow="cyan">
      <PrepareBand />
    </GtmSubPage>
  );
}
