import * as React from "react";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { Page } from "@mobile/components/learning-experience/ui";
import { PortfolioEntries } from "@mobile/components/learning-experience/PortfolioEntries";

/** Work the active learner chose to share with this grown-up (web /parent/portfolio). */
export function ParentPortfolio() {
  const t = useTranslations("learningExperience");
  const { activeLearnerId } = useApp();
  // No learner picked yet → null, and PortfolioEntries issues no read.
  return <Page title={t("portfolio.sharedWork")}>
    <PortfolioEntries parent learnerId={activeLearnerId ?? null} />
  </Page>;
}
