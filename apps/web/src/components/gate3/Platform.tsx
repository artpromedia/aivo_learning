import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AIVO_PAD_CONFIG } from "@/lib/aivo-pad";
import { TUTORS } from "@/lib/tutors";
import LessonButton from "./LessonButton";
import { activities } from "./platformActivities";
import {
  CompareFractions,
  Directory,
  PadChooser,
  Portrait,
  ProfileExample,
} from "./platformControls";
import s from "./Platform.module.css";

type Content = { children: ReactNode };
function Action({
  href,
  primary,
  children,
}: Content & { href: string; primary?: boolean }) {
  return (
    <Link className={primary ? s.cta : s.link} href={href}>
      {children}
    </Link>
  );
}

function Intro({
  label,
  title,
  accent,
  description,
  image,
  children,
}: {
  label: string;
  title: string;
  accent: string;
  description?: string;
  image?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className={s.hero}>
      <div className={image ? s.split : s.center}>
        <div>
          <p className={s.kicker}>{label}</p>
          <h1>
            {title} <em>{accent}</em>
          </h1>
          {description && <p className={s.intro}>{description}</p>}
          {children && <div className={s.actions}>{children}</div>}
        </div>
        {image && <div className={s.cover}>{image}</div>}
      </div>
    </section>
  );
}

function Rail({ items }: { items: Record<string, string> }) {
  return (
    <nav aria-label="In this section" className={s.rail}>
      {Object.entries(items).map(([id, title]) => (
        <a href={`#${id}`} key={id}>
          {title}
        </a>
      ))}
    </nav>
  );
}

function Section({
  id,
  title,
  tone,
  children,
}: Content & {
  id?: string;
  title?: string;
  tone?: "sage" | "cream" | "lavender";
}) {
  return (
    <section id={id} className={s.band} data-tone={tone}>
      <div className={s.measure}>
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </section>
  );
}

const supports = ["Did it alone", "With a prompt", "Shown how"];
const examples = [
  { skill: "Compare fractions", counts: [3, 2, 1] },
  { skill: "Compare decimals", counts: [4, 1, 1] },
];
function SampleReport() {
  return (
    <article className={s.report}>
      <p className={s.kicker}>Sample parent report</p>
      <h3>Alex’s week</h3>
      <p>
        <strong>What Alex learned</strong>
      </p>
      <div className={s.legend} aria-hidden="true">
        {supports.map((label, i) => (
          <span key={label}>
            <i data-support={i} />
            {label}
          </span>
        ))}
      </div>
      {examples.map(({ skill, counts }) => (
        <div key={skill}>
          <strong>{skill}</strong>
          <div className={s.bars}>
            {counts.map((n, i) => (
              <span key={supports[i]} style={{ flex: n }} data-support={i}>
                <span className={s.sr}>{supports[i]} </span>
                {n}
              </span>
            ))}
          </div>
        </div>
      ))}
      <p>
        Each number counts a learning action. It shows how much help was used.
      </p>
      <small>
        Alex is fictional. This example is separate from the pilot and your
        answers here.
      </small>
    </article>
  );
}

function Overview() {
  return (
    <>
      <Intro
        label="The Aivo platform"
        title="One lesson,"
        accent="three perspectives."
        description="A child practices a skill. A parent sees where a hint helped. A teacher can use that example to plan the next question."
        image={
          <Image
            unoptimized
            priority
            src="/gate3/early-primary.webp"
            width={1000}
            height={667}
            alt="A young reader with blue glasses exploring an illustrated book."
          />
        }
      >
        <Action primary href="/platform/tour">
          Take the tour
        </Action>
        <Action href="/tutors">Meet the tutors</Action>
      </Intro>
      <Rail
        items={{
          "learner-profile": "Learner profile",
          insights: "Insights",
          teams: "Learning team",
          "iep-support": "IEP support",
          focus: "Focus",
        }}
      />
      <Section title="What goes into a learner profile?" id="learner-profile">
        <p className={s.center}>
          Aivo calls the learner profile the Virtual Brain. Here’s how a family
          might distinguish a lesson result from an observation at home.
        </p>
        <ProfileExample />
        <div className={s.actions}>
          <Action href="/trust/ai-governance">
            How families review and correct entries
          </Action>
        </div>
      </Section>
      <Section title="From one answer to a pattern" id="insights" tone="sage">
        <div className={s.pair}>
          <div>
            <h3>Look at what changed.</h3>
            <p>
              Imagine Alex solved three fraction problems independently, used a
              prompt twice and watched one demonstration. A total score would
              hide those differences.
            </p>
            <div className={s.actions}>
              <Action href="/platform/tour#report">
                Read the sample report
              </Action>
            </div>
          </div>
          <SampleReport />
        </div>
      </Section>
      <Section title="A shared starting point" id="teams">
        <div className={s.pair}>
          <Image
            unoptimized
            src="/gate3/middle.webp"
            alt="A middle-school student comparing colored tiles on a desk."
            width={1000}
            height={667}
          />
          <div>
            <h3>Start the conversation with an example.</h3>
            <p>
              Choose one piece of work to discuss. Ask what the learner tried,
              what support was useful and whether the next task should change.
            </p>
            <p>
              Before sharing any records, check who has permission to see them.
            </p>
            <div className={s.actions}>
              <Action href="/institutions/schools-districts">
                Explore school use
              </Action>
              <Action href="/trust/privacy-child-data">
                Review data access
              </Action>
            </div>
          </div>
        </div>
      </Section>
      <Section
        title="Preparing for an IEP meeting"
        id="iep-support"
        tone="cream"
      >
        <div className={s.center}>
          <p>
            Bring a work sample, a description of the prompt and your question
            for the team. Your child’s IEP team decides what belongs in the
            plan.
          </p>
          <div className={s.actions}>
            <Action primary href="/institutions/special-education">
              Choose questions for the team
            </Action>
            <Action href="/families#iep">Family questions</Action>
          </div>
        </div>
      </Section>
      <Section title="Is Focus available?" id="focus">
        <div className={s.center}>
          <p>
            Ask about the task and device you want to use before planning around
            Focus. Availability can depend on your device and account.
          </p>
          <div className={s.actions}>
            <a href="https://help.aivolearning.com/contact" className={s.link}>
              Ask the Help Center
            </a>
          </div>
        </div>
      </Section>
    </>
  );
}

