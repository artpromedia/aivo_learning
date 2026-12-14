// scripts/i18n/adult-copy-ratchet.mjs
//
// Hard-coded copy on the adult and public surfaces of D15 (one product,
// 2026-12-14): sign-in and onboarding, the family and educator workspaces,
// the IEP and assessment screens, and the public site's gate3 components.
// one-product/BRIEF.md section 3.2 says every string comes from the catalogue
// in all ten locales; the reviews found these folders bypass it (MT-7, MT-18,
// IA-6, FA-12, ED-13).
//
// scripts/check-language-surface-copy.mjs holds the language switcher and its
// chrome to zero with this file's detector. For the folders below zero is the
// end, not the start, so each has a recorded count in
// scripts/adult-surface-copy-ratchet.json:
//
//   - the count may only fall: a rise fails;
//   - the record equals the count: when copy moves to the catalogue the record
//     is lowered in the same commit, or the check fails, so a count that fell
//     cannot quietly rise again;
//   - a folder marked "strict" holds zero. The lead sets it when Codex has
//     converted the folder. It is never set back.
//
// A count is a start, never an exemption: new work in these folders uses the
// catalogue, and the rebuilt frames (new files under the area flags) are
// added here as strict folders in the commit that creates them.
//
// Pure functions, no file access.

const WEB = "apps/web/src";

/** The folders held by the ratchet, repository-relative. */
export const ADULT_COPY_FOLDERS = [
  // Access: sign-in, account entry, onboarding.
  `${WEB}/app/(auth)`,
  `${WEB}/components/auth`,
  `${WEB}/app/onboarding`,
  `${WEB}/components/onboarding`,
  // Family workspace.
  `${WEB}/app/parent`,
  `${WEB}/components/parent`,
  `${WEB}/components/parent-adaptive`,
  `${WEB}/app/caregiver`,
  `${WEB}/components/caregiver`,
  `${WEB}/app/family`,
  `${WEB}/components/family-iep`,
  `${WEB}/app/adult-workspace`,
  `${WEB}/components/adult-workspace`,
  // Educator workspace.
  `${WEB}/app/teacher`,
  `${WEB}/components/teacher`,
  `${WEB}/components/teacher-adaptive`,
  `${WEB}/app/therapist`,
  `${WEB}/components/therapist`,
  `${WEB}/app/(staff)`,
  `${WEB}/components/staff-iep`,
  `${WEB}/app/facilitator`,
  `${WEB}/components/facilitator`,
  `${WEB}/components/shell`,
  // IEP and assessments.
  `${WEB}/app/(iep-workspace)`,
  `${WEB}/components/iep`,
  `${WEB}/components/iep-canonical`,
  `${WEB}/app/assessment`,
  `${WEB}/app/assessment-request`,
  `${WEB}/components/assessment`,
  `${WEB}/app/profile-review`,
  `${WEB}/components/prelearner`,
  `${WEB}/components/discovery`,
  // Public site.
  `${WEB}/components/gate3`,
];

export const PROPER_NOUNS = ["AIVO", "Aivo", "Aivo Learning", "BCP-47"];

const PROP_SOURCE = String.raw`(aria-label|aria-description|placeholder|title|alt|accessibilityLabel)\s*=\s*"([^"]+)"`;
// Two or more consecutive words of 2+ Latin letters between JSX tags, not inside an
// expression container. Conservative on purpose: single words are usually class fragments.
const TEXT_SOURCE = String.raw`>(\s*[A-Z][A-Za-z''-]+(?:\s+[A-Za-z''-]{2,}){1,}[^<{]*)<`;

/** Blank out comments so documentation citing an old bad string cannot re-report it.
 *  Line structure is preserved (newlines kept) so reported line numbers stay true. */
export function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:"'])\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, (m) => m.replace(/[^\n]/g, " "));
}

/**
 * Hard-coded copy in one source file. Two detectors:
 *   1. a literal value on a user-facing prop (aria-label, aria-description,
 *      placeholder, title, alt, accessibilityLabel);
 *   2. JSX text of two or more consecutive Latin words.
 * Props come first, then text, each in source order.
 *
 * @param {string} raw the file's source
 * @param {string} surface how the message names where the string is
 * @returns {{ line: number, message: string }[]}
 */
