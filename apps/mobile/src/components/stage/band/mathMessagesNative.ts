import { useLocale } from "@mobile/i18n";
import { resolveMessage } from "@mobile/i18n-resolve";
import en from "../../../../../../docs/subject-screens/P3/messages-fragments/en.json";
import ar from "../../../../../../docs/subject-screens/P3/messages-fragments/ar.json";
import de from "../../../../../../docs/subject-screens/P3/messages-fragments/de.json";
import es from "../../../../../../docs/subject-screens/P3/messages-fragments/es.json";
import fr from "../../../../../../docs/subject-screens/P3/messages-fragments/fr.json";
import pt from "../../../../../../docs/subject-screens/P3/messages-fragments/pt.json";
import hi from "../../../../../../docs/subject-screens/P3/messages-fragments/hi.json";
import ja from "../../../../../../docs/subject-screens/P3/messages-fragments/ja.json";
import ko from "../../../../../../docs/subject-screens/P3/messages-fragments/ko.json";
import zh from "../../../../../../docs/subject-screens/P3/messages-fragments/zh.json";

const catalogs = { en, ar, de, es, fr, pt, hi, ja, ko, zh };
export function useMathTranslations() {
  const { locale } = useLocale();
  return (key: string, values?: Record<string, string | number>) => resolveMessage(catalogs, locale, "learningPatterns.p3." + key, values);
}