function Tour() {
  return (
    <>
      <Intro
        label="Product tour"
        title="Try the lesson."
        accent="Then see the report."
        description="Start with equal shares, try a fraction comparison and see what a parent might ask next."
      >
        <Action primary href="#lesson">
          Try Nova’s lesson
        </Action>
        <Action href="#report">See the parent view</Action>
      </Intro>
      <Rail
        items={{
          discovery: "Discovery",
          lesson: "Lesson",
          "compare-fractions": "Compare fractions",
          report: "Report",
          team: "Learning team",
        }}
      />
      <Section title="What can your child already do?" id="discovery">
        <div className={s.pair}>
          <Image
            unoptimized
            src="/gate3/elementary.webp"
            width={1000}
            height={667}
            alt="An elementary student writing in a notebook beside a tablet."
          />
          <div>
            <p className={s.kicker}>Discovery</p>
            <h3>Start with something familiar.</h3>
            <p>
              Ask your child to share a sandwich between two people. Watch where
              they make the first cut. What would they do differently if two
              friends joined them?
            </p>
            <div className={s.actions}>
              <Action href="/families/get-started">
                Start a free assessment
              </Action>
            </div>
          </div>
        </div>
      </Section>
      <Section title="Practice with Nova" id="lesson" tone="lavender">
        <div className={s.pair}>
          <div>
            <h3>How do you make equal parts?</h3>
            <p>
              Choose a number of shares and check your idea. Ask Nova for a
              hint, take a break or use the adult view to look back at the
              steps.
            </p>
            <p>
              <small>
                This six-step lesson runs in English. No account is needed.
              </small>
            </p>
          </div>
          <div className={s.lesson}>
            <div>
              <Image
                unoptimized
                width={1080}
                height={470}
                src="/gate3/tutors/share.webp"
                alt=""
              />
              <Image
                unoptimized
                width={225}
                height={322}
                src="/gate3/tutors/nova.webp"
                alt=""
              />
            </div>
            <div>
              <div>
                <strong>Math with Nova</strong>
                <h3>Share a sandwich</h3>
              </div>
              <LessonButton>Try a lesson</LessonButton>
            </div>
          </div>
        </div>
      </Section>
      <Section title="Which pizza has more left?" id="compare-fractions">
        <CompareFractions />
      </Section>
      <Section title="What helped Alex?" id="report" tone="sage">
        <div className={s.pair}>
          <SampleReport />
          <div>
            <h3>When did Alex need a prompt?</h3>
            <p>
              In this sample week, Alex worked independently more often on
              decimals than on fractions. Next time, try a new fraction problem
              and give Alex time to choose a strategy before offering a hint.
            </p>
            <div className={s.actions}>
              <Action primary href="/families">
                Open the family view
              </Action>
              <Action href="/family-experiences">Explore the pilot</Action>
            </div>
          </div>
        </div>
      </Section>
      <Section title="Talk it through together" id="team">
        <div className={s.center}>
          <p>
            Ask your child what made a difficult step easier. Compare that with
            the support their teacher sees working in class.
          </p>
          <div className={s.actions}>
            <Action href="/platform#teams">Meet the learning team</Action>
            <Action href="/tutors">Explore the tutor directory</Action>
          </div>
        </div>
      </Section>
    </>
  );
}

// Match the production registry by slug. A new tutor needs a portrait and a reviewed prompt.
const profiles = TUTORS.flatMap(({ slug, name, subject }, i) => {
  const item = activities[slug];
  return item
    ? [
        {
          slug,
          name,
          subject,
          tone: i % 4,
          group: item.group,
          title: item.title,
        },
      ]
    : [];
});

