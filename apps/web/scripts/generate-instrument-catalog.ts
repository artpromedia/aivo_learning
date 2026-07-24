/**
 * Generate the `assessmentEcosystem.instrument` i18n catalog (en source) from
 * the construct registry — run after ANY instrument change:
 *
 *   npx tsx scripts/generate-instrument-catalog.ts
 *
 * Design (ADR 0009 / design SPECS §1): the registry stays the single source
 * of truth for instrument STRUCTURE and stored values — option ids, construct
 * ids, and answer semantics never vary by locale (evidence must stay
 * comparable across languages). What translates is DISPLAY text: section
 * copy, role-worded stems, question labels, option labels, knowledge-state /
 * setting / recency / support labels. Keys are generated per role so
 * role-specific wording stays role-specific; `{name}` survives as an ICU
 * placeholder. Locale files translate by key; anything untranslated falls
 * back to this English source via the i18n deep-merge.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  ASSESSOR_ROLES,
  KNOWLEDGE_STATES,
  SETTINGS_BY_ROLE,
  SUPPORT_OPTIONS,
  WHEN_OPTIONS,
  optSlug,
  roleInstrument,
} from "../src/lib/assessment/constructs";

const sections: Record<string, Record<string, Record<string, string>>> = {};
const q: Record<string, Record<string, Record<string, Record<string, string>>>> = {};
const opts: Record<string, string> = {};
const settings: Record<string, string> = {};

for (const role of ASSESSOR_ROLES) {
  // "{name}" survives interpolation as a literal → becomes the ICU argument.
  const inst = roleInstrument(role, "{name}");
  sections[role] = {};
  q[role] = {};
  for (const sec of inst) {
    // info/coach keys exist only for sections that have the copy — the runner
    // gates on the registry section object, and the i18n audit counts every
    // en key as translatable, so empty strings must not be emitted.
    sections[role][sec.key] = {
      eyebrow: sec.eyebrow,
      title: sec.title,
      sub: sec.sub,
      ...(sec.info ? { info: sec.info } : {}),
      ...(sec.coach ? { coach: sec.coach } : {}),
    };
    q[role][sec.key] = {};
    for (const question of sec.questions) {
      q[role][sec.key][question.id] = { label: question.label, stem: question.stem };
      for (const opt of question.opts ?? []) {
        const label = question.optLabels?.[opt] ?? opt;
        opts[optSlug(opt)] = label;
      }
    }
  }
  for (const s of SETTINGS_BY_ROLE[role]) settings[optSlug(s)] = s;
}

const knowledge: Record<string, string> = {};
for (const ks of KNOWLEDGE_STATES) knowledge[ks.id] = ks.label;
const when: Record<string, string> = {};
for (const w of WHEN_OPTIONS) when[w.id] = w.label;
const support: Record<string, string> = {};
for (const s of SUPPORT_OPTIONS) support[s.id] = s.label;

// No _meta key inside the catalog: the i18n audit treats every nested en key
// as user copy that must exist in all locales. This header comment is the
// documentation instead.
const catalog = {
  sections,
  q,
  opts,
  settings,
  knowledge,
  when,
  support,
};

const enPath = join(import.meta.dirname, "..", "messages", "en.json");
const en = JSON.parse(readFileSync(enPath, "utf-8"));
en.assessmentEcosystem = { ...(en.assessmentEcosystem ?? {}), instrument: catalog };
writeFileSync(enPath, JSON.stringify(en, null, 2) + "\n", "utf-8");
console.log(
  `instrument catalog written: ${Object.keys(opts).length} option labels, ` +
    `${ASSESSOR_ROLES.reduce((n, r) => n + Object.keys(sections[r]).length, 0)} role-sections`,
);
