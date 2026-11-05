#!/usr/bin/env node
/**
 * Build the K-12 curriculum universe files (phase K12-0, owner instruction
 * 2026-11-05): packages/skill-graphs/data/k12-universe/<subject>.json for
 * all 16 subjects — the full, numbered list of everything a learner should
 * be taught, per subject, sub-domain and grade. "Complete" for every later
 * seeding phase is measured against these files.
 *
 * Inputs, all committed:
 *   1. The vendored CCSS Common Standards Project files
 *      (packages/content-pack/data/sources/ccss/{math,ela}-grade-*.json):
 *      every content standard AND every lettered sub-standard becomes an
 *      entry. Framework CODES are stored as references; descriptors are
 *      Aivo-written (sources/descriptors/*.json) — an entry whose Aivo
 *      descriptor is not yet authored carries flag "descriptor_pending"
 *      and counts as incomplete, never as done.
 *   2. sources/frameworks/<framework>.json — officially retrieved code
 *      lists (NGSS, CSTA, NCAS, SHAPE, NHES, NCGE, ACTFL, C3, STEL, HS
 *      CCSS), each recording sourceUrl and retrievedAt. A framework file
 *      that is absent simply leaves its cells empty (visible as gaps); the
 *      build NEVER reconstructs a code list from memory.
 *   3. sources/aivo/<subject>.json — Aivo-scope progressions (entries with
 *      source.aivoScope = true) and the subject's gap reasons.
 *   4. sources/subdomains.json — the curated sub-domain vocabulary: the
 *      cell dimensions. Entries must land in a known (subject, subDomain,
 *      grade) cell.
 *
 * The output records, per subject, every in-span cell with zero entries:
 * those with a reason (from sources/aivo gaps) under "gaps", and those
 * without one under "cellsMissingReason" — the validator and CI fail while
 * any cell lacks a reason. Exclusions (calculus, AP Statistics) live in
 * packages/skill-graphs/data/k12-exclusions.proposed.json; only the owner
 * moves entries to k12-exclusions.approved.json, and nothing here writes
 * to either.
 *
 * Usage:
 *   node scripts/curriculum/build-k12-universe.mjs            # write
 *   node scripts/curriculum/build-k12-universe.mjs --check    # CI drift gate
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CCSS_DIR = join(REPO_ROOT, "packages/content-pack/data/sources/ccss");
const UNIVERSE_DIR = join(REPO_ROOT, "packages/skill-graphs/data/k12-universe");
const SOURCES_DIR = join(UNIVERSE_DIR, "sources");
const VOCAB_PATH = join(SOURCES_DIR, "subdomains.json");
const DESCRIPTORS_DIR = join(SOURCES_DIR, "descriptors");
const FRAMEWORKS_DIR = join(SOURCES_DIR, "frameworks");
const AIVO_DIR = join(SOURCES_DIR, "aivo");

export const SUBJECTS = [
  "math", "reading", "writing", "science", "social-studies", "social",
  "coding", "speech", "geography", "music", "physical-education",
  "world-languages", "engineering", "executive-function", "life", "art",
];

export const GRADE_ORDER = [
  "PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "ADULT",
];

/** CCSS math domain token -> universe sub-domain id (grade-dependent for G). */
const MATH_DOMAIN_SUBDOMAIN = {
  CC: () => "counting-cardinality",
  OA: () => "operations-algebraic-thinking",
  NBT: () => "place-value-base-ten",
  NF: () => "fractions-decimals",
  MD: () => "measurement-data",
  G: (grade) => (Number(grade) >= 6 ? "geometry-6-8" : "geometry-k5"),
  RP: () => "ratios-proportional-relationships",
  NS: () => "the-number-system",
  EE: () => "expressions-equations",
  F: () => "functions-8",
  SP: () => "statistics-probability-6-8",
};

