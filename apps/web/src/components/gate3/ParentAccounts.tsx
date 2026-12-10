import "server-only";
import { getPublicFamilyExperiencesProjection } from "@aivo/case-study-kit/publicProjection";
import { getFamilyExperiencesPublication } from "@/server/marketing/family-experiences";
import styles from "./PublicPages.module.css";

// The publication check and withdrawals both run on the server. Neither the
// source payload nor the consent registry is a prop to the interactive chart.
export default function ParentAccounts() {
  getFamilyExperiencesPublication("marketing_web");
  const { testimonials } = getPublicFamilyExperiencesProjection({
    channel: "web_testimonials",
    withdrawnIds: (process.env.AIVO_WITHDRAWN_TESTIMONIAL_IDS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  });
  return (
    <div className={styles.page} lang="en" dir="ltr">
      <section id="parent-accounts" className={styles.cream}>
        <h2>Parents in the pilot</h2>
        {testimonials.length ? testimonials.map((account) => (
          <figure key={account.id}>
            <blockquote><p>{account.quote}</p></blockquote>
            <figcaption>{account.attribution}</figcaption>
            {account.materialConnectionDisclosure && <p>{account.materialConnectionDisclosure}</p>}
          </figure>
        )) : <p>Parent accounts appear here only when a family has given permission to share them.</p>}
      </section>
    </div>
  );
}
