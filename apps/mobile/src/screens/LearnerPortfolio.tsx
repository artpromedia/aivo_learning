import * as React from "react";
import { Text } from "react-native";
import { useSessionUserId } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { Page, lxStyles as styles } from "@mobile/components/learning-experience/ui";
import { PortfolioEntries } from "@mobile/components/learning-experience/PortfolioEntries";

/** The learner's own portfolio (web /learner/portfolio) — private by default. */
export function LearnerPortfolio() {
  const t = useTranslations("learningExperience");
  // Fail closed: the session hook throws outside an authenticated session, so
  // the portfolio is never read under an empty learner id.
  const learnerId = useSessionUserId();
  return <Page title={t("portfolio.title")}>
    <Text style={styles.body}>{t("portfolio.privateByDefault")}</Text>
    <PortfolioEntries parent={false} learnerId={learnerId} />
  </Page>;
}
