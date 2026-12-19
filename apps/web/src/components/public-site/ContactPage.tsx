import * as React from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { LifeBuoy, Newspaper, ShieldCheck, Wrench } from "lucide-react";
import { dirForLocale } from "@/i18n/config";
import { ContactForm } from "@/components/marketing/ContactForm";
import styles from "./ContactPage.module.css";

const CONTACT_ICONS = [LifeBuoy, ShieldCheck, Wrench, Newspaper] as const;

export async function ContactPublicPage() {
  const locale = await getLocale();
  const dir = dirForLocale(locale);
  const t = await getTranslations("marketing.pages.contact");
  const hero = t.raw("hero") as { eyebrow: string; title: string; sub: string };
  const cards = t.raw("cards") as { emoji: string; title: string; body: string; email: string }[];

  return (
    <div className={styles.page} lang={locale} dir={dir}>
      <section className={styles.hero}>
        <p className={styles.eyebrow}>{hero.eyebrow}</p>
        <h1>{hero.title}</h1>
        <p>{hero.sub}</p>
      </section>

      <section className={styles.grid}>
        <div>
          <h2>{t("inboxesTitle")}</h2>
          <div className={styles.inboxList}>
            {cards.map((card, i) => {
              const Icon = CONTACT_ICONS[i % CONTACT_ICONS.length];
              return (
                <a key={card.email} href={`mailto:${card.email}`} className={styles.inboxCard}>
                  <span className={styles.iconBox}>
                    <Icon size={20} aria-hidden />
                  </span>
                  <div>
                    <div className={styles.inboxTitle}>{card.title}</div>
                    <div className={styles.inboxBody}>{card.body}</div>
                    <div className={styles.inboxEmail}>{card.email}</div>
                  </div>
                </a>
              );
            })}
          </div>
        </div>
        <div className={styles.formWrap}>
          <ContactForm />
        </div>
      </section>
    </div>
  );
}
