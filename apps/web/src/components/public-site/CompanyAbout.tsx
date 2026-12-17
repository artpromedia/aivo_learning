import Image from "next/image";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { dirForLocale, localePath } from "@/i18n/config";
import styles from "./CompanyAbout.module.css";

const HOW_AIVO_WORKS_ROWS = [
  ["A lesson you can try", "Work through a fraction problem with Nova.", "/platform/tour"],
  ["What the pilot measured", "Review the results from 47 learners over 12 weeks.", "/trust/evidence"],
  ["Learner information", "See who can review a record.", "/trust/privacy-child-data"],
] as const;

export async function CompanyAbout() {
  const locale = await getLocale();
  const dir = dirForLocale(locale);

  if (locale === "en") {
    return (
      <div className={styles.page} lang="en" dir="ltr">
        <section className={styles.hero}>
          <div className={styles.intro}>
            <p className={styles.eyebrow}>About Aivo Learning</p>
            <h1>How did they get to that answer?</h1>
            <p>
              We build learning tools that show families and teachers what a child tried, what
              helped and what to try next.
            </p>
            <div className={styles.links}>
              <a href="#why" className={styles.primary}>
                Why Aivo
              </a>
              <a href="#careers">Careers</a>
            </div>
          </div>
          <Image
            className={styles.heroPhoto}
            src="/gate3/middle.webp"
            width={1000}
            height={760}
            unoptimized
            priority
            alt="A student working on a lesson"
          />
        </section>

        <div className={styles.sections}>
          <section id="why" className={styles.card}>
            <h2>Why we built Aivo</h2>
            <p>
              Two children fold a sheet of paper into quarters. One starts folding right away. The
              other asks to see an example. They both get there, but the next question you ask each
              child might be different.
            </p>
            <p>
              We designed Aivo to keep those details visible when families and teachers talk about a
              learner’s progress.
            </p>
          </section>

          <section className={styles.card}>
            <h2>See how Aivo works</h2>
            <div className={styles.rowList}>
              {HOW_AIVO_WORKS_ROWS.map(([title, summary, href]) => (
                <div key={href} className={styles.rowItem}>
                  <div>
                    <strong>{title}</strong>
                    <span>{summary}</span>
                  </div>
                  <Link href={href} className={styles.rowLink}>
                    {title} <ArrowRight size={18} aria-hidden />
                  </Link>
                </div>
              ))}
            </div>
          </section>

          <section id="careers" className={styles.card}>
            <h2>Careers at Aivo</h2>
            <p>
              Interested in working on education, design or technology at Aivo? Tell us which area
              you’d like to explore. Please leave résumés and personal documents out of your first
              message.
            </p>
            <div className={styles.links}>
              <Link href="/contact" className={styles.primary}>
                Ask about a role
              </Link>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const t = await getTranslations("marketing.pages.about");
  const hero = t.raw("hero") as { eyebrow: string; title: string; sub: string };
  const answer = t.raw("answer") as { eyebrow: string; q: string; a: string; facts: string[] };
  const principles = t.raw("principles") as {
    title: string;
    sub: string;
    items: { title: string; body: string }[];
  };
  const values = t.raw("values") as {
    title: string;
    sub: string;
    items: { title: string; body: string }[];
  };
  const team = t.raw("team") as {
    title: string;
    sub: string;
    members: { name: string; role: string; image: string; bio: string }[];
  };
  const cta = t.raw("cta") as {
    title: string;
    body: string;
    primary: string;
    primaryHref: string;
    secondary: string;
    secondaryHref: string;
  };

  return (
    <div className={styles.page} lang={locale} dir={dir}>
      <section className={`${styles.hero} ${styles.heroSingle}`}>
        <div className={styles.intro}>
          <p className={styles.eyebrow}>{hero.eyebrow}</p>
          <h1>{hero.title}</h1>
          <p>{hero.sub}</p>
        </div>
      </section>

      <div className={styles.sections}>
        <section id="why" className={styles.card} aria-labelledby="answer-h">
          <p className={styles.role}>{answer.eyebrow}</p>
          <h2 id="answer-h">{answer.q}</h2>
          <p>{answer.a}</p>
          <ul className={styles.facts}>
            {answer.facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </section>

        <section className={styles.card} aria-labelledby="prin-h">
          <h2 id="prin-h">{principles.title}</h2>
          <p>{principles.sub}</p>
          <div className={styles.grid3}>
            {principles.items.map((item) => (
              <div key={item.title} className={styles.subCard}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className={styles.card} aria-labelledby="val-h">
          <h2 id="val-h">{values.title}</h2>
          <p>{values.sub}</p>
          <div className={styles.grid2}>
            {values.items.map((item) => (
              <div key={item.title} className={styles.subCard}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className={styles.card} aria-labelledby="team-h">
          <h2 id="team-h">{team.title}</h2>
          <p>{team.sub}</p>
          <div className={styles.teamList}>
            {team.members.map((member) => (
              <article key={member.name} className={styles.member}>
                <img src={member.image} alt={member.name} />
                <div className={styles.memberBody}>
                  <h3>{member.name}</h3>
                  <p className={styles.role}>{member.role}</p>
                  <p>{member.bio}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="careers" className={styles.card}>
          <h2>{cta.title}</h2>
          <p>{cta.body}</p>
          <div className={styles.links}>
            <Link href={localePath(locale, cta.primaryHref)} className={styles.primary}>
              {cta.primary} <ArrowRight size={18} aria-hidden />
            </Link>
            <Link href={localePath(locale, cta.secondaryHref)}>{cta.secondary}</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