function TutorDirectory() {
  return (
    <>
      <Intro
        label="Tutor directory"
        title="Meet the"
        accent="Aivo tutors."
        description="Choose a subject to find an activity you can try together. Each profile includes a question to ask and a way to help if your child gets stuck."
      />
      <Section id="tutDirectory">
        <Directory profiles={profiles} />
      </Section>
      <Section title="See a lesson in action" tone="sage">
        <div className={s.center}>
          <p>
            Explore a guided activity and see the work a parent can review
            afterward.
          </p>
          <div className={s.actions}>
            <Action href="/platform/tour" primary>
              Explore the product tour
            </Action>
          </div>
        </div>
      </Section>
    </>
  );
}

function Tutor({ slug }: { slug: string }) {
  const index = profiles.findIndex((profile) => profile.slug === slug);
  const item = activities[slug];
  if (index < 0 || !item) notFound();
  const tutor = profiles[index];
  const next = profiles[(index + 1) % profiles.length];
  return (
    <>
      <Intro label={tutor.subject} title="Meet" accent={tutor.name + "."}>
        <Action href="/tutors">All tutors</Action>
      </Intro>
      <Section id="tutPractice">
        <div className={s.feature}>
          <Portrait slug={slug} tone={tutor.tone} />
          <div>
            <p className={s.kicker}>Activity to try together</p>
            <h2>{item.title}</h2>
            <p>{item.body}</p>
            <blockquote>“{item.question}”</blockquote>
            <details>
              <summary>Show a hint</summary>
              <p>{item.hint}</p>
            </details>
            {slug === "echo" && (
              <p className={s.note}>
                Live speech assessment is unavailable. This is a conversation
                activity for home or school.
              </p>
            )}
          </div>
        </div>
      </Section>
      <Section title="Inside a guided lesson" tone="sage">
        <div className={s.center}>
          <p>
            These examples are for practice with an adult. The tour shows how a
            guided math lesson works in Aivo.
          </p>
          <div className={s.actions}>
            <Action primary href="/platform/tour">
              Explore the lesson
            </Action>
            <Action href="/families">View the parent report</Action>
          </div>
        </div>
      </Section>
      <nav className={s.browse} aria-label="Browse tutors">
        <Action href="/tutors">Browse all tutors</Action>
        <Action href={"/tutors/" + next.slug}>Meet {next.name}</Action>
      </nav>
    </>
  );
}

function Pad() {
  const { variants, waitlistEnabled } = AIVO_PAD_CONFIG;
  const finishes = variants.map(
    ({ id, name, swatch, accentSwatch, images }) => {
      const alias = images.hero
        .split("/")
        .pop()!
        .replace(/^hero-web-|\.png$/g, "");
      return {
        id,
        name,
        alias,
        image: `/gate3/pad/hero-web-${alias}.webp`,
        swatch: accentSwatch
          ? `linear-gradient(135deg,${swatch} 50%,${accentSwatch} 50%)`
          : swatch,
      };
    },
  );
  return (
    <>
      <section className={s.hero}>
        <div className={s.split}>
          <PadChooser finishes={finishes} waitlist={waitlistEnabled} />
        </div>
      </section>
      <Section title="What the preview shows">
        <div className={s.pair}>
          <Image
            unoptimized
            src="/gate3/pad/lifestyle-desk.webp"
            width={645}
            height={458}
            alt="A learner working on a multiplication task on the proposed tablet"
          />
          <div>
            <h3>Picture a lesson at home.</h3>
            <p>
              This illustration shows the tablet on a desk during a math
              problem. You can already try a sample activity here in your
              browser.
            </p>
            <div className={s.actions}>
              <Action primary href="/platform/tour#lesson">
                Try a lesson
              </Action>
            </div>
          </div>
        </div>
      </Section>
      <Section title="Common questions" id="questions" tone="cream">
        <div className={s.questions}>
          <details>
            <summary>Does choosing a color reserve it?</summary>
            <p>No. The color is a preference. Available finishes may change.</p>
          </details>
          <details>
            <summary>Can I join the waitlist?</summary>
            {waitlistEnabled ? (
              <p>
                Choose a color above and follow the link to the free waitlist.
                Joining the list does not place an order.
              </p>
            ) : (
              <p>The waitlist is currently closed.</p>
            )}
          </details>
          <details>
            <summary>Can I try a lesson without a tablet?</summary>
            <p>
              Yes.{" "}
              <Action href="/platform/tour#lesson">Open Nova’s lesson</Action>{" "}
              in your browser.
            </p>
          </details>
        </div>
      </Section>
    </>
  );
}

export default function Platform({
  path,
  locale,
}: {
  path: string;
  locale: string;
}) {
  let page: ReactNode;
  if (path === "/platform") page = <Overview />;
  else if (path === "/platform/tour") page = <Tour />;
  else if (path === "/aivo-pad") page = <Pad />;
  else if (path === "/tutors") page = <TutorDirectory />;
  else if (path.startsWith("/tutors/")) page = <Tutor slug={path.slice(8)} />;
  else notFound();
  return (
    <div className={s.root} lang="en" dir="ltr">
      {!locale.startsWith("en") && (
        <p className={s.note}>This page is currently available in English.</p>
      )}
      {page}
    </div>
  );
}
