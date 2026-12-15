import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { LEGAL_PUBLICATION } from "@/content/legal/publication";
import { ReopenConsentButton } from "@/components/marketing/ConsentBanner";
import s from "./PublicPages.module.css";

const providers = [
  [
    "Amazon Web Services, Inc.",
    "Hosting and storage",
    "Encrypted service data",
    "US East and West",
    "Contract term plus 30 days for deletion",
  ],
  [
    "Stripe, Inc.",
    "Payments",
    "Billing contact and payment details",
    "US",
    "As required by financial regulations",
  ],
  [
    "Twilio Inc. (SendGrid)",
    "All Aivo email",
    "Email addresses and message content",
    "US",
    "30 days of logs",
  ],
  [
    "Functional Software, Inc. (Sentry)",
    "Error monitoring",
    "Diagnostics with personal information removed before sending",
    "US",
    "90 days",
  ],
  [
    "Expo (650 Industries, Inc.)",
    "Mobile notifications",
    "Device push tokens",
    "US",
    "Until the device unregisters",
  ],
] as const;

const model =
  "The Aivo Adaptive Learning Engine decides what to teach, how to adapt it, and which approved supports to use. Tutor dialogue and lesson text are generated through contracted model providers. Aivo does not operate a proprietary foundation model in production.";

function Heading({
  label,
  title,
  accent,
  text,
}: {
  label: string;
  title: string;
  accent: string;
  text: string;
}) {
  return (
    <div className={s.intro}>
      <strong>{label}</strong>
      <h1>
        {title} <em>{accent}</em>
      </h1>
      <p>{text}</p>
    </div>
  );
}

function List({ rows }: { rows: readonly (readonly [string, string, string])[] }) {
  return (
    <div className={s.list}>
      {rows.map(([name, description, url]) => (
        <Link key={url} href={url}>
          <div>
            <h3>{name}</h3>
            <p>{description}</p>
          </div>
          <ArrowRight aria-hidden />
        </Link>
      ))}
    </div>
  );
}

