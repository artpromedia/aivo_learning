import type { HelpArticle } from "../types";
import { gettingStartedArticles } from "./getting-started";
import { aiTutorsArticles } from "./ai-tutors";
import { familiesArticles } from "./families";
import { schoolsArticles } from "./schools";
import { privacyArticles } from "./privacy";
import { billingArticles } from "./billing";
import { learnersArticles } from "./learners";
import { teachersArticles } from "./teachers";
import { therapistsArticles } from "./therapists";
import { caregiversArticles } from "./caregivers";
import { accessibilityArticles } from "./accessibility";
import { accountSecurityArticles } from "./account-security";
import { curriculumArticles } from "./curriculum";
import { integrationsArticles } from "./integrations";
import { troubleshootingArticles } from "./troubleshooting";
import { mobileArticles } from "./mobile";

/** Every authored article across all categories (the file-backed seed catalog). */
export const ALL_ARTICLES: HelpArticle[] = [
  ...gettingStartedArticles,
  ...aiTutorsArticles,
  ...familiesArticles,
  ...schoolsArticles,
  ...privacyArticles,
  ...billingArticles,
  ...learnersArticles,
  ...teachersArticles,
  ...therapistsArticles,
  ...caregiversArticles,
  ...accessibilityArticles,
  ...accountSecurityArticles,
  ...curriculumArticles,
  ...integrationsArticles,
  ...troubleshootingArticles,
  ...mobileArticles,
];
