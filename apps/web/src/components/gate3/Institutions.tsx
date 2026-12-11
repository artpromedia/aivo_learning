"use client";

import { lazy, Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, BookOpen, HeartHandshake, Landmark, MessageCircle, Users } from "lucide-react";
import { goals, partners, support } from "./institutionsContent";
import LessonButton from "./LessonButton";
import s from "./Institutions.module.css";

const InstitutionsIntake = lazy(() => import("./institutionsIntake"));
const school = "/institutions/schools-districts";
const discovery = "/institutions/discovery";
const special = "/institutions/special-education";
const enquiry = "/partners/enquiry";
const steps = [
  [
    "Choose a small starting group",
    "Ask a teacher and a school leader to agree on the grade band, class routine and question they want to test.",
  ],
  [
    "Check access with IT",
    "Walk through the devices and sign-in process. Confirm rostering, accessibility and data handling before sharing any records.",
  ],
  [
    "Include families",
    "Decide who explains the pilot, how permissions will be handled and where families can ask questions.",
  ],
  [
    "Set a review date",
    "Bring classroom observations and staff feedback. Agree on what would justify continuing, revising or stopping the pilot.",
  ],
];
const images = {
  "high-school": "A high-school student studying a wooden bridge model.",
  "early-primary": "A young reader with blue glasses exploring an illustrated book.",
  middle: "A middle-school student comparing colored tiles on a desk.",
};
const icons = {
  "heart-handshake": HeartHandshake,
  users: Users,
  landmark: Landmark,
  "book-open": BookOpen,
  "message-circle": MessageCircle,
};

function Hero({
  eyebrow,
  title,
  accent,
  body,
  photo,
  children,
}: {
  eyebrow: string;
  title: string;
  accent: string;
  body: string;
  photo?: keyof typeof images;
  children?: ReactNode;
}) {
  return (
    <section className={s.hero}>
      <div className={photo ? s.spread : s.center}>
        <div>
          <p className={s.label}>{eyebrow}</p>
          <h1>
            {title} <em>{accent}</em>
          </h1>
          <p className={s.intro}>{body}</p>
          {children && <div className={s.actions}>{children}</div>}
        </div>
        {photo && (
          <div className={s.cover}>
            <Image
              src={`/gate3/${photo}.webp`}
              alt={images[photo]}
              width={1000}
              height={667}
              priority
              unoptimized
            />
          </div>
        )}
      </div>
    </section>
  );
}

function Band({
  id,
  title,
  skin,
  children,
}: {
  id?: string;
  title?: string;
  skin?: "cream" | "sage";
  children: ReactNode;
}) {
  return (
    <section id={id} className={s.band} data-skin={skin}>
      <div className={s.measure}>
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </section>
  );
}

