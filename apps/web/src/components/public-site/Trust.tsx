import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { defaultLocale, dirForLocale, isValidLocale, localePath } from "@/i18n/config";
import { readGovernedPublicClaim, type PublicClaimReadResult } from "@/lib/marketing/public-site-reads";
import { PilotSummary } from "./Experiences";
import messages from "./Trust.messages.json";
import styles from "./Trust.module.css";

export function trustLabels(locale: string) {
  return messages[isValidLocale(locale) ? locale : defaultLocale];
}

// The registry supplies approved English text and any required disclosure together.
// A review date alone does not withdraw a claim (D15, owner's second set of answers).
function Claim({ claim }: { claim: Extract<PublicClaimReadResult, { status: "available" }> }) {
  return (
    <div lang="en" dir="ltr" data-claim-id={process.env.NODE_ENV !== "production" ? claim.claimId : undefined}>
      <p>{claim.text}</p>
      {claim.disclosure && <p className={styles.disclosure}>{claim.disclosure}</p>}
    </div>
  );
}

export function TrustOverview({ locale }: { locale: string }) {
  const t = trustLabels(locale);
  const model = readGovernedPublicClaim("model-disclosure");
  const signals = readGovernedPublicClaim("no-emotion-inference");
  const directory = [
    ["/trust/privacy-child-data", t.childData, "your-controls"],
    ["/trust/security", t.security],
    ["/trust/accessibility", t.accessibility],
    ["/trust/ai-governance", t.ai],
    ["/trust/subprocessors", t.providers, "subprocessors"],
    ["/trust/evidence", t.evidence],
    ["/family-experiences", t.experiences],
    ["/legal", t.legal],
    ["/privacy", t.policy],
    ["/platform/tour#preview", t.preview],
    ["https://help.aivolearning.com/status", t.status, "reliability"],
  ] as const;

  return (
    <div className={styles.trust} lang={locale} dir={dirForLocale(locale)}>
      <section id="ai-governance" className={styles.intro}>
        {model.status === "available" ? (
          <>
            <strong>{t.trust}</strong>
            <h1>{t.lesson}</h1>
            <Claim claim={model} />
          </>
        ) : <h1>{t.title}</h1>}
        <div className={styles.actions}>
          <a href="#pilot-summary" className={styles.primary}>{t.pilot}</a>
          <Link href={localePath(locale, "/trust/accessibility")}>{t.accessibility}</Link>
        </div>
      </section>

      {signals.status === "available" && (
        <section className={styles.panel}>
          <h2>{t.signals}</h2>
          <Claim claim={signals} />
        </section>
      )}

      <div id="research" className={styles.research}>
        <PilotSummary locale={locale} />
      </div>

      <nav aria-labelledby="assurance" className={styles.directory}>
        <h2 id="assurance">{t.title}</h2>
        <ul>
          {directory.map(([href, label, id]) => (
            <li key={href} id={id}>
              <Link href={href.startsWith("/") ? localePath(locale, href) : href}>
                {label}<ArrowRight aria-hidden size={19} />
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <section id="contact" className={styles.panel}>
        <h2>{t.contact}</h2>
        <p>{t.warning}</p>
        <div className={styles.contacts}>
          <div id="dpa">
            <h3>{t.agreements}</h3>
            <a href="mailto:compliance@aivolearning.com" dir="ltr">compliance@aivolearning.com</a>
          </div>
          <div>
            <h3>{t.records}</h3>
            <a href="mailto:privacy@aivolearning.com" dir="ltr">privacy@aivolearning.com</a>
          </div>
        </div>
        <a href="mailto:compliance@aivolearning.com?subject=Subscribe%20to%20subprocessor%20changes">
          {t.notifications}
        </a>
      </section>
    </div>
  );
}
