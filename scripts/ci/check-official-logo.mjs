#!/usr/bin/env node
/**
 * Official Aivo Learning logo gate (owner decision D11, 2026-12-13).
 *
 * D11 makes the official logo a mandatory acceptance criterion for learner
 * surfaces and for the design evidence: the repository's own asset, unchanged
 * in symbol, typography, colour and proportion, with alt text, in the learner
 * header. Typed, traced, redrawn or generated branding fails review
 * (docs/agent-handoff/platform-redteam-2026-12-13/DECISIONS.md D11, and
 * lead-status.md "Acceptance gates for D11 work", gate 1).
 *
 * What started it (D11-R1): the adaptive learner sample showed a typed
 * lowercase "aivo" in a reviewer toolbar, and its PDF headers did the same.
 *
 * This gate needs no browser. It checks four things:
 *
 *   1. The official files are the pinned ones. A change to their bytes fails
 *      until the pin changes in the same commit, which puts the new artwork
 *      in front of a reviewer. The copy the mobile app bundles is the web
 *      file, byte for byte.
 *   2. Each learner design sample in EVIDENCE has a learner header that holds
 *      exactly one image and no text, and the image is an official file
 *      embedded whole, with alt text that names Aivo. No element anywhere in
 *      the sample is a typed brand (an element whose whole text is "aivo" or
 *      "Aivo Learning"). Any other sample that declares a learner header is
 *      held to the same rule.
 *   3. The web logo component renders an official file by path with
 *      translated alt text, and every locale has that text.
 *   4. Each learner header in LEARNER_HEADERS carries the logo: through the
 *      component on web, and on native through the bundled file with an
 *      accessibility label (or explicitly hidden from assistive technology
 *      where the same header already names Aivo).
 *
 * A header with an `open` item is known not to pass yet. It is reported, not
 * failed, so the work is visible in every run; once the header passes, the
 * gate fails until the `open` marker is removed, so the list only shrinks.
 * An `open` marker is not an exemption for new work: a pull request that
 * mounts a D11 learner surface closes its header's item first (gate 1).
 *
 * The browser checks in design/samples/2026-12-clean/adaptive-explore/
 * (check.py) measure what this cannot: that the logo is visible, undistorted
 * and unobscured at each viewport. The lead runs them on each design push.
 *
 * Usage:
 *   node scripts/ci/check-official-logo.mjs        # verify (exit 1 on a failure)
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** SHA-256 of each official logo file. The owner's assets; never regenerate. */
export const OFFICIAL_LOGOS = {
  "apps/web/public/assets/aivo-logo-purple.png": "d03b0d6b6eaf5b2524276a7647c3675287c92e23e34a940f2702713f71dd4031",
  "apps/web/public/assets/aivo-logo-purple-sm.png": "3b7eb36dc8e24deee1d8587ba08ca77f33d1480cb56b0b0f0a32b97f350f1ed5",
  "apps/web/public/assets/aivo-logo-white.png": "574fa4abaac696af0679a88b5fdfdb7080dd0c6796849bc41e7ef4a60477e4a2",
  "apps/web/public/assets/aivo-logo-white-sm.png": "fe0738c55b8af1b37968d4fa4ef9219ba6217346958fbcf8f971d8b18791f73e",
  "apps/web/public/assets/aivo-logo-dark.png": "4a883b827182b45d638be7c7a1275806fed2652b6d0741a7d80f3eb6e6ce33c7",
  "apps/web/public/assets/aivo-logo-dark-sm.png": "64e228a2ba260b1f8e6e103f579a2ecacd920bc2f53dce6b628b1e20bd727f89",
};

/** Copies that must stay byte-identical to an official file: copy -> original. */
export const BUNDLED_COPIES = {
  "apps/mobile/assets/aivo-logo-purple.png": "apps/web/public/assets/aivo-logo-purple.png",
};

/** Learner design samples that must show the official logo (D11-R1). */
export const EVIDENCE = ["design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Explore.html"];

/** Where other samples are looked for; any with a learner header is checked too. */
export const SAMPLE_ROOTS = ["design/samples"];

export const WEB_LOGO_COMPONENT = "apps/web/src/components/brand/AivoLogo.tsx";
export const WEB_MESSAGES_DIR = "apps/web/messages";

/**
 * Learner chrome that carries the brand. Add a header here when a learner
 * surface gains one. `open` names the remediation item of a header that does
 * not pass yet (lead-status.md, "D11").
 */
export const LEARNER_HEADERS = [
  { file: "apps/web/src/components/learner/LearnerAppShell.tsx", platform: "web" },
  {
    file: "apps/web/src/components/learner/lesson-shell/LessonHeader.tsx",
    platform: "web",
    open: "D11-R2 (Codex, CX2-2): the lesson header shows no logo",
  },
  {
    file: "apps/mobile/src/components/LearnerHeader.tsx",
    platform: "native",
  },
  {
    file: "apps/mobile/src/components/lessonShellW2.tsx",
    platform: "native",
  },
];

