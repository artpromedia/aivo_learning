// scripts/i18n/embedded-catalogs.mjs
//
// Message catalogues that live beside a component instead of in a `messages`
// folder: one JSON file whose top-level keys are locale ids, each holding the
// same tree of strings. The public site's gate3 pages are built this way
// (apps/web/src/components/gate3/familyMessages.json and pilotMessages.json),
// outside next-intl, so the catalogue audit never saw them (D15, finding MT-7;
// one-product/BRIEF.md section 3.2: every string in all ten locales).
//
// scripts/i18n-audit.mjs holds each file listed here to the parity it holds
// apps/web/messages to. These files are whole today, so nothing about their
// shape is ratcheted: a missing locale, a missing or extra key, an empty value
// or a changed ICU placeholder fails outright. Only the count of values equal
// to English is recorded, in scripts/i18n-audit-baseline.json, and for these
// files the record must equal the count: it fails when the count rises and
// when it falls without the record being lowered.
//
// Pure functions, no file access: the audit reads the files and passes them in.

/** Catalogues embedded beside components. `app` is the key used in the matrix and the baseline. */
export const EMBEDDED_CATALOGS = [
  "apps/web/src/components/gate3/familyMessages.json",
  "apps/web/src/components/gate3/pilotMessages.json",
];

/** Flatten an object/array into a Map of dotted/indexed key → string leaf value. */
export function flatten(node, prefix, out) {
  if (typeof node === "string") {
    out.set(prefix, node);
  } else if (Array.isArray(node)) {
    node.forEach((v, i) => flatten(v, `${prefix}[${i}]`, out));
  } else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      if (prefix === "" && k === "_meta") continue; // internal note, not user copy
      flatten(v, prefix ? `${prefix}.${k}` : k, out);
    }
  }
  return out;
}

/** Index of the `}` that closes the `{` at `open` (brace-depth aware). */
function matchBrace(str, open) {
  let depth = 0;
  for (let k = open; k < str.length; k++) {
    if (str[k] === "{") depth++;
    else if (str[k] === "}") {
      depth--;
      if (depth === 0) return k;
    }
  }
  return -1;
}

/**
 * Collect ICU/interpolation argument names from a message string.
 *
 * ICU-aware: a plural/select/selectordinal branch body (e.g. `one {Parent}`)
 * is locale-specific LITERAL text, not a placeholder — only the argument
 * (`count`) and any args NESTED inside a branch (e.g. `{name}` in
 * `other {# from {name}}`) count. A naive `/\{(\w+)[,}]/` regex wrongly treats
 * `{Parent}`/`{Parents}` as variables, which then "mismatch" once a locale
 * translates the branch word (Padre/Padres) — a false placeholder defect.
 */
export function icuVars(s) {
  const vars = new Set();
  collectIcuVars(String(s ?? ""), vars);
  return vars;
}

function collectIcuVars(str, vars) {
  let i = 0;
  while (i < str.length) {
    if (str[i] !== "{") {
      i++;
      continue;
    }
    const close = matchBrace(str, i);
    if (close === -1) break;
    const inner = str.slice(i + 1, close);
    const mm = /^\s*([a-zA-Z0-9_]+)\s*(,?)([\s\S]*)$/.exec(inner);
    if (mm) {
      const name = mm[1];
      const hasType = mm[2] === ",";
      if (hasType) {
        vars.add(name); // {name, plural|select|number|date|...}
        const tm = /^\s*([a-zA-Z]+)\s*,?([\s\S]*)$/.exec(mm[3]);
        const type = tm ? tm[1] : "";
        if (type === "plural" || type === "select" || type === "selectordinal") {
          // Recurse into branch bodies for NESTED args only; never treat the
          // branch {submessage} literal as a placeholder.
          const body = tm[2];
          let j = 0;
          while (j < body.length) {
            if (body[j] === "{") {
              const c2 = matchBrace(body, j);
              if (c2 === -1) break;
              collectIcuVars(body.slice(j + 1, c2), vars);
              j = c2 + 1;
            } else j++;
          }
        }
      } else {
        vars.add(name); // simple placeholder {name}
      }
    }
    i = close + 1;
  }
}

export const setsEqual = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