/** ELA strand + standard number -> { subject, subDomain, soft? }. */
function elaTarget(strand, num) {
  if (strand === "RF") {
    const by = { 1: "print-concepts", 2: "phonological-awareness", 3: "phonics-word-recognition", 4: "fluency" };
    return by[num] ? { subject: "reading", subDomain: by[num] } : null;
  }
  if (strand === "RL") return { subject: "reading", subDomain: "literature" };
  if (strand === "RI") return { subject: "reading", subDomain: "informational-text" };
  if (strand === "L") {
    if (num >= 1 && num <= 3) return { subject: "writing", subDomain: "sentence-construction" };
    if (num >= 4 && num <= 6) return { subject: "reading", subDomain: "vocabulary" };
    return null;
  }
  if (strand === "W") {
    if (num === 1) return { subject: "writing", subDomain: "opinion-argument" };
    if (num === 2) return { subject: "writing", subDomain: "informative" };
    if (num === 3) return { subject: "writing", subDomain: "narrative" };
    if (num >= 4 && num <= 6) return { subject: "writing", subDomain: "revision" };
    if (num >= 7 && num <= 9) return { subject: "writing", subDomain: "research" };
    if (num === 10) return { subject: "writing", subDomain: "revision", soft: true };
    return null;
  }
  if (strand === "SL") {
    if (num === 1) return { subject: "speech", subDomain: "pragmatics-social-communication" };
    if (num === 2 || num === 3) return { subject: "speech", subDomain: "receptive-language" };
    if (num >= 4 && num <= 6) return { subject: "speech", subDomain: "expressive-language" };
    return null;
  }
  return null;
}

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