function Providers() {
  return (
    <section id="subprocessors">
      <h2>Who provides each service?</h2>
      <div className={s.providers}>
        {providers.map(([name, purpose, data, region, retention]) => (
          <details key={name}>
            <summary>
              <span>
                <b>{name}</b>
                <small>{purpose}</small>
              </span>
              <span className={s.verified}>
                <CheckCircle2 size={17} aria-hidden />
                Verified
              </span>
            </summary>
            <dl>
              {[
                ["Data processed", data],
                ["Region", region],
                ["Retention", retention],
              ].map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </details>
        ))}
      </div>
      <p>
        Schools and districts can ask for notices about provider changes by emailing{" "}
        <a href="mailto:compliance@aivolearning.com?subject=Subscribe%20to%20subprocessor%20changes">
          compliance@aivolearning.com
        </a>
        .
      </p>
    </section>
  );
}

function Contact() {
  return (
    <section id="contact" className={s.sage}>
      <h2>Who can answer my question?</h2>
      <p id="dpa">
        For school data agreements and procurement, contact{" "}
        <a href="mailto:compliance@aivolearning.com">compliance@aivolearning.com</a>. For learner
        records, email <a href="mailto:privacy@aivolearning.com">privacy@aivolearning.com</a>. Please
        leave learner information out of the first message.
      </p>
    </section>
  );
}

export function Trust({ page = "home" }: { page?: "home" | "providers" | "ai" | "privacy" }) {
  if (LEGAL_PUBLICATION.trust.status !== "published")
    return (
      <div className={s.page}>
        <Heading
          label="Aivo Learning"
          title="Trust Center"
          accent="update"
          text="Please contact compliance@aivolearning.com for current information."
        />
      </div>
    );
  const home = page === "home";
  return (
    <div className={s.page} lang="en" dir="ltr">
      {home ? (
        <Heading
          label="Trust Center"
          title="How Aivo handles"
          accent="learner data."
          text="Find out what a learner shares, how AI supports practice and where to ask about your child’s records."
        />
      ) : page === "ai" ? (
        <Heading label="AI governance" title="Who interacts" accent="with learners?" text={model} />
      ) : page === "providers" ? (
        <Heading label="Trust Center" title="Aivo’s service" accent="providers." text={model} />
      ) : (
        <Heading
          label="Privacy and child data"
          title="Your child’s"
          accent="learning record."
          text="The Virtual Brain is a learner profile. It brings together practice results and information shared by the adults supporting a learner."
        />
      )}
      {home && (
        <section id="assurance">
          <h2>Explore the Trust Center</h2>
          <List
            rows={[
              [
                "Privacy and child data",
                "Review your child’s information and request a correction.",
                "/trust/privacy-child-data",
              ],
              ["Security", "Check safeguards and the status of security reviews.", "/trust/security"],
              ["Accessibility", "Review access options and known limitations.", "/trust/accessibility"],
              [
                "AI governance",
                "Understand what the Aivo Adaptive Learning Engine does in a lesson.",
                "/trust/ai-governance",
              ],
              [
                "Service providers",
                "See who handles email, hosting, payments and notifications.",
                "/trust/subprocessors",
              ],
              [
                "Pilot evidence",
                "Read the 12-week group figures and how to interpret them.",
                "/trust/evidence",
              ],
              ["Legal documents", "Find the policies that apply to your family or school.", "/legal"],
            ]}
          />
        </section>
      )}
      {(home || page === "ai") && (
        <section id="ai-governance" className={s.cream}>
          <h2>How does a lesson change?</h2>
          {home && <p>{model}</p>}
          <p>
            The learning engine uses observable actions such as an answer, a request for a hint or a
            break. A parent or teacher can compare independent work with work completed with help.
          </p>
          <p>
            Private learner records and material derived from them stay out of shared model training.
            Aivo does not use one child’s record to personalize another child’s lessons.
          </p>
          <Link href="/platform/tour#lesson">Try a sample lesson</Link>
        </section>
      )}
      {(home || page === "privacy") && (
        <section id="your-controls">
          <h2>How do I review a record?</h2>
          <p>
            Use the parent privacy settings to review, correct, export or request deletion of a learner’s
            profile. For records managed by a school, start with your school’s records contact.
          </p>
          <Link href="/privacy">Read the privacy policy</Link>
        </section>
      )}
      {(home || page === "providers") && <Providers />}
      {home && (
        <section id="research">
          <h2>Where can I check the evidence?</h2>
          <p>
            See the group averages from the 47 learners in Aivo’s pilot. You can also explore the six
            modeled examples separately.
          </p>
          <Link href="/family-experiences">Inside the pilot</Link>
          <p id="reliability">
            <a href="https://help.aivolearning.com/status">Check service status</a>
          </p>
        </section>
      )}
      <Contact />
    </div>
  );
}

export function Legal() {
  const docs = [
    ["privacy", "Privacy policy", "How Aivo handles personal information"],
    ["terms", "Terms of service", "Using an Aivo account and our services"],
    ["coppa", "Children’s privacy", "Information for parents and guardians"],
    ["ferpa", "School records", "How schools manage education records"],
    ["accessibility", "Accessibility statement", "Access options and known limitations"],
    ["security", "Security statement", "Safeguards and security contacts"],
    ["cookie", "Cookie policy", "How Aivo uses cookies"],
    ["delete-account", "Account deletion", "Steps to request deletion"],
  ] as const;
  return (
    <div className={s.page} lang="en" dir="ltr">
      <Heading
        label="Aivo Learning"
        title="Legal"
        accent="documents."
        text="Find a policy, check when it changed or manage your cookie choices."
      />
      <section>
        <h2>Policies and account controls</h2>
        <List
          rows={docs
            .filter(([key]) => LEGAL_PUBLICATION[key].status === "published")
            .map(([key, name, topic]) => [
              name,
              topic + " · " + LEGAL_PUBLICATION[key].lastUpdated,
              key === "security" || key === "accessibility" ? "/trust/" + key + "#statement" : "/" + key,
            ])}
        />
        <ReopenConsentButton label="Cookie choices" />
      </section>
      <Contact />
    </div>
  );
}

export function About() {
  return (
    <div className={s.page}>
      <div className={s.hero}>
        <div>
          <Heading
            label="About Aivo Learning"
            title="How did they get"
            accent="to that answer?"
            text="We build learning tools that show families and teachers what a child tried, what helped and what to try next."
          />
          <div className={s.actions}>
            <a href="#why">Why Aivo</a>
            <a href="#careers">Careers</a>
          </div>
        </div>
        <Image
          src="/gate3/middle.webp"
          width={1000}
          height={760}
          unoptimized
          priority
          alt="A student working on a lesson"
        />
      </div>
      <section id="why">
        <h2>Why we built Aivo</h2>
        <p>
          Two children fold a sheet of paper into quarters. One starts folding right away. The other asks
          to see an example. They both get there, but the next question you ask each child might be
          different.
        </p>
        <p>
          We designed Aivo to keep those details visible when families and teachers talk about a
          learner’s progress.
        </p>
      </section>
      <section className={s.sage}>
        <h2>See how Aivo works</h2>
        <List
          rows={[
            ["A lesson you can try", "Work through a fraction problem with Nova.", "/platform/tour"],
            [
              "What the pilot measured",
              "Review the results from 47 learners over 12 weeks.",
              "/trust/evidence",
            ],
            ["Learner information", "See who can review a record.", "/trust/privacy-child-data"],
          ]}
        />
      </section>
      <section id="careers">
        <h2>Careers at Aivo</h2>
        <p>
          Interested in working on education, design or technology at Aivo? Tell us which area you’d like
          to explore. Please leave résumés and personal documents out of your first message.
        </p>
        <Link href="/contact">Ask about a role</Link>
      </section>
    </div>
  );
}
