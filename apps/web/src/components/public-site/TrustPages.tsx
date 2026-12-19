import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { ReopenConsentButton } from "@/components/marketing/ConsentBanner";
import { LEGAL_PUBLICATION } from "@/content/legal/publication";
import { dirForLocale, localePath } from "@/i18n/config";
import { readGovernedPublicClaim } from "@/lib/marketing/public-site-reads";
import { trustLabels } from "./Trust";
import base from "./Trust.module.css";
import styles from "./TrustPages.module.css";

type Props = { locale: string };

function Page({ locale, children }: Props & { children: ReactNode }) {
  return (
    <div lang={locale} dir={dirForLocale(locale)}>
      <div className={`${base.trust} ${styles.page}`} lang="en" dir="ltr">
        {children}
      </div>
    </div>
  );
}

function DisclosureIntro({ locale, label, title }: Props & { label: string; title: string }) {
  const model = readGovernedPublicClaim("model-disclosure");
  return (
    <header className={base.intro}>
      {model.status === "available" ? (
        <>
          <strong>{label}</strong>
          <h1>{title}</h1>
          <div lang="en" dir="ltr" data-claim-id={process.env.NODE_ENV !== "production" ? model.claimId : undefined}>
            <p>{model.text}</p>
            {model.disclosure && <p className={base.disclosure}>{model.disclosure}</p>}
          </div>
        </>
      ) : (
        <h1 lang={locale} dir={dirForLocale(locale)}>{trustLabels(locale).title}</h1>
      )}
    </header>
  );
}

export function TrustUnavailable({ locale }: Props) {
  return (
    <Page locale={locale}>
      <header className={base.intro}>
        <strong>Aivo Learning</strong>
        <h1>Trust Center update</h1>
        <p>Please contact compliance@aivolearning.com for current information.</p>
      </header>
    </Page>
  );
}

function Contact() {
  return (
    <section id="contact" className={base.panel}>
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

export function TrustAiGovernance({ locale }: Props) {
  if (LEGAL_PUBLICATION.trust.status !== "published") return <TrustUnavailable locale={locale} />;
  return (
    <Page locale={locale}>
      <DisclosureIntro locale={locale} label="AI governance" title="Who interacts with learners?" />
      <section id="ai-governance" className={base.panel}>
        <h2>How does a lesson change?</h2>
        <p>
          The learning engine uses observable actions such as an answer, a request for a hint or a
          break. A parent or teacher can compare independent work with work completed with help.
        </p>
        <p>
          Private learner records and material derived from them stay out of shared model training.
          Aivo does not use one child’s record to personalize another child’s lessons.
        </p>
        <div className={base.actions}>
          <Link className={base.primary} href={localePath(locale, "/platform/tour#lesson")}>Try a sample lesson</Link>
        </div>
      </section>
      <Contact />
    </Page>
  );
}

export function TrustChildData({ locale }: Props) {
  if (LEGAL_PUBLICATION.trust.status !== "published") return <TrustUnavailable locale={locale} />;
  return (
    <Page locale={locale}>
      <header className={base.intro}>
        <strong>Privacy and child data</strong>
        <h1>Your child’s learning record.</h1>
        <p>The Virtual Brain is a learner profile. It brings together practice results and information shared by the adults supporting a learner.</p>
      </header>
      <section id="your-controls" className={base.panel}>
        <h2>How do I review a record?</h2>
        <p>
          Use the parent privacy settings to review, correct, export or request deletion of a learner’s
          profile. For records managed by a school, start with your school’s records contact.
        </p>
        <div className={base.actions}>
          <Link className={base.primary} href={localePath(locale, "/privacy")}>Read the privacy policy</Link>
        </div>
      </section>
      <Contact />
    </Page>
  );
}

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

const columns = ["Data processed", "Region", "Retention"] as const;

export function TrustProviders({ locale }: Props) {
  if (LEGAL_PUBLICATION.trust.status !== "published") return <TrustUnavailable locale={locale} />;
  return (
    <Page locale={locale}>
      <DisclosureIntro locale={locale} label="Trust Center" title="Aivo’s service providers." />
      <section id="subprocessors" className={base.panel}>
        <h2 id="provider-heading">Who provides each service?</h2>
        <div className={styles.table}>
          <table role="table" aria-labelledby="provider-heading">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">Service providers</th>
                {columns.map(label => <th key={label} role="columnheader" scope="col">{label}</th>)}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {providers.map(([name, purpose, data, region, retention]) => (
                <tr key={name} role="row">
                  <th role="rowheader" scope="row">
                    {name}
                    <span>{purpose}</span>
                    <span><CheckCircle2 size={17} aria-hidden /> Verified</span>
                  </th>
                  {[data, region, retention].map((value, i) => (
                    <td role="cell" key={columns[i]}>
                      <span aria-hidden="true">{columns[i]}</span>
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Schools and districts can ask for notices about provider changes by emailing{" "}
          <a href="mailto:compliance@aivolearning.com?subject=Subscribe%20to%20subprocessor%20changes">
            compliance@aivolearning.com
          </a>
          .
        </p>
      </section>
      <Contact />
    </Page>
  );
}

export function LegalHub({ locale }: Props) {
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
    <Page locale={locale}>
      <header className={base.intro}>
        <strong>Aivo Learning</strong>
        <h1>Legal documents.</h1>
        <p>Find a policy, check when it changed or manage your cookie choices.</p>
      </header>
      <nav aria-labelledby="policies" className={base.directory}>
        <h2 id="policies">Policies and account controls</h2>
        <ul>
          {docs.map(([key, name, topic]) => {
            const record = LEGAL_PUBLICATION[key];
            if (record.status !== "published") return null;
            const href = key === "security" || key === "accessibility" ? "/trust/" + key + "#statement" : "/" + key;
            return (
              <li key={key}>
                <Link href={localePath(locale, href)}>
                  <div>
                    <h3>{name}</h3>
                    <p>{topic} · <span className={styles.date}>{record.lastUpdated}</span></p>
                  </div>
                  <ArrowRight aria-hidden size={20} />
                </Link>
              </li>
            );
          })}
        </ul>
        <ReopenConsentButton label="Cookie choices" />
      </nav>
      <Contact />
    </Page>
  );
}
