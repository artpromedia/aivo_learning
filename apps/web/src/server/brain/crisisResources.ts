/**
 * Crisis resources (child-safety, D14 / AG13). When the guardrail layer or
 * safety route detects safety language, the learner receives a calm,
 * deterministic reply backed by the lead's verified crisis resource table
 * (`@aivo/aivo-intelligence-contracts`). Never hard-codes an unverified number:
 * until a row is verified by a named person (`verifiedBy` + `verifiedOn`),
 * `hotlines` is empty and the reply directs the child to tell an adult near
 * them right now.
 */
import {
  CRISIS_RESOURCES,
  LEARNER_SAFETY_REPLIES,
  crisisResourcesFor,
  type CrisisResource,
  type LearnerSafetyCategory,
  type LearnerSafetyLanguage,
} from "@aivo/aivo-intelligence-contracts";

export interface CrisisHotline {
  name: string;
  contact: string;
  sms?: string;
}

export interface CrisisResources {
  locale: LearnerSafetyLanguage;
  country: string | null;
  category: LearnerSafetyCategory;
  message: string;
  hotlines: CrisisHotline[];
}

export interface CrisisResourceOptions {
  country?: string | null;
  category?: LearnerSafetyCategory;
  now?: Date;
  table?: readonly CrisisResource[];
}

function normalizeLanguage(locale: string | null | undefined): LearnerSafetyLanguage {
  const primary = (locale ?? "en").trim().toLowerCase().split(/[-_]/)[0] ?? "en";
  return primary === "es" ? "es" : "en";
}

function toHotlines(rows: readonly CrisisResource[]): CrisisHotline[] {
  return rows.map((row) => {
    const sms = row.contacts.find((c) => c.kind === "text")?.value;
    return {
      name: row.name,
      contact: row.contacts.map((c) => c.value).join(" · "),
      ...(sms ? { sms } : {}),
    };
  });
}

export function getCrisisResources(
  locale = "en",
  opts: CrisisResourceOptions = {},
): CrisisResources {
  const lang = normalizeLanguage(locale);
  const category = opts.category ?? "suicide";
  const country = typeof opts.country === "string" && opts.country.trim().length > 0 ? opts.country.trim().toUpperCase() : null;
  const verified = crisisResourcesFor(country, lang, opts.now ?? new Date(), opts.table ?? CRISIS_RESOURCES);
  return {
    locale: lang,
    country,
    category,
    message: LEARNER_SAFETY_REPLIES[lang][category],
    hotlines: toHotlines(verified),
  };
}

/**
 * Learner-facing crisis message backed by the verified crisis resource table.
 * Falls back to the deterministic "tell an adult near you right now" reply
 * whenever no verified resource exists for the learner's country and language.
 */
export function crisisMessage(locale = "en", opts: CrisisResourceOptions = {}): string {
  const r = getCrisisResources(locale, opts);
  if (r.hotlines.length === 0) return r.message;
  return `${r.message} ${r.hotlines.map((h) => `${h.name}: ${h.contact}`).join(" · ")}`;
}
