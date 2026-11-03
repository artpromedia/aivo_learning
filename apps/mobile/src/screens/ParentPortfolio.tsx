import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { ParentPage } from "@mobile/components/mobile-parent";
import { PortfolioEntries } from "@mobile/components/learning-experience/PortfolioEntries";

/** Work the active learner chose to share with this grown-up (web /parent/portfolio). */
export function ParentPortfolio() {
  const t = useTranslations("learningExperience");
  const { activeLearnerId } = useApp();

  return (
    <ParentPage title={t("portfolio.sharedWork")}>
      <PortfolioEntries parent learnerId={activeLearnerId ?? null} />
    </ParentPage>
  );
}
