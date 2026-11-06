/**
 * Translation section of the K-12 coverage report (K-T0).
 *
 * Per target locale (every locale in the certification registry except the
 * English source) x canonical subject x layer, counts the English source
 * units and how many of them have a localized variant that is missing, a
 * machine draft, stale (its recorded status, or a source hash that no longer
 * matches the English text) or reviewed. Layers:
 *   skill_text — catalogue skills (label, summary, evidence statements);
 *   items      — assessment bank items (prompt, choices, hints, feedback);
 *   lessons    — authored lesson templates (every learner-visible string).
 *
 * Each cell also carries the locale x subject certification record's
 * contentState and whether that state agrees with the counts
 * (UNAVAILABLE = no localized unit; REVIEW_REQUIRED / CERTIFIED = at least
 * one), so a record that drifted from its content is visible.
 *
 * Localized variants do not exist yet (K-T1 adds them, loaded server-side);
 * `loadTranslationVariants` returns none and the section says so, so every
 * unit counts as missing. The certification registry is read through the
 * built @aivo/content-pack server loader, the same one the services use.
 *
 * All logic lives here so scripts/curriculum/k12-coverage-report.mjs only
 * imports and calls it. Output is deterministic (sorted keys and rows).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readBankV3 } from "./item-bank-v3.mjs";

export const TRANSLATION_SECTION_KIND = "aivo.k12-translation-coverage/1";
export const TRANSLATION_LAYERS = ["skill_text", "items", "lessons"];
// v1/v2 are single files; v3 is a shard directory read through readBankV3.
const BANK_FILES = ["assessment-bank-v1.json", "assessment-bank-v2.json"];

/** sha256 over a canonical (sorted-key) JSON rendering of the English text. */
export function sourceHashOf(value) {
  return `sha256:${createHash("sha256").update(canonical(value)).digest("hex")}`;
}