export function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Problems with the official files and their bundled copies.
 * @param {(file: string) => Buffer | null} readBytes null when the file is missing
 */
export function checkAssets(readBytes, logos = OFFICIAL_LOGOS, copies = BUNDLED_COPIES) {
  const problems = [];
  for (const [file, digest] of Object.entries(logos)) {
    const bytes = readBytes(file);
    if (bytes === null) problems.push(`${file} is missing. The official logo files are not removed or renamed.`);
    else if (sha256(bytes) !== digest) {
      problems.push(
        `${file} is not the pinned official logo. D11 keeps the logo unchanged; if the owner approved ` +
          `new artwork, change its digest in OFFICIAL_LOGOS in the same commit and say so.`,
      );
    }
  }
  for (const [copy, original] of Object.entries(copies)) {
    const bytes = readBytes(copy);
    if (bytes === null) problems.push(`${copy} is missing. It is the bundled copy of ${original}.`);
    else if (sha256(bytes) !== logos[original]) {
      problems.push(`${copy} differs from ${original}. A bundled copy is the official file, byte for byte.`);
    }
  }
  return problems;
}

/** The document without scripts, styles, comments and templates: what a reader's eye can meet. */
function visibleMarkup(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|template)\b[\s\S]*?<\/\1\s*>/gi, "");
}

function attribute(tag, name) {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
  return m ? (m[1] ?? m[2]) : null;
}

