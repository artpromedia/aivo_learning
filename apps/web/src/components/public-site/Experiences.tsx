import "server-only";
import type { FamilyExperiencesPublication, PublicDomainPoint } from "@aivo/case-study-kit/publication";
import { defaultLocale, dirForLocale, isValidLocale } from "@/i18n/config";
import ParentAccounts from "@/components/gate3/ParentAccounts";
import labels from "@/components/gate3/pilotMessages.json";
import { PUBLIC_BRAND_NAME, readPublicFamilyExperiences, readPublicPilotSummary } from "@/lib/marketing/public-site-reads";
import messages from "./Experiences.messages.json";
import styles from "./Experiences.module.css";

function copy(locale: string) {
  const language = locale.split("-")[0];
  const lang = isValidLocale(language) ? language : defaultLocale;
  return { ...labels[lang], ...messages[lang], lang, dir: dirForLocale(lang) };
}
type Copy = ReturnType<typeof copy>;

export function experiencesMetadata(locale: string) {
  const t = copy(locale);
  return { title: t.title + " | " + PUBLIC_BRAND_NAME, description: t.description };
}

function readMeasurements() {
  // D15 keeps verified records on display when only the review reminder is due.
  const claim = readPublicPilotSummary();
  if (claim.status !== "available" || claim.claimId !== "pilot-summary" ||
      !claim.text.trim() || !claim.figures?.source.trim() || !claim.disclosure?.trim()) return null;
  const { observed, weeks } = claim.figures.series;
  // The labels below depend on this exact registry layout. Never infer a missing checkpoint.
  if (observed?.length !== 4 || weeks?.length !== 4 ||
      !observed.every((row) => row.length === 2 && row.every(Number.isFinite)) ||
      !weeks.every((row, i) => row.length === 3 && row[0] === [1, 4, 8, 12][i] && row.every(Number.isFinite))) {
    return null;
  }
  return { text: claim.text, disclosure: claim.disclosure, source: claim.figures.source, verifiedAt: claim.verifiedAt, observed, weeks };
}

function Value({ n, locale, bar = false }: { n: number; locale: string; bar?: boolean }) {
  return (
    <>
      <bdi dir="ltr">{n.toLocaleString(locale)}</bdi>
      {bar && (
        <svg className={styles.bar} viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
          <rect width={n} height={6} />
        </svg>
      )}
    </>
  );
}

