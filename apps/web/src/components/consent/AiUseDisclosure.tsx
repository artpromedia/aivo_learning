"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

/**
 * The AI-use disclosure every enrollment consent shows above its agreement
 * line, and the one-time third-party-AI question repeats (product owner
 * decision 2026-12-03; lib/consent/enrollment-ai-consent.ts). The wording is
 * versioned by AI_DISCLOSURE_TEXT_VERSION, which each grant records in its
 * evidenceRef. Styling is the caller's; the text and its order are not.
 */
export const AI_USE_DISCLOSURE_LINES = ["lessons", "sources", "provider", "permission"] as const;

export function AiUseDisclosure({
  className,
  headingClassName,
  listClassName,
  itemClassName,
  headingLevel = 2,
}: {
  className?: string;
  headingClassName?: string;
  listClassName?: string;
  itemClassName?: string;
  /** Document outline level of the "How AI is used" heading. */
  headingLevel?: 2 | 3;
}) {
  const t = useTranslations("parent.aiConsent.disclosure");
  const headingId = React.useId();
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return (
    <section data-testid="ai-use-disclosure" aria-labelledby={headingId} className={className}>
      <Heading id={headingId} className={headingClassName}>
        {t("heading")}
      </Heading>
      <ul className={listClassName}>
        {AI_USE_DISCLOSURE_LINES.map((line) => (
          <li key={line} className={itemClassName}>
            {t(line)}
          </li>
        ))}
      </ul>
    </section>
  );
}