function slugifyCode(code) {
  return code.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function loadDescriptors() {
  /** framework code -> Aivo-written descriptor */
  const map = new Map();
  if (!existsSync(DESCRIPTORS_DIR)) return map;
  for (const file of readdirSync(DESCRIPTORS_DIR).sort()) {
    if (!file.endsWith(".json")) continue;
    const doc = readJson(join(DESCRIPTORS_DIR, file));
    for (const [code, descriptor] of Object.entries(doc.descriptors ?? {})) {
      if (typeof descriptor === "string" && descriptor.trim()) map.set(code, descriptor.trim());
    }
  }
  return map;
}

/** CCSS entries from the vendored CSP files. Never copies statement text. */
function ccssEntries(descriptors) {
  const entries = [];
  if (!existsSync(CCSS_DIR)) throw new Error(`missing vendored CCSS dir: ${CCSS_DIR}`);
  for (const file of readdirSync(CCSS_DIR).sort()) {
    if (!file.endsWith(".json")) continue;
    const doc = readJson(join(CCSS_DIR, file));
    const standards = doc?.data?.standards ?? {};
    for (const standard of Object.values(standards)) {
      const notation = standard?.statementNotation;
      if (typeof notation !== "string" || !notation) continue;
      let parsed = null;
      let mathMatch;
      if ((mathMatch = notation.match(/^CCSS\.Math\.Content\.(K|\d+)\.([A-Z]+)\.([A-Z])(?:\.(\d+[a-z]?))?$/))) {
        const [, grade, domain, , std] = mathMatch;
        if (!std) continue; // cluster heading (e.g. 3.OA.A), not a standard
        const toSub = MATH_DOMAIN_SUBDOMAIN[domain];
        if (!toSub) continue;
        parsed = {
          subject: "math",
          subDomain: toSub(grade),
          grade: grade === "K" ? "K" : String(Number(grade)),
          code: notation.replace(/^CCSS\.Math\.Content\./, ""),
          soft: false,
        };
      } else {
        const ela = notation.match(/^CCSS\.ELA-Literacy\.(RF|RL|RI|L|W|SL)\.(K|\d+)\.(\d+)([a-z])?$/);
        if (!ela) continue; // CCRA anchors, ranges, practice rows
        const [, strand, grade, numText, letter] = ela;
        const target = elaTarget(strand, Number(numText));
        if (!target) continue;
        parsed = {
          subject: target.subject,
          subDomain: target.subDomain,
          grade: grade === "K" ? "K" : String(Number(grade)),
          code: `${strand}.${grade}.${numText}${letter ?? ""}`,
          soft: Boolean(target.soft),
        };
      }
      const flags = [];
      if (parsed.soft) flags.push("subdomain_mapping_soft");
      const descriptor = descriptors.get(parsed.code) ?? "";
      if (!descriptor) flags.push("descriptor_pending");
      entries.push({
        id: `u.${parsed.subject}.ccss.${slugifyCode(parsed.code)}`,
        subject: parsed.subject,
        subDomain: parsed.subDomain,
        grade: parsed.grade,
        source: {
          framework: parsed.subject === "math" ? "CCSS-M" : "CCSS-ELA",
          code: parsed.code,
          url: `repo:packages/content-pack/data/sources/ccss/${file}`,
        },
        descriptor,
        flags,
        status: "proposed",
      });
    }
  }
  return entries;
}

/** Entries from officially retrieved framework lists (committed with URL + date). */
function frameworkEntries(descriptors) {
  const entries = [];
  if (!existsSync(FRAMEWORKS_DIR)) return entries;
  for (const file of readdirSync(FRAMEWORKS_DIR).sort()) {
    if (!file.endsWith(".json")) continue;
    const doc = readJson(join(FRAMEWORKS_DIR, file));
    if (!doc.retrieved) continue;
    // Reference-only retrievals (codes for K12-2 frameworkRefs that do not
    // define universe cells themselves, e.g. ACTFL's band-level standards).
    if (doc.universeEntries === false) continue;
    for (const item of doc.items ?? []) {
      const flags = Array.isArray(item.flags) ? [...item.flags] : [];
      const descriptor = (item.descriptor ?? descriptors.get(item.code) ?? "").trim();
      if (!descriptor) flags.push("descriptor_pending");
      for (const grade of item.grades) {
        entries.push({
          id: `u.${item.subject}.${slugifyCode(doc.framework)}.${slugifyCode(item.code)}${item.grades.length > 1 ? `.${slugifyCode(grade)}` : ""}`,
          subject: item.subject,
          subDomain: item.subDomain,
          grade,
          source: {
            framework: doc.framework,
            code: item.code,
            url: doc.sourceUrl,
            retrievedAt: doc.retrievedAt,
          },
          descriptor,
          flags,
          status: "proposed",
        });
      }
    }
  }
  return entries;
}

/**
 * Raw framework retrievals (universeEntries:false files) mapped into
 * universe entries by REVIEWED code, not agent judgment. Band-level codes
 * place at the band-start grade with flag "band_scope_sequence_pending"
 * (HS CCSS: "hs_band_scope_sequence_pending"): per-grade placement within
 * the band is the K12-2 scope-and-sequence decision, and the remaining
 * in-span grades carry gap reasons saying exactly that.
 */
const BAND_START = {
  "K-2": "K", "3-5": "3", "6-8": "6", "9-10": "9", "11-12": "11",
  "9-12": "9", MS: "6", HS: "9",
};

const MATH_HS_SUBDOMAIN = {
  "Number and Quantity": "number-quantity-hs",
  Algebra: "algebra-hs",
  Functions: "functions-hs",
  Geometry: "geometry-hs",
  "Statistics and Probability": "statistics-probability-hs",
};

const CSTA_SUBDOMAIN = {
  "Algorithms and Programming": "algorithms-programming",
  "Computing Systems": "computing-systems",
  "Data and Analysis": "data-analysis",
  "Networks and the Internet": "networks-internet",
  "Impacts of Computing": "impacts-of-computing",
};

const C3_DISCIPLINE = {
  Civ: "civics",
  Eco: "economics",
  Geo: "geography-in-social-studies",
  His: "history",
};

/** The 14 NGSS ETS1 performance expectations, each mapped into the
 * engineering subject's process sub-domain (soft, flagged for SME). */
const ETS_ENGINEERING = {
  "K-2-ETS1-1": "defining-problems",
  "K-2-ETS1-2": "developing-solutions",
  "K-2-ETS1-3": "testing-optimizing",
  "3-5-ETS1-1": "defining-problems",
  "3-5-ETS1-2": "developing-solutions",
  "3-5-ETS1-3": "testing-optimizing",
  "MS-ETS1-1": "defining-problems",
  "MS-ETS1-2": "testing-optimizing",
  "MS-ETS1-3": "testing-optimizing",
  "MS-ETS1-4": "developing-solutions",
  "HS-ETS1-1": "defining-problems",
  "HS-ETS1-2": "developing-solutions",
  "HS-ETS1-3": "testing-optimizing",
  "HS-ETS1-4": "developing-solutions",
};

function ngssTargets(code) {
  const match = code.match(/^(K-2|3-5|K|1|2|3|4|5|MS|HS)-(PS|LS|ESS|ETS)(\d)-\d+$/);
  if (!match) return [];
  const [, level, dci, dciNum] = match;
  const banded = level in BAND_START;
  const grade = banded ? BAND_START[level] : level;
  const flags = banded ? ["band_scope_sequence_pending"] : [];
  if (dci === "ETS") {
    const engineering = ETS_ENGINEERING[code];
    return [
      { subject: "science", subDomain: "engineering-in-science", grade, flags },
      ...(engineering
        ? [{ subject: "engineering", subDomain: engineering, grade, flags: [...flags, "subdomain_mapping_soft"] }]
        : []),
    ];
  }
  if (level === "HS") {
    const key = `${dci}${dciNum}`;
    const sub =
      key === "PS1" ? "chemistry"
      : key.startsWith("PS") ? "physics"
      : dci === "LS" ? "biology"
      : key === "ESS3" ? "environmental-science"
      : "earth-space-hs";
    const soft = key === "PS1" || key.startsWith("PS") ? ["subdomain_mapping_soft"] : [];
    return [{ subject: "science", subDomain: sub, grade, flags: [...flags, ...soft] }];
  }
  const sub = dci === "PS" ? "physical-science" : dci === "LS" ? "life-science" : "earth-space-science";
  return [{ subject: "science", subDomain: sub, grade, flags }];
}

function elaHsTargets(code) {
  const short = code.replace(/^CCSS\.ELA-Literacy\./, "");
  const match = short.match(/^(RL|RI|W|SL|L)\.(9-10|11-12)\.(\d+)([a-z])?$/);
  if (!match) return [];
  const [, strand, band, numText] = match;
  const num = Number(numText);
  let target =
    strand === "RI" && (num === 8 || num === 9)
      ? { subject: "reading", subDomain: "argument-rhetoric" }
      : elaTarget(strand, num);
  if (!target) return [];
  const flags = ["hs_band_scope_sequence_pending"];
  if (target.soft) flags.push("subdomain_mapping_soft");
  return [{ subject: target.subject, subDomain: target.subDomain, grade: BAND_START[band], flags, shortCode: short }];
}

function mappedFrameworkEntries(descriptors) {
  const entries = [];
  const push = (fw, doc, item, target, code) => {
    const flags = [...(target.flags ?? [])];
    const descriptor = (descriptors.get(code) ?? item.descriptor ?? "").trim();
    if (!descriptor) flags.push("descriptor_pending");
    else if (fw === "NGSS" && !descriptors.has(code)) flags.push("descriptor_official_text");
    entries.push({
      id: `u.${target.subject}.${slugifyCode(fw)}.${slugifyCode(code)}`,
      subject: target.subject,
      subDomain: target.subDomain,
      grade: target.grade,
      source: { framework: fw, code, url: doc.sourceUrl, retrievedAt: doc.retrievedAt },
      descriptor,
      flags,
      status: "proposed",
    });
  };
  const read = (key) => {
    const path = join(FRAMEWORKS_DIR, `${key}.json`);
    return existsSync(path) ? readJson(path) : null;
  };

  const mathHs = read("ccss-math-hs");
  for (const item of mathHs?.items ?? []) {
    const sub = MATH_HS_SUBDOMAIN[item.subDomain];
    if (!sub) continue;
    push("CCSS-M", mathHs, item,
      { subject: "math", subDomain: sub, grade: "9", flags: ["hs_band_scope_sequence_pending"] }, item.code);
  }

  const elaHs = read("ccss-ela-hs");
  for (const item of elaHs?.items ?? []) {
    for (const target of elaHsTargets(item.code)) {
      push("CCSS-ELA", elaHs, item, target, target.shortCode);
    }
  }

  const ngss = read("ngss");
  for (const item of ngss?.items ?? []) {
    for (const target of ngssTargets(item.code)) push("NGSS", ngss, item, target, item.code);
  }

  const csta = read("csta");
  for (const item of csta?.items ?? []) {
    const sub = CSTA_SUBDOMAIN[item.subDomain];
    if (!sub) continue;
    push("CSTA", csta, item, {
      subject: "coding", subDomain: sub, grade: BAND_START[item.gradeOrBand],
      flags: ["band_scope_sequence_pending"],
    }, item.code);
  }

  const c3 = read("c3");
  for (const item of c3?.items ?? []) {
    const match = item.code.match(/^D([1-4])(?:\.([A-Za-z]+))?\./);
    if (!match) continue;
    const [, dimension, discipline] = match;
    const sub = dimension === "2" ? C3_DISCIPLINE[discipline] : "inquiry-and-sources";
    if (!sub) continue;
    push("C3", c3, item, {
      subject: "social-studies", subDomain: sub, grade: BAND_START[item.gradeOrBand],
      flags: ["band_scope_sequence_pending"],
    }, item.code);
  }

  return entries;
}

/** Hand-authored Aivo-scope entries plus each subject's gap reasons. */
function aivoSources() {
  const entries = [];
  const gapsBySubject = new Map();
  if (!existsSync(AIVO_DIR)) return { entries, gapsBySubject };
  for (const file of readdirSync(AIVO_DIR).sort()) {
    if (!file.endsWith(".json")) continue;
    const doc = readJson(join(AIVO_DIR, file));
    for (const item of doc.entries ?? []) {
      const flags = Array.isArray(item.flags) ? [...item.flags] : [];
      if (!(item.descriptor ?? "").trim()) flags.push("descriptor_pending");
      entries.push({
        id: item.id,
        subject: doc.subject,
        subDomain: item.subDomain,
        grade: item.grade,
        source: { aivoScope: true },
        descriptor: (item.descriptor ?? "").trim(),
        flags,
        status: "proposed",
      });
    }
    gapsBySubject.set(doc.subject, doc.gaps ?? []);
  }
  return { entries, gapsBySubject };
}

export function buildUniverse() {
  const vocab = readJson(VOCAB_PATH);
  const descriptors = loadDescriptors();
  const { entries: aivoEntries, gapsBySubject } = aivoSources();
  const all = [
    ...ccssEntries(descriptors),
    ...frameworkEntries(descriptors),
    ...mappedFrameworkEntries(descriptors),
    ...aivoEntries,
  ];

  const problems = [];
  const seen = new Set();
  for (const entry of all) {
    if (seen.has(entry.id)) problems.push(`duplicate entry id: ${entry.id}`);
    seen.add(entry.id);
    const subject = vocab.subjects[entry.subject];
    if (!subject) { problems.push(`${entry.id}: unknown subject ${entry.subject}`); continue; }
    const sub = subject.subDomains.find((s) => s.id === entry.subDomain);
    if (!sub) { problems.push(`${entry.id}: unknown subDomain ${entry.subject}/${entry.subDomain}`); continue; }
    if (!sub.grades.includes(entry.grade)) {
      problems.push(`${entry.id}: grade ${entry.grade} outside the ${entry.subDomain} span [${sub.grades.join(", ")}]`);
    }
  }

  const files = new Map();
  for (const subjectKey of SUBJECTS) {
    const vocabSubject = vocab.subjects[subjectKey];
    if (!vocabSubject) { problems.push(`vocabulary missing subject ${subjectKey}`); continue; }
    const subjectEntries = all
      .filter((e) => e.subject === subjectKey)
      .sort((a, b) =>
        GRADE_ORDER.indexOf(a.grade) - GRADE_ORDER.indexOf(b.grade) ||
        a.subDomain.localeCompare(b.subDomain) ||
        a.id.localeCompare(b.id));
    const filled = new Set(subjectEntries.map((e) => `${e.subDomain}|${e.grade}`));
    const gapReasons = new Map(
      (gapsBySubject.get(subjectKey) ?? []).flatMap((g) =>
        (Array.isArray(g.grades) ? g.grades : [g.grade]).map((grade) => [`${g.subDomain}|${grade}`, g.reason])),
    );
    const gaps = [];
    const cellsMissingReason = [];
    for (const sub of vocabSubject.subDomains) {
      for (const grade of sub.grades) {
        const key = `${sub.id}|${grade}`;
        if (filled.has(key)) continue;
        const reason = gapReasons.get(key);
        if (reason) gaps.push({ subDomain: sub.id, grade, reason });
        else cellsMissingReason.push({ subDomain: sub.id, grade });
      }
    }
    const byGrade = {};
    const bySubDomain = {};
    for (const e of subjectEntries) {
      byGrade[e.grade] = (byGrade[e.grade] ?? 0) + 1;
      bySubDomain[e.subDomain] = (bySubDomain[e.subDomain] ?? 0) + 1;
    }
    files.set(`${subjectKey}.json`, {
      kind: "aivo.k12-universe/1",
      subject: subjectKey,
      version: "0.1.0-proposed",
      status: "proposed",
      note:
        "DRAFT universe (K12-0). Owner approval freezes it; afterwards removing an entry " +
        "needs an approved exclusion. descriptor_pending entries are incomplete by definition.",
      counts: {
        entries: subjectEntries.length,
        descriptorPending: subjectEntries.filter((e) => e.flags.includes("descriptor_pending")).length,
        byGrade,
        bySubDomain,
        gapsWithReason: gaps.length,
        cellsMissingReason: cellsMissingReason.length,
      },
      entries: subjectEntries,
      gaps,
      cellsMissingReason,
    });
  }
  return { files, problems };
}

function main() {
  const check = process.argv.includes("--check");
  const { files, problems } = buildUniverse();
  if (problems.length > 0) {
    console.error("✗ k12 universe build problems:");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  const serialized = new Map(
    [...files].map(([name, doc]) => [name, JSON.stringify(doc, null, 2) + "\n"]),
  );
  if (check) {
    const drift = [];
    for (const [name, text] of serialized) {
      const path = join(UNIVERSE_DIR, name);
      if (!existsSync(path)) drift.push(`missing: ${name}`);
      else if (readFileSync(path, "utf8") !== text) drift.push(`drift: ${name}`);
    }
    if (drift.length > 0) {
      console.error("✗ k12 universe files drift from their sources:");
      for (const d of drift) console.error(`  - ${d}`);
      console.error("  regenerate: node scripts/curriculum/build-k12-universe.mjs");
      process.exit(1);
    }
    console.log(`✓ k12 universe matches its sources (${files.size} subjects)`);
    return;
  }
  mkdirSync(UNIVERSE_DIR, { recursive: true });
  let total = 0;
  for (const [name, text] of serialized) {
    writeFileSync(join(UNIVERSE_DIR, name), text);
    const doc = files.get(name);
    total += doc.counts.entries;
    console.log(
      `${name}: ${doc.counts.entries} entries ` +
      `(${doc.counts.descriptorPending} descriptor_pending, ` +
      `${doc.counts.gapsWithReason} gaps with reason, ` +
      `${doc.counts.cellsMissingReason} cells MISSING a reason)`,
    );
  }
  console.log(`total: ${total} universe entries across ${files.size} subjects`);
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();
