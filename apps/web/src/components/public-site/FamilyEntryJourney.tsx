import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ProfileReviewExample } from "@/components/marketing/get-started/ProfileReviewExample";
import type { FamilyPricingViewModel } from "@/lib/marketing/family-pricing-types";
import { appHostUrl } from "@/lib/marketing-links";
import { FamilyEntrySignup } from "./FamilyEntrySignup";
import family from "./Families.module.css";
import styles from "./FamilyEntry.module.css";

type Props = { vm: FamilyPricingViewModel };
type Step = { title: string; body: string; rows?: string[] };

// Same slots and catalogue order as GetStartedJourney. No separate plan lookup or eligibility logic.
const steps = ["account", "child", "plan", "assessment", "review", "learn"] as const;

async function Plans({ vm }: Props) {
  const t = await getTranslations("marketing.gtm.getStarted.plan");
  const compare = (
    <Link href="/families/pricing">{t("compareCta")}<ArrowRight size={18} aria-hidden /></Link>
  );
  if (vm.degraded) {
    return (
      <div data-testid="get-started-plans-degraded">
        <p>{t("unavailable")}</p>
        {compare}
      </div>
    );
  }
  return (
    <div data-testid="get-started-plans" data-plan-catalog-version={vm.catalogVersion}>
      <ul className={styles.plans}>
        {vm.plans.map(plan => (
          <li key={plan.id} data-plan={plan.id}>
            <div>
              <strong>{plan.name}</strong>
              {plan.amountCents === 0 && <span>{t("freeChip", { price: plan.displayPrice })}</span>}
            </div>
            <strong>
              <bdi>{plan.displayPrice}</bdi>
              {plan.amountCents > 0 && <small>{t("unit")}</small>}
            </strong>
          </li>
        ))}
      </ul>
      <p>{t("note")}</p>
      {compare}
    </div>
  );
}

export async function FamilyEntryJourney({ vm }: Props) {
  const t = await getTranslations("marketing.gtm.getStarted");
  const tc = await getTranslations("marketing.cta");
  const journey = t.raw("steps") as Step[];
  return (
    <section aria-labelledby="get-started-journey">
      <h2 id="get-started-journey">{t("journey.title")}</h2>
      <p>{t("journey.lede")}</p>
      <ol className={styles.steps}>
        {journey.map((step, index) => {
          const kind = steps[index];
          return (
            <li key={step.title} className={family.panel} data-step={kind}>
              <span className={styles.number} aria-hidden>{index + 1}</span>
              <div>
                <p className={styles.counter}>{t("journey.stepLabel", { n: index + 1, total: journey.length })}</p>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
                {kind === "plan" && <Plans vm={vm} />}
                {kind === "review" ? <ProfileReviewExample rows={step.rows ?? []} /> : step.rows?.length ? (
                  <ul className={styles.rows}>
                    {step.rows.map(row => <li key={row}><span aria-hidden>•</span>{row}</li>)}
                  </ul>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      <div className={family.actions} data-testid="get-started-cta-row">
        <FamilyEntrySignup className={family.primary} from="get_started" href={appHostUrl("/signup")}>
          {t("continueCta")}
        </FamilyEntrySignup>
        <a href={appHostUrl("/signin")}>{tc("logIn")}<ArrowRight size={18} aria-hidden /></a>
      </div>
      <p>{t("handoffNote")}</p>
    </section>
  );
}
