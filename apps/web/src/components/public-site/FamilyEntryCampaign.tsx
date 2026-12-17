import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { SyntheticBadge } from "@/components/marketing/primitives/StatusChip";
import { dirForLocale } from "@/i18n/config";
import type { FamilyPlanVM, FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import family from "./Families.module.css";
import styles from "./FamilyEntryCampaign.module.css";
import { FamilyEntrySignup } from "./FamilyEntrySignup";

export async function FamilyEntryCampaign({ vm }: { vm: FamilyPricingViewModel }) {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("marketing.start")]);
  const cards = t.raw("journey.cards") as { title: string; body: string }[];
  const { freeTutors, freeWeeklyMinutes } = vm.facts;
  const showFacts = !vm.degraded && freeTutors !== null && freeWeeklyMinutes !== null;
  const signup = `${family.primary} ${styles.signup}`;

  function rowText(plan: FamilyPlanVM) {
    const parts = [t(`plans.rows.${plan.id}`, { tutors: plan.includedTutorCount })];
    if (plan.amountCents === 0) {
      parts.push(plan.weeklyMinutes === null
        ? t("plans.rows.unlimited")
        : t("plans.rows.minutes", { minutes: plan.weeklyMinutes }));
    }
    return parts.join(" · ");
  }

  return (
    <div className={`${family.page} ${styles.campaign}`} lang={locale} dir={dirForLocale(locale)}>
      <section className={family.hero} data-testid="start-hero">
        <div className={family.copy}>
          <p className={family.eyebrow}>{t("hero.eyebrow")}</p>
          <h1>{t("hero.title")}</h1>
          <p>{t("hero.body")}</p>
          <div className={family.actions}>
            <FamilyEntrySignup from="start_hero" className={signup}>{t("hero.cta")}</FamilyEntrySignup>
            <p className={styles.facts}>
              {showFacts && <span>{t("hero.supportLine", { tutors: freeTutors, minutes: freeWeeklyMinutes })}</span>}
              <span>{t("hero.noCard")}</span>
            </p>
          </div>
        </div>
        <div className={styles.art} data-testid="start-hero-art">
          <Image src="/assets/family-hero.png" alt={t("hero.imageAlt")} width={1600} height={1080}
            priority sizes="(max-width: 800px) 90vw, (max-width: 1250px) 46vw, 580px" />
          <SyntheticBadge />
        </div>
      </section>

      <section className={family.band}>
        <p className={styles.label}>{t("journey.eyebrow")}</p>
        <h2>{t("journey.title")}</h2>
        <ol className={styles.steps}>
          {cards.map((card, i) => (
            <li className={family.panel} key={card.title}>
              <span aria-hidden>{i + 1}</span>
              <h3>{card.title}</h3>
              <p>{card.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className={`${family.band} ${family.pair}`}>
        <div className={family.panel} data-testid="start-plans" data-degraded-reason={vm.degradedReason ?? undefined}>
          <h2>{t("plans.title")}</h2>
          {vm.degraded ? (
            <p>{t("plans.degraded")}</p>
          ) : (
            <ul className={styles.plans}>
              {vm.plans.map(plan => (
                <li key={plan.id} data-testid={`start-plan-${plan.id}`}>
                  <div>
                    <strong>{plan.name}</strong>
                    <span>{rowText(plan)}</span>
                  </div>
                  <bdi>{plan.displayPrice}</bdi>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={`rounded-lg ${family.panel}`}>
          <h2>{t("school.title")}</h2>
          <p>{t("school.body")}</p>
          <div className={family.actions}>
            <Link href="/institutions/discovery" data-testid="start-discovery-cta">
              {t("school.cta")}<ArrowRight aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      <section className={`${family.band} ${family.actions} ${styles.closing}`} data-testid="start-band">
        <div>
          <h2>{t("band.title")}</h2>
          <p>{t("band.body")}</p>
        </div>
        <FamilyEntrySignup from="start_band" className={signup}>{t("band.cta")}</FamilyEntrySignup>
      </section>
    </div>
  );
}