/** The learner header's inner markup, or null when the sample declares none. */
export function learnerHeader(html) {
  const m = /<header\b[^>]*\bid\s*=\s*["']learner-header["'][^>]*>([\s\S]*?)<\/header\s*>/i.exec(visibleMarkup(html));
  return m ? m[1] : null;
}

/**
 * Problems with one learner design sample.
 * @param {string} html the sample
 * @param {Iterable<string>} officialDigests SHA-256 of every official file
 */
export function checkEvidence(html, officialDigests = Object.values(OFFICIAL_LOGOS)) {
  const problems = [];
  const digests = new Set(officialDigests);
  const header = learnerHeader(html);
  if (header === null) problems.push('no learner header (<header id="learner-header">) holds the logo');

  const images = header?.match(/<img\b[^>]*>/gi) ?? [];
  if (header !== null && images.length !== 1) {
    problems.push(`the learner header holds ${images.length} images; it holds the official logo and nothing else`);
  }
  if (header !== null && header.replace(/<[^>]*>/g, "").trim() !== "") {
    problems.push("the learner header holds text; the brand is the official image, never typed");
  }
  for (const tag of images) {
    const src = attribute(tag, "src") ?? "";
    const prefix = "data:image/png;base64,";
    if (!src.startsWith(prefix)) {
      problems.push("the logo is not embedded as a PNG data URI, so the sample does not carry it offline");
    } else if (!digests.has(sha256(Buffer.from(src.slice(prefix.length), "base64")))) {
      problems.push("the embedded logo is not an official file's own bytes (redrawn, re-encoded or resized)");
    }
    const alt = (attribute(tag, "alt") ?? "").trim();
    if (!/\baivo\b/i.test(alt)) problems.push(`the logo's alt text is ${JSON.stringify(alt)}; it names Aivo`);
  }

  const typed = /<([a-z][\w-]*)\b[^>]*>\s*aivo(?:\s+learning)?\s*<\/\1\s*>/i.exec(visibleMarkup(html));
  if (typed) problems.push(`a typed brand stands in for the logo: ${typed[0].replace(/\s+/g, " ").slice(0, 80)}`);
  return problems;
}

/** Problems with the web logo component and its alt text in every locale. */
export function checkWebLogoComponent(source, messagesByLocale) {
  const problems = [];
  if (!/src=\{`\/assets\/aivo-logo-\$\{variant\}-sm\.png`\}/.test(source)) {
    problems.push(`${WEB_LOGO_COMPONENT} no longer renders /assets/aivo-logo-<variant>-sm.png`);
  }
  if (!/alt=\{t\("logoAlt"\)\}/.test(source)) {
    problems.push(`${WEB_LOGO_COMPONENT} no longer takes its alt text from brand.logoAlt`);
  }
  for (const [locale, messages] of Object.entries(messagesByLocale)) {
    const alt = messages?.brand?.logoAlt;
    if (typeof alt !== "string" || !/\baivo\b/i.test(alt)) {
      problems.push(`${WEB_MESSAGES_DIR}/${locale}.json brand.logoAlt is ${JSON.stringify(alt)}; it names Aivo`);
    }
  }
  return problems;
}

/** Source without comments, so a logo named only in a comment does not count. */
function code(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

/** Problems with one web learner header: it renders the logo component. */
export function checkWebHeader(source) {
  const text = code(source);
  if (!/<AivoLogo\b/.test(text)) return ["does not render <AivoLogo>"];
  if (!/import\s*\{[^}]*\bAivoLogo\b[^}]*\}\s*from\s*["']@\/components\/brand\/AivoLogo["']/.test(text)) {
    return ["renders an AivoLogo that is not the brand component (@/components/brand/AivoLogo)"];
  }
  return [];
}

/** Problems with one native learner header: the bundled file, labelled or explicitly decorative. */
export function checkNativeHeader(source) {
  const text = code(source);
  const bound = /(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*require\(\s*["'](?:@assets|(?:\.\.\/)+assets)\/aivo-logo-purple\.png["']\s*\)/.exec(text);
  const inline = /source=\{\s*require\(\s*["'](?:@assets|(?:\.\.\/)+assets)\/aivo-logo-purple\.png["']\s*\)\s*\}/;
  const tags = (text.match(/<Image\b[^>]*?\/?>/g) ?? []).filter(
    (tag) => inline.test(tag) || (bound && new RegExp(`source=\\{\\s*${bound[1].replace(/\$/g, "\\$")}\\s*\\}`).test(tag)),
  );
  if (tags.length === 0) return ["does not show the bundled official logo (assets/aivo-logo-purple.png)"];
  const problems = [];
  for (const tag of tags) {
    const labelled = /\baccessibilityLabel=\{[^}]+\}/.test(tag) || /\baccessibilityLabel="[^"]+"/.test(tag);
    const decorative =
      /\baccessible=\{false\}/.test(tag) ||
      (/\baccessibilityElementsHidden\b(?!=\{false\})/.test(tag) && /\bimportantForAccessibility="no(?:-hide-descendants)?"/.test(tag));
    if (!labelled && !decorative) {
      problems.push("shows the logo with no accessibility label and without marking it decorative");
    }
  }
  return problems;
}

/**
 * Judge the registered headers.
 * @returns {{ failures: string[], open: string[] }}
 */
export function checkHeaders(readText, headers = LEARNER_HEADERS) {
  const failures = [];
  const open = [];
  for (const header of headers) {
    const source = readText(header.file);
    if (source === null) {
      failures.push(`${header.file} is registered as a learner header and does not exist. Update LEARNER_HEADERS.`);
      continue;
    }
    const problems = header.platform === "native" ? checkNativeHeader(source) : checkWebHeader(source);
    if (header.open) {
      if (problems.length === 0) {
        failures.push(
          `${header.file} now carries the logo, and LEARNER_HEADERS still marks it open (${header.open}). ` +
            `Remove the marker so the header stays checked.`,
        );
      } else open.push(`${header.file}: ${problems.join("; ")} [${header.open}]`);
    } else {
      for (const problem of problems) failures.push(`${header.file} ${problem}`);
    }
  }
  return { failures, open };
}

/** Every .html under the sample roots that declares a learner header. */
function samplesWithLearnerHeader(root) {
  const found = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const rel = path.posix.join(dir, entry.name);
      if (entry.isDirectory()) walk(rel);
      else if (entry.name.endsWith(".html") && learnerHeader(fs.readFileSync(path.join(root, rel), "utf8")) !== null) {
        found.push(rel);
      }
    }
  };
  for (const dir of SAMPLE_ROOTS) walk(dir);
  return found;
}

function main() {
  const readBytes = (file) => {
    try {
      return fs.readFileSync(path.join(repoRoot, file));
    } catch {
      return null;
    }
  };
  const readText = (file) => readBytes(file)?.toString("utf8") ?? null;

  const failures = checkAssets(readBytes).slice();

  const samples = [...new Set([...EVIDENCE, ...samplesWithLearnerHeader(repoRoot)])].sort();
  for (const sample of samples) {
    const html = readText(sample);
    if (html === null) failures.push(`${sample} is listed as design evidence and does not exist. Update EVIDENCE.`);
    else for (const problem of checkEvidence(html)) failures.push(`${sample}: ${problem}`);
  }

  const component = readText(WEB_LOGO_COMPONENT);
  if (component === null) failures.push(`${WEB_LOGO_COMPONENT} is missing`);
  else {
    const messages = {};
    for (const name of fs.readdirSync(path.join(repoRoot, WEB_MESSAGES_DIR)).sort()) {
      if (name.endsWith(".json")) messages[name.slice(0, -5)] = JSON.parse(readText(`${WEB_MESSAGES_DIR}/${name}`));
    }
    failures.push(...checkWebLogoComponent(component, messages));
  }

  const headers = checkHeaders(readText);
  failures.push(...headers.failures);

  if (failures.length > 0) {
    console.error("FAIL: official Aivo Learning logo (D11)\n");
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
  console.log(
    `OK: ${Object.keys(OFFICIAL_LOGOS).length} official logo files and ${Object.keys(BUNDLED_COPIES).length} bundled copy match their pins; ` +
      `${samples.length} learner design sample(s) embed the official file; ` +
      `${LEARNER_HEADERS.length - headers.open.length} of ${LEARNER_HEADERS.length} learner headers carry it.`,
  );
  for (const item of headers.open) console.log(`  open: ${item}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