function Comparison({ t, title, heading, names, rows, bars }: {
  bars?: boolean;
  t: Copy; title: string; heading: string; names: string[]; rows: readonly (readonly number[])[];
}) {
  function week(n: number) {
    return t.weekLabel.replace("{week}", n.toLocaleString(t.lang));
  }
  return (
    <table>
      <caption>{title}</caption>
      <thead><tr><th scope="col">{heading}</th><th scope="col">{week(1)}</th><th scope="col">{week(12)}</th></tr></thead>
      <tbody>
        {rows.map(([start, end], index) => (
          <tr key={names[index]}>
            <th scope="row">{names[index]}</th>
            <td><Value n={start} locale={t.lang} bar={bars} /></td>
            <td><Value n={end} locale={t.lang} bar={bars} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Checkpoints({ t, rows }: { t: Copy; rows: readonly (readonly number[])[] }) {
  return (
    <table>
      <caption>{t.weeks}</caption>
      <thead><tr><th scope="col">{t.week}</th><th scope="col">{t.mastery}</th><th scope="col">{t.support}</th></tr></thead>
      <tbody>
        {rows.map(([week, mastery, support]) => (
          <tr key={week}>
            <th scope="row">{week.toLocaleString(t.lang)}</th>
            <td><Value n={mastery} locale={t.lang} /></td>
            <td><Value n={support} locale={t.lang} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Measures({ t, rows, title }: { t: Copy; rows: readonly (readonly number[])[]; title: string }) {
  return (
    <>
      <Comparison t={t} title={title} heading={t.measure}
        names={[t.mastery, t.gap, t.completion + " (%)", t.support]} rows={rows} />
      <p className={styles.note}>{t.points} {t.units}</p>
    </>
  );
}

function Summary({ t, claim }: { t: Copy; claim: ReturnType<typeof readMeasurements> }) {
  return (
    <section id="pilot-summary" lang={t.lang} dir={t.dir} className={styles.band}>
      <h2>{t.measured}</h2>
      {claim ? (
        <div className={styles.pair} data-claim-id={process.env.NODE_ENV === "production" ? undefined : "pilot-summary"}>
          <div className={styles.panel}>
            {/* The registry currently authorizes only English wording, including the disclosure. */}
            <h3 lang="en" dir="ltr">{claim.text}</h3>
            <div id="pilot-averages">
              <Measures t={t} title={t.cohort} rows={claim.observed} />
            </div>
            <details id="pilot-weeks">
              <summary>{t.weeks}</summary>
              <Checkpoints t={t} rows={claim.weeks} />
            </details>
          </div>
          <div className={styles.panel} id="reporting-method">
            <h3>{t.method}</h3>
            <p lang="en" dir="ltr">{claim.disclosure}</p>
            <details>
              <summary>{t.source}</summary>
              <p className={styles.note} lang="en" dir="ltr">{claim.source}</p>
            </details>
            {claim.verifiedAt && <p className={styles.note}>{t.verified}{" "}
              <time dateTime={claim.verifiedAt}>{new Date(claim.verifiedAt).toLocaleDateString(t.lang, { dateStyle: "medium", timeZone: "UTC" })}</time>
            </p>}
          </div>
        </div>
      ) : <p>{t.unavailable}</p>}
    </section>
  );
}

export function PilotSummary({ locale }: { locale: string }) {
  return <Summary t={copy(locale)} claim={readMeasurements()} />;
}

function Domains({ t, areas }: { t: Copy; areas: PublicDomainPoint[] }) {
  const names = { ELA: t.ela, Math: t.math, Science: t.science, SEL: t.sel, Speech_Fluency: t.oral };
  return (
    <Comparison bars t={t} title={t.simulated + " · " + t.areas} heading={t.area}
      names={areas.map((point) => names[point.domain])}
      rows={areas.map((point) => [point.before_mastery, point.after_mastery])} />
  );
}

function Examples({ t, publication }: { t: Copy; publication: FamilyExperiencesPublication }) {
  return (
    <section id="modeled-reports" className={styles.band}>
      <h2>{t.featured}</h2>
      <div className={styles.pair}>
        <div className={styles.panel}>
          <h3>{t.example}</h3>
          <p>{t.explain}</p>
          <Domains t={t} areas={publication.cohortOverview.domain_before_after} />
          <p className={styles.note}>{t.scale}</p>
        </div>
        <div className={styles.panel} id="example-reports">
          <h3>{t.choose}</h3>
          {publication.featuredCases.map((report, i) => (
            <details key={t.examples[i].name}>
              <summary>{t.examples[i].name}</summary>
              <p>{t.examples[i].summary}</p>
              <p className={styles.note}>{t.example} · {t.explain}</p>
              <Measures t={t} title={t.examples[i].name} rows={[
                [report.before_mastery, report.after_mastery],
                [report.before_gle_gap, report.after_gle_gap],
                [report.before_completion_pct, report.after_completion_pct],
                [report.before_scaffolding_gle, report.after_scaffolding_gle],
              ]} />
              <Domains t={t} areas={report.domain_before_after} />
              <Checkpoints t={t} rows={report.milestone_checkpoints.map((point) =>
                [point.pilot_week, point.mastery, point.scaffolding_gle])} />
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function readExamples() {
  try {
    return readPublicFamilyExperiences("marketing_web");
  } catch {
    // An invalid publication cannot stand in for an empty set of approved accounts.
    return null;
  }
}

export function Experiences({ locale }: { locale: string }) {
  const t = copy(locale);
  const claim = readMeasurements();
  const publication = readExamples();
  return (
    <div lang={t.lang} dir={t.dir}>
      <div className={styles.band}>
        <h1>{t.title}</h1>
        <p>{t.description}</p>
      </div>
      <Summary t={t} claim={claim} />
      {claim && publication && <Examples t={t} publication={publication} />}
      <div className={styles.band}>
        {publication ? (
          <ParentAccounts localized={{ title: t.accounts, pending: t.pending, accounts: publication.parentAccounts }} />
        ) : (
          <section id="parent-accounts"><h2>{t.accounts}</h2><p>{t.missing}</p></section>
        )}
      </div>
    </div>
  );
}
