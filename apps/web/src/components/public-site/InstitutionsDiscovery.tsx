import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { dirForLocale } from "@/i18n/config";
import { IntakeForm } from "@/components/marketing/intake/IntakeForm";
import styles from "./Partners.module.css";

const DISCOVERY_EMAIL = "hello@aivolearning.com";

export async function InstitutionsDiscovery() {
  const locale = await getLocale();
  const dir = dirForLocale(locale);
  const t = await getTranslations("marketing.gtm.discovery");

  if (locale === "en") {
    return (
      <div className={styles.page} lang="en" dir="ltr">
        <section className={`${styles.hero} ${styles.heroSingle}`}>
          <div className={styles.intro}>
            <p className={styles.eyebrow}>School discovery</p>
            <h1>What would you like to explore?</h1>
            <p>
              Share a question for a school conversation. You can review your request before sending
              it. A meeting still needs to be scheduled.
            </p>
          </div>
        </section>

        <div className={styles.sections}>
          <section id="intake" className={styles.intakeGrid}>
            <aside className={styles.card}>
              <p className={styles.topicLabel}>Before you start</p>
              <h2>What to bring to a conversation</h2>
              <ul className={styles.list}>
                <li>Grade bands and approximate group size</li>
                <li>One classroom challenge you want to explore</li>
                <li>Your review process, budget and timing</li>
              </ul>
              <div className={styles.links}>
                <Link href="/institutions/schools-districts">Explore school planning</Link>
              </div>
            </aside>
            <div className={styles.intakeWrap}>
              <h2>Organization details</h2>
              <IntakeForm kind="discovery" fallbackEmail={DISCOVERY_EMAIL} subjectLine={t("emailSubject")} />
            </div>
          </section>
        </div>
      </div>
    );
  }

  const ti = await getTranslations("marketing.gtm.discovery.intake");
  const tc = await getTranslations("marketing.cta");
  const step1 = t.raw("step1") as { title: string; fields: string[] };
  const step2 = t.raw("step2") as { title: string; fields: string[] };

  return (
    <div className={styles.page} lang={locale} dir={dir}>
      <section className={`${styles.hero} ${styles.heroSingle}`}>
        <div className={styles.intro}>
          <p className={styles.eyebrow}>{t("hero.eyebrow")}</p>
          <h1>{t("hero.title")}</h1>
          <p>{t("hero.lede")}</p>
          <div className={styles.links}>
            <a href="#intake" className={styles.primary}>
              {tc("bookDiscoveryCall")}
            </a>
          </div>
        </div>
      </section>

      <div className={styles.sections}>
        <section id="intake" className={styles.intakeBand}>
          <div className={styles.stepGrid}>
            {[step1, step2].map((step, i) => (
              <div key={step.title} className={styles.card}>
                <p className={styles.topicLabel}>{t("stepLabel", { n: i + 1 })}</p>
                <h3>{step.title}</h3>
                <ul className={styles.list}>
                  {step.fields.map((field) => (
                    <li key={field}>{field}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className={styles.intakeGrid}>
            <aside className={styles.card}>
              <p className={styles.topicLabel}>{ti("eyebrow")}</p>
              <h2>{ti("title")}</h2>
              <p>{ti("body")}</p>
              <p className={styles.note}>{t("fallbackNote")}</p>
            </aside>
            <div className={styles.intakeWrap}>
              <IntakeForm kind="discovery" fallbackEmail={DISCOVERY_EMAIL} subjectLine={t("emailSubject")} />
            </div>
          </div>
        </section>

        <section className={styles.card}>
          <h2>{t("close.title")}</h2>
          <p>{t("close.body")}</p>
          <div className={styles.links}>
            <a href="#intake" className={styles.primary}>
              {tc("bookDiscoveryCall")}
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