function canonical(value) {
  if (value === undefined || value === null) return "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (typeof value === "object") {
    return `{${Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Skill text units: one per catalogue skill in a canonical subject. */
export function skillTextUnits(skills, subjects) {
  const known = new Set(subjects);
  return skills
    .filter((s) => known.has(s.subject))
    .map((s) => ({
      layer: "skill_text",
      subject: s.subject,
      unitId: s.id,
      sourceHash: sourceHashOf({ label: s.label ?? "", summary: s.summary ?? "", evidenceStatements: s.evidenceStatements ?? [] }),
    }));
}

/**
 * Item units: one per distinct item key across the banks (a later bank's
 * copy of a key replaces an earlier one). The subject is the item's own,
 * canonicalized, else its skill's; an item with neither is unattributed.
 */
export function itemUnits(banks, { canonicalize, skillsById, subjects }) {
  const known = new Set(subjects);
  const byKey = new Map();
  for (const bank of banks) {
    for (const item of bank?.items ?? []) {
      const key = item.itemKey ?? item.id;
      if (!key) continue;
      byKey.set(key, item);
    }
  }
  const units = [];
  let unattributed = 0;
  for (const [key, item] of [...byKey.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const subject = canonicalize(item.subject) ?? skillsById.get(item.skillId ?? item.skill_id)?.subject ?? null;
    if (!subject || !known.has(subject)) {
      unattributed += 1;
      continue;
    }
    units.push({
      layer: "items",
      subject,
      unitId: key,
      sourceHash: sourceHashOf({
        prompt: item.prompt ?? "",
        choices: (item.choices ?? []).map((c) => c.label ?? c.t ?? ""),
        hints: item.hints ?? [],
        feedback: item.feedback ?? null,
        accessibleAlternatives: item.accessibleAlternatives ?? null,
      }),
    });
  }
  return { units, unattributed };
}

/**
 * Lesson units: one per authored template. Attributed to the first of its
 * graph skills whose subject the tutor teaches, else the tutor's first
 * subject. Homework frames (and any template of an unknown tutor) teach no
 * subject and are counted as unattributed.
 */
export function lessonUnits(templates, { skillsById, tutorSubjects }) {
  const units = [];
  let unattributed = 0;
  for (const template of [...templates].sort((a, b) => a.id.localeCompare(b.id))) {
    const teaches = tutorSubjects[template.tutorSlug] ?? [];
    if (teaches.length === 0) {
      unattributed += 1;
      continue;
    }
    const viaSkill = (template.graphSkillIds ?? [])
      .map((id) => skillsById.get(id)?.subject)
      .find((subject) => subject && teaches.includes(subject));
    units.push({
      layer: "lessons",
      subject: viaSkill ?? teaches[0],
      unitId: template.id,
      sourceHash: sourceHashOf(template.lesson),
    });
  }
  return { units, unattributed };
}

/**
 * Localized variants of English units ({ layer, unitId, locale, sourceHash,
 * status }). None exist yet: K-T1 adds per-locale variant files and this
 * loader reads them.
 */
export function loadTranslationVariants(_repoRoot) {
  return { variants: [], store: "none: no localized variant store exists yet (K-T1 adds it), so every unit counts as missing" };
}

const emptyCounts = () => ({ units: 0, missing: 0, machineDraft: 0, stale: 0, reviewed: 0 });

/** Classify one unit's variant in one locale. */
export function classifyVariant(unit, variant) {
  if (!variant) return "missing";
  if (variant.status === "stale" || variant.sourceHash !== unit.sourceHash) return "stale";
  if (variant.status === "machine_draft") return "machineDraft";
  if (variant.status === "reviewed") return "reviewed";
  return "missing";
}

/** Whether a record's contentState agrees with what exists for its subject. */
export function recordMatchesCounts(contentState, present) {
  if (contentState === "UNAVAILABLE") return present === 0;
  return present > 0;
}

/**
 * The pure count: `registry` is a loaded LocaleCertificationRegistry;
 * `units` and `variants` as above.
 */
export function countTranslationCoverage({ registry, units, variants, subjects }) {
  const byVariantKey = new Map();
  for (const v of variants) byVariantKey.set(`${v.layer}|${v.unitId}|${String(v.locale).toLowerCase()}`, v);
  const targetLocales = Object.keys(registry.locales)
    .filter((l) => l !== registry.sourceLocale)
    .sort();

  const cells = {};
  const totals = {};
  for (const locale of targetLocales) {
    const entry = registry.locales[locale];
    const perSubject = {};
    for (const subject of subjects) {
      perSubject[subject] = {
        contentState: entry.records[subject]?.contentState ?? "NO_RECORD",
        recordMatchesCounts: true,
        ...Object.fromEntries(TRANSLATION_LAYERS.map((layer) => [layer, emptyCounts()])),
      };
    }
    const total = emptyCounts();
    for (const unit of units) {
      const cell = perSubject[unit.subject];
      if (!cell) continue;
      const slot = classifyVariant(unit, byVariantKey.get(`${unit.layer}|${unit.unitId}|${locale}`));
      cell[unit.layer].units += 1;
      cell[unit.layer][slot] += 1;
      total.units += 1;
      total[slot] += 1;
    }
    for (const subject of subjects) {
      const cell = perSubject[subject];
      const present = TRANSLATION_LAYERS.reduce((n, layer) => n + cell[layer].machineDraft + cell[layer].stale + cell[layer].reviewed, 0);
      cell.recordMatchesCounts = recordMatchesCounts(cell.contentState, present);
    }
    cells[locale] = { translationServing: entry.translationServing, subjects: perSubject };
    totals[locale] = total;
  }
  return { targetLocales, cells, totals };
}

async function importBuilt(repoRoot, rel) {
  const path = join(repoRoot, rel);
  if (!existsSync(path)) throw new Error(`built package missing: ${rel} — run pnpm --filter @aivo/lesson-shell... build`);
  return import(pathToFileURL(path).href);
}

/**
 * The report section. `skills` are the catalogue skills and `templates` the
 * authored lesson-shell templates the coverage report already holds.
 */
export async function translationCoverageSection({ repoRoot, skills, templates, variantSource = loadTranslationVariants }) {
  const certification = await importBuilt(repoRoot, "packages/content-pack/dist/server/locale-certification-registry.js");
  const capabilities = await importBuilt(repoRoot, "packages/content-pack/dist/domain-capabilities.js");
  const contracts = await importBuilt(repoRoot, "packages/aivo-intelligence-contracts/dist/index.js");
  const registry = certification.loadLocaleCertificationRegistry();
  const subjects = [...capabilities.CANONICAL_SUBJECTS];

  const skillsById = new Map(skills.map((s) => [s.id, s]));
  const banks = BANK_FILES.map((f) => join(repoRoot, "packages/item-bank/data", f))
    .filter((p) => existsSync(p))
    .map((p) => JSON.parse(readFileSync(p, "utf8")));
  const bankV3 = readBankV3(repoRoot);
  if (bankV3) banks.push(bankV3);
  const skillUnits = skillTextUnits(skills, subjects);
  const items = itemUnits(banks, { canonicalize: contracts.canonicalizeSubject, skillsById, subjects });
  const lessons = lessonUnits(templates, { skillsById, tutorSubjects: contracts.TUTOR_SUBJECTS });
  const units = [...skillUnits, ...items.units, ...lessons.units];
  const { variants, store } = variantSource(repoRoot);
  const counted = countTranslationCoverage({ registry, units, variants, subjects });

  return {
    kind: TRANSLATION_SECTION_KIND,
    note: "Per target locale x subject x layer: English source units and their localized variants (missing, machine draft, stale = recorded stale or source hash changed, reviewed), next to the locale x subject certification record. Placement items are always served reviewed-only; lessons follow each locale's L-2 setting (translationServing).",
    sourceLocale: registry.sourceLocale,
    variantStore: store,
    sourceUnits: {
      skill_text: skillUnits.length,
      items: items.units.length,
      lessons: lessons.units.length,
    },
    unattributed: { items: items.unattributed, lessons: lessons.unattributed },
    targetLocales: counted.targetLocales,
    totals: counted.totals,
    cells: counted.cells,
  };
}

const fmt = (c) => `${c.missing} / ${c.machineDraft} / ${c.stale} / ${c.reviewed} of ${c.units}`;

/** Markdown lines for the section (appended to the coverage report). */
export function renderTranslationCoverageMarkdown(section) {
  const lines = [];
  lines.push("");
  lines.push("## Translation coverage (K-T0)");
  lines.push("");
  lines.push(
    `Source language: \`${section.sourceLocale}\`. English source units: ${section.sourceUnits.skill_text} skill texts, ` +
      `${section.sourceUnits.items} placement items, ${section.sourceUnits.lessons} authored lessons ` +
      `(unattributed to a subject: ${section.unattributed.items} items, ${section.unattributed.lessons} lessons).`,
  );
  lines.push("");
  lines.push(`Localized variants: ${section.variantStore}.`);
  lines.push("");
  lines.push(
    "Counts read missing / machine draft / stale / reviewed of the English units. Stale means the variant is marked stale or its source hash no longer matches the English text. " +
      "`record` is the locale x subject certification record's content state; a mismatch means the record disagrees with what exists (UNAVAILABLE needs none, REVIEW_REQUIRED or CERTIFIED needs at least one localized unit).",
  );
  lines.push("");
  lines.push("| locale | L-2 setting | missing | machine draft | stale | reviewed | of | record mismatches |");
  lines.push("|---|---|---|---|---|---|---|---|");
  for (const locale of section.targetLocales) {
    const t = section.totals[locale];
    const cell = section.cells[locale];
    const mismatches = Object.values(cell.subjects).filter((s) => !s.recordMatchesCounts).length;
    lines.push(`| ${locale} | ${cell.translationServing} | ${t.missing} | ${t.machineDraft} | ${t.stale} | ${t.reviewed} | ${t.units} | ${mismatches} |`);
  }
  for (const locale of section.targetLocales) {
    lines.push("");
    lines.push(`<details><summary>${locale}: per subject</summary>`);
    lines.push("");
    lines.push("| subject | record | skill text | items | lessons |");
    lines.push("|---|---|---|---|---|");
    for (const [subject, s] of Object.entries(section.cells[locale].subjects)) {
      const record = s.recordMatchesCounts ? s.contentState : `${s.contentState} (mismatch)`;
      lines.push(`| ${subject} | ${record} | ${fmt(s.skill_text)} | ${fmt(s.items)} | ${fmt(s.lessons)} |`);
    }
    lines.push("");
    lines.push("</details>");
  }
  return lines;
}
