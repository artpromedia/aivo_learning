import ar from "./ar.json";
import de from "./de.json";
import es from "./es.json";
import fr from "./fr.json";
import hi from "./hi.json";
import ja from "./ja.json";
import ko from "./ko.json";
import pt from "./pt.json";
import zh from "./zh.json";

export interface SkillTranslationCatalog {
  status: "machine_draft" | "reviewed";
  locale: string;
  skills: Readonly<Record<string, { label: string; summary: string }>>;
}

export const SKILL_TRANSLATIONS: Readonly<Record<string, SkillTranslationCatalog>> = {
  ar: ar as SkillTranslationCatalog,
  de: de as SkillTranslationCatalog,
  es: es as SkillTranslationCatalog,
  fr: fr as SkillTranslationCatalog,
  hi: hi as SkillTranslationCatalog,
  ja: ja as SkillTranslationCatalog,
  ko: ko as SkillTranslationCatalog,
  pt: pt as SkillTranslationCatalog,
  zh: zh as SkillTranslationCatalog,
};

export const MACHINE_DRAFT_SKILL_LOCALES = Object.values(SKILL_TRANSLATIONS)
  .filter((c) => c.status === "machine_draft")
  .map((c) => c.locale);