function Schools() {
  const [index, setIndex] = useState(0);
  const goal = goals[index];
  return (
    <>
      <Hero
        eyebrow="Schools & districts"
        title="What would a pilot look like"
        accent="in your school?"
        body="Pick a classroom question, decide what evidence would help and give teachers a say in the next step."
        photo="high-school"
      >
        <a href="#pilots" className={s.button}>
          Plan a pilot
        </a>
        <Link href="/trust/evidence">See pilot evidence</Link>
      </Hero>
      <nav className={s.rail} aria-label="School planning">
        <a href="#pilots">Pilot planning</a>
        <a href="#implementation">Implementation</a>
        <a href="#cost">Cost and purchasing</a>
        <Link href={special}>Special education</Link>
      </nav>
      <Band id="pilots" title="Choose a question to explore">
        <div className={s.plan}>
          <div className={s.choices} role="group" aria-label="Pilot focus">
            {goals.map((item, i) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
                aria-controls="pilot-plan"
              >
                {item.title}
              </button>
            ))}
          </div>
          <div className={s.card} id="pilot-plan" aria-live="polite" aria-atomic="true">
            <p className={s.label}>Sample pilot question</p>
            <h3>{goal.question}</h3>
            <div className={s.pair}>
              <div>
                <h4>Try it in class</h4>
                <p>{goal.task}</p>
              </div>
              <div>
                <h4>What to observe</h4>
                <p>{goal.observation}</p>
              </div>
            </div>
            <Link className={s.button} href={`${discovery}?topic=${goal.id}#intake`}>
              Discuss this pilot
            </Link>
          </div>
        </div>
        <p className={s.tail}>
          Looking for an example? <Link href="/family-experiences">Explore the 12-week pilot</Link>
        </p>
      </Band>
      <Band id="implementation" title="Before the first lesson" skin="sage">
        <div className={s.split}>
          <Image
            className={s.photo}
            src="/gate3/elementary.webp"
            alt="An elementary student writing in a notebook beside a tablet."
            width={1000}
            height={667}
            unoptimized
          />
          <ol className={s.steps}>
            {steps.map(([heading, detail]) => (
              <li key={heading}>
                <h3>{heading}</h3>
                <p>{detail}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className={s.links}>
          <Link href="/trust/security">Security</Link>
          <Link href="/trust/privacy-child-data">Learner privacy</Link>
          <Link href="/trust/accessibility">Accessibility</Link>
        </div>
      </Band>
      <Band id="cost" title="What would it cost?" skin="cream">
        <p className={s.copy}>
          For a school estimate, share the approximate number of learners and sites, your target term and the
          support your team will need. Ask for separate figures for the pilot and any wider rollout.
        </p>
        <div className={s.links}>
          <Link href={discovery} className={s.button}>
            Discuss school pricing
          </Link>
          <Link href="/families/pricing">Looking for family plans?</Link>
        </div>
      </Band>
    </>
  );
}

function SpecialEducation() {
  const [ids, setIds] = useState<string[]>([]);
  return (
    <>
      <Hero
        eyebrow="Special education"
        title="Start with the task"
        accent="a student wants to do."
        body="A prompt that helps with reading may get in the way during math. Bring the activity, device and response method you want to explore. Leave individual records out of the conversation."
        photo="early-primary"
      >
        <a href="#questions" className={s.button}>
          Choose questions
        </a>
        <Link href="/trust/evidence">Review pilot evidence</Link>
      </Hero>
      <Band id="questions" title="Prepare a conversation with your team">
        <div className={s.support}>
          <div>
            <p className={s.label}>Meeting guide</p>
            <h3>What would you like to check?</h3>
            <p>
              Select the questions that matter to your team. You can edit them before reviewing a school
              enquiry.
            </p>
            <p className={s.count} aria-live="polite">
              {ids.length} of {support.length} selected
            </p>
            {/* One control in both states: with nothing selected it stays in
                place, announced as unavailable, and does not navigate. */}
            <Link
              className={s.button}
              href={`${discovery}?questions=${ids.join(",")}#intake`}
              aria-disabled={ids.length ? undefined : true}
              tabIndex={ids.length ? undefined : -1}
              onClick={(event) => {
                if (!ids.length) event.preventDefault();
              }}
            >
              Use selected questions
            </Link>
          </div>
          <fieldset aria-label="Questions for a school enquiry">
            {support.map(({ id, label, question }) => (
              <label key={id}>
                <input
                  type="checkbox"
                  checked={ids.includes(id)}
                  onChange={() =>
                    setIds((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]))
                  }
                />
                <span>
                  <strong>{label}</strong>
                  {question}
                </span>
              </label>
            ))}
          </fieldset>
        </div>
      </Band>
      <Band title="Try the same activity together" skin="sage">
        <p className={s.copy}>
          Open the sandwich lesson and try a hint or a break. As a team, consider what you would need to check
          on your own devices before using the activity in class.
        </p>
        <div className={s.links}>
          <LessonButton className={s.button}>Try the English lesson</LessonButton>
          <Link href="/trust/accessibility">Read about accessibility</Link>
          <Link href={discovery}>Talk to Aivo</Link>
        </div>
      </Band>
    </>
  );
}

function Partners() {
  return (
    <>
      <Hero
        eyebrow="Partners"
        title="What could we do"
        accent="together?"
        photo="middle"
        body="Tell us about the families you work with and the question you want to explore. Choose the conversation closest to your work."
      >
        <a href="#paths" className={s.button}>
          Explore partnerships
        </a>
        <Link href={enquiry}>Make an enquiry</Link>
      </Hero>
      <Band id="paths" title="Find your starting point">
        <div className={s.directory}>
          <nav aria-label="Partnership types">
            {partners.map(({ id, label, icon }) => {
              const Icon = icons[icon];
              return (
                <a href={`#${id}`} key={id}>
                  <Icon aria-hidden size={22} />
                  <span>{label}</span>
                </a>
              );
            })}
          </nav>
          <div className={s.topics}>
            {partners.map(({ id, label, title, body }) => (
              <article key={id} id={id}>
                <p className={s.label}>{label}</p>
                <h3>{title}</h3>
                <p>{body}</p>
                <Link
                  href={`${enquiry}?topic=${id}#intake`}
                  aria-label={`Start this conversation about ${label.toLowerCase()}`}
                >
                  Start this conversation <ArrowRight size={22} aria-hidden />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </Band>
      <Band title="Planning a school pilot instead?" skin="cream">
        <div className={s.links}>
          <Link href={school} className={s.button}>
            Explore school planning
          </Link>
          <Link href="/trust/evidence">Review the evidence</Link>
        </div>
      </Band>
    </>
  );
}

function RequestPage({ partner }: { partner: boolean }) {
  return (
    <>
      <Hero
        eyebrow={partner ? "Partner enquiry" : "School discovery"}
        title={partner ? "Tell us about" : "What would you like"}
        accent={partner ? "your project." : "to explore?"}
        body={
          partner
            ? "Describe your organization and the collaboration you have in mind. Aivo will review your request before any partnership is agreed."
            : "Share a question for a school conversation. You can review your request before sending it. A meeting still needs to be scheduled."
        }
      />
      <Band id="intake">
        <div className={s.intake}>
          <aside>
            <p className={s.label}>Before you start</p>
            <h2>What to bring to a conversation</h2>
            <ul>
              {(partner
                ? [
                    "The community your organization serves",
                    "What you hope to contribute",
                    "Who would review a proposal",
                  ]
                : [
                    "Grade bands and approximate group size",
                    "One classroom challenge you want to explore",
                    "Your review process, budget and timing",
                  ]
              ).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <Link href={partner ? "/partners" : school}>
              {partner ? "Compare partnership types" : "Explore school planning"}
            </Link>
          </aside>
          <div className={s.paper}>
            <h2>Organization details</h2>
            <Suspense fallback={<p role="status">Loading the request form…</p>}>
              <InstitutionsIntake partner={partner} />
            </Suspense>
          </div>
        </div>
      </Band>
    </>
  );
}

export default function Institutions({ path }: { path: string; locale: string }) {
  return (
    <div className={s.page} lang="en" dir="ltr">
      {path === school && <Schools />}
      {path === special && <SpecialEducation />}
      {path === "/partners" && <Partners />}
      {(path === discovery || path === enquiry) && <RequestPage partner={path === enquiry} />}
    </div>
  );
}
