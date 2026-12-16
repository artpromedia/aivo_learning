import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { dirForLocale, isValidLocale, localePath } from "@/i18n/config";
import { PUBLIC_BRAND_NAME, readGovernedPublicClaim } from "@/lib/marketing/public-site-reads";
import { abs, localizedAlternates, marketingOpenGraph, websiteSchema } from "@/lib/seo";
import { JsonLd } from "@/components/marketing/JsonLd";
import { goals } from "@/components/gate3/institutionsContent";
import { PilotSummary } from "./Experiences";
import { SchoolQuestions } from "./SchoolsQuestions";
import messages from "./Schools.messages.json";
import styles from "./Schools.module.css";

const paths = {
  schools: "/institutions/schools-districts",
  special: "/institutions/special-education",
} as const;
type Page = keyof typeof paths;
type Copy = typeof messages.en;

export async function schoolMetadata(page: Page): Promise<Metadata> {
  const locale = await getLocale();
  const copy = messages[isValidLocale(locale) ? locale : "en"][page];
  const title = `${copy.label} | ${PUBLIC_BRAND_NAME}`;
  const description = copy.intro;
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(paths[page]),
    openGraph: await marketingOpenGraph({ title, description, path: localePath(locale, paths[page]) }),
    twitter: { card: "summary_large_image", title, description },
  };
}

// The registry owns the exact statement and accompanying limits. A review
// reminder alone does not withdraw a record (D15, owner answer of Dec 14).
function Statement({ id }: { id: "rbac" | "no-emotion-inference" | "wcag-target" }) {
  const record = readGovernedPublicClaim(id);
  if (record.status !== "available") return null;
  return (
    <div lang="en" dir="ltr" data-claim-id={process.env.NODE_ENV !== "production" ? record.claimId : undefined}>
      <p>{record.text}</p>
      {record.disclosure && <p>{record.disclosure}</p>}
    </div>
  );
}

function Planning({ t, locale }: { t: Copy; locale: string }) {
  return (
    <>
      <section className={styles.card}>
        <h2>{t.records}</h2>
        <Statement id="rbac" />
        <div className={styles.links}>
          <Link href={localePath(locale, "/trust/privacy-child-data")}>{t.privacy}</Link>
          <Link href={localePath(locale, "/trust/security")}>{t.security}</Link>
        </div>
      </section>
      <section className={styles.card} id="pilots">
        <h2>{t.planning}</h2>
        <p>{t.plan}</p>
        {locale === "en" && goals.map((goal) => (
          <details key={goal.id}>
            <summary>{goal.title}</summary>
            <h3>{goal.question}</h3>
            <p>{goal.task}</p>
            <p>{goal.observation}</p>
            <Link href={`/institutions/discovery?topic=${goal.id}#intake`}>{t.discuss}</Link>
          </details>
        ))}
        <div className={styles.links}>
          <a href="#implementation">{t.implementation}</a>
          <Link href={localePath(locale, "/institutions/discovery")}>{t.discuss}</Link>
        </div>
      </section>
      <section className={styles.card} id="implementation">
        <h2>{t.implementation}</h2>
        <p>{t.setup}</p>
        <div className={styles.links}>
          <Link href={localePath(locale, "/trust/accessibility")}>{t.accessibility}</Link>
        </div>
      </section>
      <section className={styles.card} id="cost">
        <h2>{t.cost}</h2>
        <p>{t.estimate}</p>
        <div className={styles.links}>
          <Link href={localePath(locale, "/institutions/discovery")}>{t.discuss}</Link>
          <Link href={localePath(locale, "/families/pricing")}>{t.familyPrice}</Link>
        </div>
      </section>
    </>
  );
}

function Goal({ t, locale }: { t: Copy; locale: string }) {
  return (
    <>
      <section className={styles.card} id="goal">
        <h2>{t.goal}</h2>
        <p>{t.turn}</p>
        <p>{t.observe}</p>
      </section>
      <section>
        <h2>{t.guides}</h2>
        <div className={styles.pair}>
          <div className={styles.card}>
            <h3>{t.signals}</h3>
            <Statement id="no-emotion-inference" />
            <Link href={localePath(locale, "/trust/ai-governance")}>{t.ai}</Link>
          </div>
          <div className={styles.card}>
            <h3>{t.accessibility}</h3>
            <Statement id="wcag-target" />
            <Link href={localePath(locale, "/trust/accessibility")}>{t.accessibility}</Link>
          </div>
        </div>
      </section>
      <section className={styles.card} id="questions">
        <h2>{t.prepare}</h2>
        {/* The existing discovery form accepts preset question IDs only in English. */}
        {locale === "en" && <SchoolQuestions />}
        <div className={styles.links}>
          <Link href={localePath(locale, "/institutions/discovery")}>{t.discuss}</Link>
          <Link href={localePath(locale, "/institutions/schools-districts#pilots")}>{t.options}</Link>
          <Link href={localePath(locale, "/trust/evidence")}>{t.results}</Link>
          <Link href={localePath(locale, "/platform/tour#preview")} className={styles.preview}>{t.preview}</Link>
        </div>
      </section>
    </>
  );
}

export function SchoolPage({ page, locale }: { page: Page; locale: string }) {
  const language = isValidLocale(locale) ? locale : "en";
  const t = messages[language];
  const copy = t[page];
  const school = page === "schools";
  const website = websiteSchema();
  const url = abs(localePath(language, paths[page]));
  return (
    <div lang={language} dir={dirForLocale(language)} className={styles.page}>
      <JsonLd graph={[website, {
        "@type": "WebPage", "@id": url + "#webpage", url, inLanguage: language,
        name: copy.label, description: copy.intro, isPartOf: { "@id": website["@id"] },
      }]} />
      <section className={styles.hero}>
        <div className={styles.intro}>
          <strong>{copy.label}</strong>
          <h1>{copy.title}</h1>
          <p>{copy.intro}</p>
          <div className={styles.links}>
            <a href={school ? "#pilot-summary" : "#goal"} className={styles.primary}>{copy.action}</a>
            <Link href={localePath(language, school ? paths.special : "/families#observations")}>{copy.more}</Link>
          </div>
        </div>
        <Image
          src={school ? "/gate3/high-school.webp" : "/gate3/preschool.webp"}
          alt={copy.alt}
          width={1000}
          height={667}
          priority
          unoptimized
        />
      </section>
      {school && <PilotSummary locale={language} />}
      <div className={styles.sections}>
        {school ? <Planning t={t} locale={language} /> : <Goal t={t} locale={language} />}
      </div>
    </div>
  );
}
