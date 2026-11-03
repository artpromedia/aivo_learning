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
import p5En from "../../../../../../docs/subject-screens/P5/messages-fragments/en.json";
import p5Ar from "../../../../../../docs/subject-screens/P5/messages-fragments/ar.json";
import p5De from "../../../../../../docs/subject-screens/P5/messages-fragments/de.json";
import p5Es from "../../../../../../docs/subject-screens/P5/messages-fragments/es.json";
import p5Fr from "../../../../../../docs/subject-screens/P5/messages-fragments/fr.json";
import p5Pt from "../../../../../../docs/subject-screens/P5/messages-fragments/pt.json";
import p5Hi from "../../../../../../docs/subject-screens/P5/messages-fragments/hi.json";
import p5Ja from "../../../../../../docs/subject-screens/P5/messages-fragments/ja.json";
import p5Ko from "../../../../../../docs/subject-screens/P5/messages-fragments/ko.json";
import p5Zh from "../../../../../../docs/subject-screens/P5/messages-fragments/zh.json";

const catalogs = { en, ar, de, es, fr, pt, hi, ja, ko, zh };
const scienceCatalogs = {
  en: { learningPatterns: { science: p5En } },
  ar: { learningPatterns: { science: p5Ar } },
  de: { learningPatterns: { science: p5De } },
  es: { learningPatterns: { science: p5Es } },
  fr: { learningPatterns: { science: p5Fr } },
  pt: { learningPatterns: { science: p5Pt } },
  hi: { learningPatterns: { science: p5Hi } },
  ja: { learningPatterns: { science: p5Ja } },
  ko: { learningPatterns: { science: p5Ko } },
  zh: { learningPatterns: { science: p5Zh } },
};
export function useMathTranslations() {
  const { locale } = useLocale();
  return (key: string, values?: Record<string, string | number>) =>
    resolveMessage(catalogs, locale, "learningPatterns.p3." + key, values);
}

export function useScienceTranslations() {
  const { locale } = useLocale();
  return (key: string, values?: Record<string, string | number>) =>
    resolveMessage(
      scienceCatalogs,
      locale,
      "learningPatterns.science." + key,
      values,
    );
}
