import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, BookOpen, Calculator, CodeXml, Compass, Dumbbell, Earth,
  Heart, Landmark, Languages, Lightbulb, MessageCircle, Microscope,
  Music, Palette, Wrench, type LucideIcon,
} from "lucide-react";
import { PLAN_CATALOG, isTutorKey, type TutorKey } from "@aivo/billing-entitlements";
import { JsonLd } from "@/components/marketing/JsonLd";
import { dirForLocale, hreflang, isValidLocale, localePath } from "@/i18n/config";
import { PUBLIC_BRAND_NAME, readGovernedPublicClaim } from "@/lib/marketing/public-site-reads";
import {
  abs, breadcrumbSchema, courseSchema, itemListSchema, localizedAlternates, marketingOpenGraph,
  organizationSchema, SITE_URL, softwareApplicationSchema, websiteSchema,
} from "@/lib/seo";
import type { Tutor } from "@/lib/tutors";
import messages from "./Subjects.messages.json";
import styles from "./Subjects.module.css";

const symbols: Record<TutorKey, LucideIcon> = {
  nova: Calculator, sage: BookOpen, spark: Microscope, chrono: Landmark, pixel: CodeXml,
  echo: MessageCircle, harmony: Heart, atlas: Earth, cadence: Music, vigor: Dumbbell,
  lingua: Languages, forge: Wrench, compass: Compass, muse: Palette,
};

type Labels = typeof messages.en;
type Subject = Pick<Tutor, "slug" | "subject" | "focus" | "example">;

function example(t: Labels, subject: Subject) {
  const { slug } = subject;
  if (slug === "nova" || slug === "sage" || slug === "spark") return t[slug];
  return { skill: subject.focus[0], ...subject.example };
}

function pageInfo(locale: string, selected?: Subject) {
  const lang = isValidLocale(locale) ? locale : "en";
  const t = messages[lang];
  const path = selected ? `/tutors/${selected.slug}` : "/tutors";
  const title = [selected?.subject, t.label, PUBLIC_BRAND_NAME].filter(Boolean).join(" | ");
  const description = selected ? example(t, selected).prompt : t.intro;
  return { lang, t, path, title, description };
}

export async function subjectMetadata(locale: string, selected?: Subject): Promise<Metadata> {
  const { title, description, path } = pageInfo(locale, selected);
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(path),
    openGraph: await marketingOpenGraph({ title, description, path: localePath(locale, path) }),
    twitter: { card: "summary_large_image", title, description },
  };
}

// D15 choice 14 approves this exact wording. Until the lead updates the
// registry, the old counts must not reach either page or its search results.
const approved = {
  "tutor-count": "In Homework help, learners ask the Cloud Coach a question. Subject tutors work behind the scenes to guide the next step.",
  "subject-count": "Start with a subject, then choose a skill. In math, try placing fractions on a number line.",
};

function SubjectClaim({ id, intro }: { id: keyof typeof approved; intro?: string }) {
  const claim = readGovernedPublicClaim(id);
  if (claim.status !== "available" || claim.text !== approved[id]) {
    return intro ? <p>{intro}</p> : null;
  }
  return (
    <p lang="en" dir="ltr">
      {claim.text}
      {claim.disclosure && <small>{claim.disclosure}</small>}
    </p>
  );
}

function Exchange({ subject, t }: { subject: Subject; t: Labels }) {
  const { skill, prompt, reply } = example(t, subject);
  return (
    <section className={styles.exchange}>
      <h2>{subject.subject} · {skill}</h2>
      <p className={styles.question}>{prompt}</p>
      <div className={styles.coach}>
        <Image src="/assets/cloud-coach/presenting.svg" width={78} height={78} alt="" unoptimized />
        <div>
          <strong>{t.coach}</strong>
          <p>{reply}</p>
        </div>
      </div>
      <p className={styles.note}>{t.note}</p>
    </section>
  );
}

type Props = { locale: string; subjects: Subject[]; selected?: Subject };

export function Subjects({ locale, subjects, selected }: Props) {
  const { lang, t, path, title, description } = pageInfo(locale, selected);
  const directory = localePath(lang, "/tutors");
  const current = localePath(lang, path);
  const featured = selected ?? subjects.find(({ slug }) => slug === "nova") ?? subjects[0];
  const graph = [
    organizationSchema(), websiteSchema(), softwareApplicationSchema(),
    {
      "@type": selected ? "WebPage" : "CollectionPage",
      "@id": abs(current) + "#webpage",
      url: abs(current),
      name: title,
      description,
      inLanguage: hreflang[lang],
      isPartOf: { "@id": SITE_URL + "/#website" },
      about: { "@id": SITE_URL + "/#organization" },
    },
    breadcrumbSchema([
      { name: PUBLIC_BRAND_NAME, path: localePath(lang, "/") },
      { name: t.label, path: directory },
      ...(selected ? [{ name: selected.subject, path: current }] : []),
    ]),
    selected
      ? courseSchema({
          name: selected.subject,
          description,
          subject: selected.subject,
          path: current,
          inLanguage: hreflang[lang],
          isAccessibleForFree: isTutorKey(selected.slug) && PLAN_CATALOG.free.includedTutors.includes(selected.slug),
        })
      : itemListSchema(t.label, subjects.map(({ subject, slug }) => ({
          name: subject,
          path: localePath(lang, `/tutors/${slug}`),
        }))),
  ];

  return (
    <div className={styles.page} lang={lang} dir={dirForLocale(lang)}>
      <JsonLd graph={graph} />
      <section className={styles.hero}>
        <div className={styles.copy}>
          <span className={styles.accent}>{t.label}</span>
          <h1>{selected?.subject ?? t.heading}</h1>
          {selected ? <p>{selected.focus.join(" · ")}</p> : <SubjectClaim id="tutor-count" intro={t.intro} />}
          <div className={styles.actions}>
            {selected ? (
              <>
                <Link className={styles.primary} href={localePath(lang, "/platform/tour")}>{t.tour}</Link>
                <Link href={directory}>{t.back}</Link>
                <Link href={localePath(lang, "/families")}>{t.family}</Link>
              </>
            ) : (
              <>
                <a className={styles.primary} href="#examples">{t.explore}</a>
                <Link href={localePath(lang, "/platform/tour")}>{t.tour}</Link>
              </>
            )}
          </div>
        </div>
        {featured && <Exchange subject={featured} t={t} />}
      </section>
      <section id="examples" className={styles.examples} aria-labelledby="skills">
        <h2 id="skills">{t.choose}</h2>
        {!selected && <SubjectClaim id="subject-count" />}
        <ul className={styles.tiles}>
          {subjects.filter(({ slug }) => slug !== selected?.slug).map((subject) => {
            const { slug } = subject;
            const Icon = isTutorKey(slug) ? symbols[slug] : Lightbulb;
            return (
              <li key={slug}>
                <Link className={styles.tile} href={localePath(lang, `/tutors/${slug}`)}>
                  <span className={styles.symbol}><Icon aria-hidden /></span>
                  <span className={styles.subject}>
                    <strong>{subject.subject}</strong>
                    <span>{example(t, subject).skill}</span>
                  </span>
                  <ArrowRight className={styles.arrow} size={20} aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
