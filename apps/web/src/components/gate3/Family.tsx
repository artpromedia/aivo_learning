import { renderableClaims } from "@aivo/public-claims-registry";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { FamilyPreview, PracticeStages, Questions } from "./familyInteractive";
import messages from "./familyMessages.json";
import LessonButton from "./LessonButton";
import css from "./Family.module.css";

type Copy = typeof messages.en;
const stages = [
  ["preschool", "ui.photo5"], ["early-primary", "ui.hero1"], ["elementary", "ui.hero2"],
  ["middle", "ui.photo3"], ["high-school", "ui.photo4"],
] as const;

function Report({ t }: {t: Copy}) {
  const labels = [t.alone, t.prompt, t.shown];
  const activities = [
    {skill: t.main, counts: [3, 2, 1]},
    {skill: t.decimal, counts: [4, 1, 1]},
  ];
  return (
    <section className={css.sample}>
      <p className={css.caption}>{t.sampleLabel}</p>
      <h2>{t.week}</h2>
      <h3>{t.work}</h3>
      <div className={css.legend}>{labels.map((label, i) => (
        <span key={label}><i data-kind={i} />{label}</span>
      ))}</div>
      {activities.map(({ skill, counts }) => (
        <div key={skill}>
          <strong>{skill}</strong>
          <div className={css.bars}>{counts.map((n, i) => (
            <span data-kind={i} key={i} style={{flex: n}}>
              <span className={css.sr}>{labels[i]} </span>{n}
            </span>
          ))}</div>
        </div>
      ))}
      <p>{t.count}</p>
      <small>{t.fiction}</small>
    </section>
  );
}

function ProfileClaim() {
  const entry = renderableClaims().find(record => record.claimId === "virtual-brain-governance");
  return entry?.publicText ? (
    <p data-record={entry.claimId} className={css.claim} lang="en" dir="ltr">{entry.publicText}</p>
  ) : null;
}

function LessonCard({ t }: {t: Copy}) {
  return (
    <section className={css.lesson}>
      <div className={css.picture}>
        <Image src="/gate3/family/picnic.webp" fill sizes="(max-width: 760px) 90vw, 550px" alt="" />
        <Image className={css.nova} src="/gate3/family/nova.webp" width={180} height={180} alt="" />
      </div>
      <div className={css.actionRow}>
        <div><span>{t.nova}</span><h2>{t.title}</h2></div>
        <LessonButton className={css.cta}>{t.demo}</LessonButton>
      </div>
    </section>
  );
}