/**
 * Judge one embedded catalogue.
 *
 * @param {Record<string, unknown>} catalog the parsed file: locale id → message tree
 * @param {object} options
 * @param {string} options.source the source locale ("en")
 * @param {string[]} options.supported every supported locale, the source included
 * @param {(value: string) => boolean} options.allowedIdentical whether a value equal to English is acceptable
 * @returns {{ totalKeys: number, locales: Record<string, object>, problems: string[] }}
 *   `problems` are failures in their own right (never baselined). `locales`
 *   has the shape the audit's matrix uses, plus `extraKeys`.
 */
export function analyzeEmbeddedCatalog(catalog, { source, supported, allowedIdentical }) {
  const problems = [];
  const locales = {};
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) {
    return { totalKeys: 0, locales, problems: ["the file is not an object keyed by locale"] };
  }
  if (!(source in catalog)) {
    return { totalKeys: 0, locales, problems: [`no ${source} block: the source strings are missing`] };
  }
  const src = flatten(catalog[source], "", new Map());
  const totalKeys = src.size;
  const sourceVars = new Map([...src].map(([k, v]) => [k, icuVars(v)]));
  for (const [k, v] of src) if (v.trim() === "") problems.push(`${source}: ${k} is empty`);

  for (const loc of Object.keys(catalog)) {
    if (!supported.includes(loc)) problems.push(`${loc}: not a supported locale (packages/i18n-contract)`);
  }

  for (const loc of supported) {
    if (loc === source) continue;
    if (!(loc in catalog)) {
      problems.push(`${loc}: no block — the whole surface falls back to English`);
      locales[loc] = { present: false, classification: "missing locale handling" };
      continue;
    }
    const target = flatten(catalog[loc], "", new Map());
    const missing = [];
    const empty = [];
    const placeholder = [];
    let identical = 0;
    for (const [k, srcVal] of src) {
      if (!target.has(k)) {
        missing.push(k);
        continue;
      }
      const tv = target.get(k);
      if (tv.trim() === "") {
        if (srcVal.trim() !== "") empty.push(k);
        continue;
      }
      if (tv === srcVal && !allowedIdentical(srcVal)) identical++;
      if (!setsEqual(icuVars(tv), sourceVars.get(k))) placeholder.push(k);
    }
    const extra = [...target.keys()].filter((k) => !src.has(k));
    const sample = (keys) => `${keys.slice(0, 3).join(", ")}${keys.length > 3 ? ", …" : ""}`;
    if (missing.length) problems.push(`${loc}: ${missing.length} missing key(s) (${sample(missing)})`);
    if (extra.length) problems.push(`${loc}: ${extra.length} key(s) the ${source} block does not have (${sample(extra)})`);
    if (empty.length) problems.push(`${loc}: ${empty.length} empty value(s) (${sample(empty)})`);
    if (placeholder.length) {
      problems.push(`${loc}: ${placeholder.length} message(s) with mismatched ICU placeholders (${sample(placeholder)})`);
    }
    const translated = totalKeys - missing.length - empty.length - identical;
    let classification = "fully localized";
    if (missing.length + empty.length + identical > 0) classification = "partially localized";
    if (identical > totalKeys * 0.9) classification = "keyed but untranslated";
    locales[loc] = {
      present: true,
      totalKeys,
      missingKeys: missing.length,
      extraKeys: extra.length,
      emptyValues: empty.length,
      englishIdentical: identical,
      placeholderMismatch: placeholder.length,
      translatedPct: totalKeys ? Math.round((translated / totalKeys) * 1000) / 10 : 100,
      classification,
    };
  }
  return { totalKeys, locales, problems };
}

/**
 * Hold an embedded catalogue's recorded counts to the real ones, both ways.
 *
 * @param {string} key "<file>:<locale>"
 * @param {Record<string, number|boolean>} current the counts measured now
 * @param {Record<string, number|boolean>|undefined} recorded the baseline entry
 * @returns {string[]} failures
 */
export function judgeEmbeddedBaseline(key, current, recorded) {
  if (!recorded) {
    return [`${key}: no baseline entry. Record it with \`pnpm i18n:audit:update-baseline\`; an embedded catalogue is never unrecorded.`];
  }
  const failures = [];
  for (const metric of ["missing", "empty", "identical", "placeholder"]) {
    const now = current[metric] || 0;
    const was = recorded[metric] || 0;
    if (now > was) failures.push(`REGRESSION ${key}: ${metric} rose ${was} → ${now} (i18n backlog may only shrink)`);
    else if (now < was) {
      failures.push(`${key}: ${metric} fell ${was} → ${now} and the baseline still records ${was}. Lower it (\`pnpm i18n:audit:update-baseline\`) so it cannot rise again.`);
    }
  }
  return failures;
}
