import { getLocale, getTranslations } from "next-intl/server";
import type { LegalKey } from "@/content/legal/publication";
import { dirForLocale } from "@/i18n/config";
import { LegalDocumentPage } from "./LegalDocumentPage";
import styles from "./LegalDocument.module.css";

const questions = [
  ["q1t", "q1b", "§5–7", "#5"],
  ["q2t", "q2b", "§11", "#11"],
  ["q3t", "q3b", "§12", "#12"],
  ["q4t", "q4b", "§15–16", "#15"],
  ["q5t", "q5b", "§3", "#3"],
  ["q6t", "q6b", "§26", "#26"],
] as const;

async function PrivacyIntro() {
  const t = await getTranslations("legalX.privacy");
  return (
    <div>
      <strong>{t("eyebrow")}</strong>
      <h1>{t("headline")}</h1>
      <p>{t("lead")}</p>
    </div>
  );
}

async function PrivacyQuestions() {
  const t = await getTranslations("legalX.privacy");
  return (
    <>
      <div className={styles.notice}>
        <strong>{t("accessTitle")}</strong>
        <p>{t("accessBody")}</p>
        <p>{t("accessNote")}</p>
      </div>
      <div>
        <strong>{t("questionsTitle")}</strong>
        <div className={styles.questions}>
          {questions.map(([title, body, ref, href]) => (
            <a href={href} key={href}>
              <strong>{t(title)}</strong>
              <p>
                {t(body, { email: "compliance@aivolearning.com" })}{" "}
                <bdi dir="ltr">→ {ref}</bdi>
              </p>
            </a>
          ))}
        </div>
      </div>
    </>
  );
}

/** The reader checks publication and validates the markdown before it emits either slot. */
export async function LegalDocument({ pageKey }: { pageKey: LegalKey }) {
  const locale = await getLocale();
  return (
    <div className={styles.page} lang={locale} dir={dirForLocale(locale)}>
      <LegalDocumentPage
        pageKey={pageKey}
        appearance="public"
        intro={pageKey === "privacy" ? <PrivacyIntro /> : undefined}
        afterVersion={pageKey === "privacy" ? <PrivacyQuestions /> : undefined}
      />
    </div>
  );
}