function Home({ t, rtl }: {t: Copy; rtl: boolean}) {
  const tutors = [
    {id: "nova", name: "Nova", subject: t.math},
    {id: "sage", name: "Sage", subject: t.read},
    {id: "harmony", name: "Harmony", subject: t.sel},
  ];
  return (
    <>
      <section className={css.opening}>
        <div className={css.broad}>
          <div>
            <p className={css.kicker}>{t.kicker}</p>
            <h1>{t.hero} <em>{t.accent}</em></h1>
            <p className={css.lead}>{t.intro}</p>
            <div className={css.actions}>
              <Link className={css.cta} href="/families/get-started">{t.begin}</Link>
              <a className={css.link} href="#stages">{t.seeHow}</a>
            </div>
            <small>{t.freeNote}</small>
          </div>
          <div className={css.cover}>
            <Image src="/gate3/elementary.webp" fill priority sizes="(max-width: 760px) 90vw, 47vw" alt={t["ui.hero2"]} />
          </div>
        </div>
      </section>
      <div className={css.paths}>
        <nav className={css.broad} aria-label={t.links}>
          <Link href="/families"><strong>{t.forFamily}</strong><span>{t.homeFamily}</span></Link>
          <LessonButton className={css.study}><strong>{t.forStudy}</strong><span>{t.homeLearner}</span></LessonButton>
          <Link href="/institutions/schools-districts"><strong>{t.forEdu}</strong><span>{t.homeSchool}</span></Link>
        </nav>
      </div>
      <section id="stages" tabIndex={-1} className={css.section}>
        <div className={css.center}>
          <h2 id="stageHeading">{t.stagesTitle} <em>{t.stagesAccent}</em></h2>
          <p>{t.stagesLead}</p>
        </div>
        <PracticeStages stages={stages.map(([photo, key], i) => ({
          photo, alt: t[key], title: t.stageTitles[i], name: t.stageLabels[i], body: t.stageCopy[i],
        }))} example={t.stageExample} parent={t.viewSample} demo={t.demo} rtl={rtl} />
      </section>
      <section className={css.parents}>
        <div className={`${css.section} ${css.pair}`}>
          <div className={css.task}>
            <p className={css.kicker}>{t.forFamily}</p>
            <h2>{t.parentTitle} <em>{t.parentEm}</em></h2>
            <p>{t.parentIntro}</p>
            <Link className={css.link} href="/families">{t.viewSample}</Link>
          </div>
          <Report t={t} />
        </div>
      </section>
      <section className={`${css.section} ${css.center}`}>
        <p className={css.kicker}>{t.forSchool}</p>
        <h2>{t.educatorTitle} <em>{t.educatorEm}</em></h2>
        <p>{t.educatorLead}</p>
        <div className={css.actions}>
          <Link className={css.cta} href="/family-experiences">{t.experiences}</Link>
          <Link className={css.link} href="/trust/evidence">{t.evidence}</Link>
          <Link className={css.link} href="/institutions/discovery">{t.dContact}</Link>
        </div>
      </section>
      <section className={css.section}>
        <h2>{t.how}</h2>
        <div className={css.walk}>
          <div>
            <ol className={css.steps}>
              {[[t.step1, t.body1], [t.step2, t.body2], [t.step3, t.body3]].map(([title, body], i) => (
                <li key={title}><b aria-hidden="true">0{i + 1}</b><div><h3>{title}</h3><p>{body}</p></div></li>
              ))}
            </ol>
            <Link className={css.link} href="/families">{t.viewSample}</Link>
          </div>
          <LessonCard t={t} />
        </div>
      </section>
      <section className={`${css.section} ${css.pair}`}>
        <div className={css.center}><h2>{t.oversight}</h2><ProfileClaim />
          <Link className={css.link} href="/trust">{t.moreTrust}</Link>
        </div>
        <div className={css.showcase}>
          <h2><Link href="/tutors">{t.tutors}</Link></h2>
          <div className={css.roster}>
            {tutors.map(tutor => (
              <Link href={`/tutors/${tutor.id}`} key={tutor.id}>
                <Image src={`/gate3/family/${tutor.id}.webp`} alt="" width={95} height={95} />
                <strong>{tutor.name}</strong><span>{tutor.subject}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function Families({ t }: {t: Copy}) {
  return (
    <>
      <section className={css.welcome}>
        <div className={css.familyIntro}>
          <div className={css.center}>
            <p className={css.kicker}>{t.family}</p>
            <h1>{t.fhero} <em>{t.faccent}</em></h1>
            <p>{t.fintro}</p>
            <div className={css.actions}>
              <Link className={css.cta} href="/family-experiences">{t.experiences}</Link>
              <Link className={css.link} href="/families/pricing">{t.compare}</Link>
            </div>
          </div>
          <div className={css.familyMedia}>
            <div className={css.reading}>
              <Image src="/gate3/early-primary.webp" fill priority sizes="(max-width: 795px) 90vw, 480px" alt={t["ui.hero1"]} />
            </div>
            <FamilyPreview panels={[
              {label: t.parent, body: <Report t={t} />},
              {label: t.studio, body: <LessonCard t={t} />},
              {label: t.profile, body: <section className={css.sample}>
                <h2>{t.control}</h2><ProfileClaim />
                <Link className={css.link} href="/trust/ai-governance">{t.library}</Link>
              </section>},
            ]} />
          </div>
        </div>
      </section>
      <section className={`${css.section} ${css.pair}`}>
        <div className={css.center}>
          <h2>{t.faq}</h2>
          <Link className={css.link} href="/trust/privacy-child-data">{t.safety}</Link>
        </div>
        <Questions>
          <details id="iep"><summary>{t.iep}</summary><p>{t.iepbody}</p></details>
          <details id="homeschool"><summary>{t.homeschool}</summary><p>{t.homebody}</p></details>
          <details id="privacyq"><summary>{t.privacyq}</summary>
            <Link className={css.link} href="/trust/privacy-child-data">{t.safety}</Link>
          </details>
          <details id="pilot"><summary>{t.pilot}</summary><p>{t.pilotbody}</p>
            <Link className={css.link} href="/family-experiences">{t.experiences}</Link>
          </details>
        </Questions>
      </section>
      <div className={css.gallery}>
        {[stages[0], stages[3], stages[4]].map(([photo, key]) => (
          <div key={photo}><Image src={`/gate3/${photo}.webp`} alt={t[key]} fill sizes="(max-width: 600px) 90vw, 33vw" /></div>
        ))}
      </div>
    </>
  );
}

export default function Family({ path, locale, children, appDownload }: {path: string; locale: string; children?: ReactNode; appDownload?: ReactNode}) {
  const lang = locale.toLowerCase().split(/[-_]/)[0];
  const key = Object.hasOwn(messages, lang) ? lang as keyof typeof messages : "en";
  const t = messages[key];
  return (
    <div className={css.root} lang={key} dir={key === "ar" ? "rtl" : "ltr"}>
      {path === "/families/pricing" ? (
        <div className={css.pricing}>
          <h1>{t.price}</h1>
          {/* The shared server pricing component owns plan, trial and billing availability. */}
          {children}
          <Link className={css.link} href="/institutions/schools-districts#cost">{t.schools}</Link>
        </div>
      ) : (
        <>
          {path === "/" ? <Home t={t} rtl={key === "ar"} /> : <Families t={t} />}
          <section className={css.band}>
            <h2>{t.price}</h2>
            <div className={css.actions}>
              <Link href="/families/pricing" className={css.cta}>{t.compare}</Link>
              <Link href="/families/get-started" className={css.cta}>{t.free}</Link>
            </div>
            {path === "/" && appDownload}
          </section>
          {path === "/families" && (
            <div className={css.access}>
              <Link className={css.link} href="/families/welcome-back">{t.welcome}</Link>
              <Link className={css.link} href="/families/recover">{t.recover}</Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
