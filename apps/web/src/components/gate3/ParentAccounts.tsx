import "server-only";
import { getPublicFamilyExperiencesProjection } from "@aivo/case-study-kit/publicProjection";
import { getFamilyExperiencesPublication } from "@/server/marketing/family-experiences";
import type { FamilyExperiencesPublication } from "@aivo/case-study-kit/publication";
import styles from "./PublicPages.module.css";

// The publication check and withdrawals both run on the server. Neither the
// source payload nor the consent registry is a prop to the interactive chart.
type AccountCopy = {
  title: string;
  pending: string;
  accounts: FamilyExperiencesPublication["parentAccounts"];
};

export default function ParentAccounts({ localized }: { localized?: AccountCopy } = {}) {
  if (!localized) getFamilyExperiencesPublication("marketing_web");
  const { testimonials } = getPublicFamilyExperiencesProjection({
    channel: "web_testimonials",
    withdrawnIds: (process.env.AIVO_WITHDRAWN_TESTIMONIAL_IDS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  });
  // The current withdrawal list can only narrow the server's approved publication.
  const visible = localized ? testimonials.filter((item) => localized.accounts.some((approved) =>
    approved.id === item.id && approved.displayText === item.quote && approved.attribution === item.attribution,
  )) : testimonials;
  const section = (
      <section id="parent-accounts" className={localized ? undefined : styles.cream}>
        <h2>{localized?.title ?? "Parents in the pilot"}</h2>
        {visible.length ? visible.map((account) => (
          <figure key={account.id} lang={localized ? "en" : undefined} dir={localized ? "auto" : undefined}>
            <blockquote><p>{account.quote}</p></blockquote>
            <figcaption>{account.attribution}</figcaption>
            {account.materialConnectionDisclosure && <p>{account.materialConnectionDisclosure}</p>}
          </figure>
        )) : <p>{localized?.pending ?? "Parent accounts appear here only when a family has given permission to share them."}</p>}
      </section>
  );
  return localized ? section : <div className={styles.page} lang="en" dir="ltr">{section}</div>;
}
