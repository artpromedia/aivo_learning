import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { dirForLocale, localePath } from "@/i18n/config";
import { AIVO_PAD_CONFIG, padPriceDisplay } from "@/lib/aivo-pad";
import { PadReserveFlow } from "@/components/marketing/pad/PadReserveFlow";
import { PadThankYou } from "@/components/marketing/pad/PadThankYou";
import { PadFinishChooser } from "./PadFinishChooser";
import styles from "./PadPages.module.css";

export { PAD_FINISH_SWATCHES } from "./PadFinishChooser";

export async function PadOverview() {
  const locale = await getLocale();
  const dir = dirForLocale(locale);
  const cfg = AIVO_PAD_CONFIG;

  if (locale === "en") {
    return (
      <div className={styles.page} lang="en" dir="ltr">
        <PadFinishChooser
          eyebrow="Hardware preview"
          title="Aivo Pad."
          intro="A learning tablet in development. Explore the proposed colors and see how to request updates."
          colorLabel="Color"
          groupLabel="Choose a color"
          waitlistEnabled={cfg.waitlistEnabled}
          reserveHrefBase="/aivo-pad/reserve"
          reserveLabel="Join the waitlist"
          secondaryHref="#questions"
          secondaryLabel="Common questions"
        />

        <div className={styles.sections}>
          <section className={styles.card}>
            <h2>What the preview shows</h2>
            <div className={styles.pair}>
              <Image
                unoptimized
                className={styles.pairPhoto}
                src="/gate3/pad/lifestyle-desk.webp"
                width={645}
                height={458}
                alt="A learner working on a multiplication task on the proposed tablet"
              />
              <div>
                <h3>Picture a lesson at home.</h3>
                <p>
                  This illustration shows the tablet on a desk during a math problem. You can
                  already try a sample activity here in your browser.
                </p>
                <div className={styles.links}>
                  <Link href="/platform/tour#lesson" className={styles.primary}>
                    Try a lesson
                  </Link>
                </div>
              </div>
            </div>
          </section>

          <section id="questions" className={styles.card}>
            <h2>Common questions</h2>
            <div className={styles.questions}>
              <details>
                <summary>Does choosing a color reserve it?</summary>
                <p>No. The color is a preference. Available finishes may change.</p>
              </details>
              <details>
                <summary>Can I join the waitlist?</summary>
                {cfg.waitlistEnabled ? (
                  <p>
                    Choose a color above and follow the link to the free waitlist. Joining the list
                    does not place an order.
                  </p>
                ) : (
                  <p>The waitlist is currently closed.</p>
                )}
              </details>
              <details>
                <summary>Can I try a lesson without a tablet?</summary>
                <p>
                  Yes. <Link href="/platform/tour#lesson">Open Nova’s lesson</Link> in your browser.
                </p>
              </details>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const t = await getTranslations("marketing.aivoPad");
  const price = padPriceDisplay(cfg);
  const why = t.raw("why.items") as { title: string; body: string }[];
  const boxItems = t.raw("pricingSection.box.items") as string[];
  const schoolItems = t.raw("pricingSection.schools.items") as string[];
  const faqStatic = t.raw("faq.items") as { q: string; a: string }[];
  const minDeposit = `$${cfg.minDeposit}`;
  const priceFaq = {
    q: t("faq.priceQ"),
    a:
      price.status === "confirmed"
        ? t("faq.priceConfirmedA", { price: `$${cfg.basePrice ?? 0}` })
        : price.status === "estimated"
          ? t("faq.priceEstimatedA", { price: `$${cfg.basePrice ?? 0}` })
          : t("faq.priceUnannouncedA"),
  };
  const depositFaq = {
    q: t("faq.depositQ"),
    a: cfg.depositEnabled ? t("faq.depositEnabledA", { amount: minDeposit }) : t("faq.depositDisabledA"),
  };
  const faq = [faqStatic[0], priceFaq, faqStatic[1], depositFaq, ...faqStatic.slice(2)];

  return (
    <div className={styles.page} lang={locale} dir={dir}>
      <PadFinishChooser
        eyebrow={t("hero.eyebrow")}
        title={t("hero.title")}
        intro={t("hero.sub")}
        colorLabel={t("hero.colorLabel")}
        groupLabel={t("hero.colorLabel")}
        waitlistEnabled={cfg.waitlistEnabled}
        reserveHrefBase={localePath(locale, "/aivo-pad/reserve")}
        reserveLabel={t("hero.waitlistCta")}
        secondaryHref="#questions"
        secondaryLabel={t("faq.title")}
      />

      <div className={styles.sections}>
        <section className={styles.card}>
          <h2>{t("why.title")}</h2>
          <div className={styles.grid}>
            {why.map((item) => (
              <div key={item.title} className={styles.subCard}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className={styles.card}>
          <h2>{t("pricingSection.title")}</h2>
          <div className={styles.grid}>
            <div className={styles.subCard}>
              <h3>{t("pricingSection.box.title")}</h3>
              <ul className={styles.list}>
                {boxItems.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className={styles.subCard}>
              <h3>{t("pricingSection.schools.title")}</h3>
              <ul className={styles.list}>
                {schoolItems.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className={styles.links}>
            {cfg.waitlistEnabled && (
              <Link href={localePath(locale, "/aivo-pad/reserve")} className={styles.primary}>
                {t("hero.waitlistCta")}
              </Link>
            )}
            <Link href={localePath(locale, "/institutions/discovery")}>{t("pricingSection.schools.cta")}</Link>
          </div>
        </section>

        <section id="questions" className={styles.card}>
          <h2>{t("faq.title")}</h2>
          <div className={styles.questions}>
            {faq.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export async function PadReserveFrame() {
  const locale = await getLocale();
  const dir = dirForLocale(locale);
  return (
    <div className={styles.page} lang={locale} dir={dir}>
      <div className={styles.frameContainer}>
        <div className={styles.flowWrap}>
          <React.Suspense fallback={null}>
            <PadReserveFlow />
          </React.Suspense>
        </div>
      </div>
    </div>
  );
}

export async function PadThankYouFrame() {
  const locale = await getLocale();
  const dir = dirForLocale(locale);
  return (
    <div className={styles.page} lang={locale} dir={dir}>
      <div className={styles.frameContainer}>
        <div className={styles.flowWrap}>
          <PadThankYou />
        </div>
      </div>
    </div>
  );
}