export function scanCopy(raw, surface = "a language surface") {
  const text = stripComments(raw);
  const lineOf = (idx) => text.slice(0, idx).split("\n").length;
  const found = [];
  for (const match of text.matchAll(new RegExp(PROP_SOURCE, "g"))) {
    const value = match[2].trim();
    if (PROPER_NOUNS.includes(value)) continue;
    found.push({
      line: lineOf(match.index ?? 0),
      message: `hard-coded ${match[1]}="${value}" on ${surface} — use a catalog key`,
    });
  }
  for (const match of text.matchAll(new RegExp(TEXT_SOURCE, "g"))) {
    const value = match[1].trim();
    if (PROPER_NOUNS.includes(value)) continue;
    // Skip fragments that are actually expressions or entity noise.
    if (value.includes("{") || value.includes("&")) continue;
    found.push({
      line: lineOf(match.index ?? 0),
      message: `hard-coded JSX copy "${value.slice(0, 60)}" on ${surface} — use a catalog key`,
    });
  }
  return found;
}

/** Whether the ratchet reads a file: TypeScript sources, never tests, specs or stories. */
export function isRatchetSource(relPath) {
  if (!/\.(tsx|ts)$/.test(relPath)) return false;
  return !/(^|\/)__tests__\/|\.test\.|\.spec\.|\.stories\.|(^|\/)test-utils(\/|\.)/.test(relPath);
}

const isCount = (n) => Number.isInteger(n) && n >= 0;

/**
 * Hold the recorded counts to the real ones.
 *
 * @param {Record<string, number>} counts folder → hard-coded strings found now
 * @param {{ folders?: Record<string, { count: number, strict?: boolean }> }} ratchet the committed record
 * @param {string[]} folders the folders the ratchet holds
 * @returns {{ failures: string[], rows: { folder: string, count: number, recorded: number|null, strict: boolean }[] }}
 */
export function judgeRatchet(counts, ratchet, folders = ADULT_COPY_FOLDERS) {
  const failures = [];
  const rows = [];
  const records = ratchet?.folders ?? {};
  for (const folder of folders) {
    const count = counts[folder] ?? 0;
    const entry = records[folder];
    if (!entry) {
      failures.push(`${folder}: no recorded count. Add it to the ratchet file (--update-ratchet); a held folder is never unrecorded.`);
      rows.push({ folder, count, recorded: null, strict: false });
      continue;
    }
    const strict = entry.strict === true;
    rows.push({ folder, count, recorded: entry.count, strict });
    if (!isCount(entry.count)) {
      failures.push(`${folder}: the recorded count is ${JSON.stringify(entry.count)}; it is a whole number, zero or more.`);
      continue;
    }
    if (strict) {
      if (entry.count !== 0) failures.push(`${folder}: marked strict and records ${entry.count}; a strict folder records 0.`);
      if (count !== 0) failures.push(`${folder}: strict, and it holds ${count} hard-coded string(s). Every string here comes from the catalogue.`);
      continue;
    }
    if (count > entry.count) {
      failures.push(`${folder}: hard-coded strings rose ${entry.count} → ${count}. The count may only fall: use a catalog key.`);
    } else if (count < entry.count) {
      failures.push(
        `${folder}: hard-coded strings fell ${entry.count} → ${count} and the record still says ${entry.count}. ` +
          `Lower it in the same commit (--update-ratchet) so it cannot rise again.`,
      );
    }
  }
  for (const folder of Object.keys(records)) {
    if (!folders.includes(folder)) failures.push(`${folder}: recorded in the ratchet file and not a held folder. Remove the record or hold the folder.`);
  }
  return { failures, rows };
}

/**
 * The ratchet file after lowering each record to the real count. It never
 * raises a record and never clears `strict`; a folder with no record yet gets
 * one at today's count.
 *
 * @returns {{ ratchet: object, refused: string[] }} `refused` names each folder whose count rose
 */
export function lowerRatchet(counts, ratchet, folders = ADULT_COPY_FOLDERS) {
  const refused = [];
  const next = {};
  const records = ratchet?.folders ?? {};
  for (const folder of folders) {
    const count = counts[folder] ?? 0;
    const entry = records[folder];
    if (!entry) {
      next[folder] = { count, strict: false };
      continue;
    }
    const strict = entry.strict === true;
    if (strict ? count !== 0 : count > entry.count) {
      refused.push(`${folder}: ${strict ? 0 : entry.count} → ${count}`);
      next[folder] = { count: entry.count, strict };
    } else next[folder] = { count: strict ? 0 : count, strict };
  }
  return { ratchet: { ...ratchet, folders: next }, refused };
}
