import * as React from "react";
import { ScrollView } from "react-native";
import { Text } from "../components/ApprovedType";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { useSessionUserId } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { lxStyles as styles } from "@mobile/components/learning-experience/ui";
import { MobileCard, MobileHeader, MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { PortfolioEntries } from "@mobile/components/learning-experience/PortfolioEntries";

/** The learner's own portfolio (web /learner/portfolio) — private by default. */
export function LearnerPortfolio() {
  const t = useTranslations("learningExperience");
  const unit = useTranslations("mobileLearnerAuthA.learnerPortfolio");
  // Fail closed: the session hook throws outside an authenticated session, so
  // the portfolio is never read under an empty learner id.
  const learnerId = useSessionUserId();
  const palette = T.themes.light;
  return (
    <MobileThemeProvider tone="learner">
      <ScrollView
        contentContainerStyle={{
          padding: T.geometry.compactInset,
          gap: T.geometry.gap,
          backgroundColor: palette.background,
          flexGrow: 1,
        }}
        testID="learner-portfolio-root"
      >
        <MobileHeader title={unit("title")} />
        <MobileCard testID="portfolio-privacy-note">
          <Text style={[styles.body, { color: palette.ink }]}>{t("portfolio.privateByDefault")}</Text>
        </MobileCard>
        <PortfolioEntries parent={false} learnerId={learnerId} />
      </ScrollView>
    </MobileThemeProvider>
  );
}
