import * as React from "react";
import { AssessmentFAQ } from "./AssessmentFAQ";
import { EvidenceTrustSection } from "./EvidenceTrustSection";

/**
 * Band 8 of 8 — FAQ / trust entry points (D01 §1 "Homepage").
 *
 * One band, two blocks: the family FAQ (native <details>, with the repeated
 * instrumented free-assessment CTA) followed by the evidence-and-trust block
 * whose assurance chips render their real, flag-governed status — "in
 * progress" and "planned" at the conservative defaults, never a completion
 * badge. Both blocks are plain divs so this section is the single landmark.
 *
 * `async` on purpose: the page tree is resolved server-side block by block,
 * and each child block is itself an async server component.
 */
export async function FaqTrustSection() {
  return (
    <section data-testid="home-band-faq-trust" className="@container bg-card">
      <AssessmentFAQ />
      <EvidenceTrustSection />
    </section>
  );
}
