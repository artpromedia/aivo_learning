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
 *
 * D15 (one product, 2026-12-14) extends the same rule to adults and visitors
 * (one-product/BRIEF.md section 3.2: "The official logo once per screen,
 * rendered by the frame ... Never typed, traced or redrawn"; findings MT-16
 * and FA-14):
 *
 *   5. Every copy of an official file that an adult or public surface serves
 *      is in BUNDLED_COPIES. A copy that is not the official bytes today is in
 *      OPEN_COPIES with the finding that owns it.
 *   6. Each adult or public frame in ADULT_HEADERS carries the logo: through
 *      the web component, as an image of an official file with alt text that
 *      names Aivo, or on native through the bundled file. No registered file
 *      holds a typed brand (an element whose whole text is "Aivo", "AIVO" or
 *      "Aivo Learning").
 *   7. Every HTML page under ONE_PRODUCT_SAMPLE_ROOT (Codex's D15 samples)
 *      and under FOCUS_SAMPLE_ROOT (Codex's D17 samples)
 *      marks its logo image with `data-aivo-logo`; the image is an official
 *      file embedded whole, with alt text that names Aivo. A page with no
 *      brand on it says so with <meta name="aivo-brand" content="none">. No
 *      page holds a typed brand, an unmarked logo image or a redrawn one. The
 *      folder may be absent; once it exists every page in it is checked.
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
  // The public site's header (components/gate3/Shell.tsx) and its JSON-LD.
  "apps/web/public/gate3/logo.png": "apps/web/public/assets/aivo-logo-purple-sm.png",
  "apps/web/public/family-editorial/logo.png": "apps/web/public/assets/aivo-logo-purple-sm.png",
  // The platform console's sign-in panel and control-plane frame.
  "apps/platform-admin/public/assets/aivo-logo-white-sm.png": "apps/web/public/assets/aivo-logo-white-sm.png",
};

/**
 * Copies that are served under an official file's name and are NOT its bytes
 * today: copy -> { original, open }. Each is reported, not failed, until its
 * owner replaces the bytes; then the gate fails until the entry moves to
 * BUNDLED_COPIES, so the list only shrinks. `open` starts with the finding id
 * and the owning lane.
 */
export const OPEN_COPIES = {
  "apps/platform-admin/public/assets/aivo-logo-purple-sm.png": {
    original: "apps/web/public/assets/aivo-logo-purple-sm.png",
    open: "MT-16 (codex): replace with the pinned bytes, then move this entry to BUNDLED_COPIES",
  },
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

/** Codex's D15 samples. Every HTML page under it is held to checkBrandSample. */
export const ONE_PRODUCT_SAMPLE_ROOT = "design/samples/2026-12-one-product";

/**
 * Codex's D17 samples (Aivo Focus). Held to the same rule, page by page. The
 * two pages draw their screens from script, so this proves the frame each
 * screen is drawn in carries the official file; what a script draws inside it
 * is checked in a browser by the samples' own verifier and the lead's review.
 */
export const FOCUS_SAMPLE_ROOT = "design/samples/2026-12-focus";

/**
 * Adult and public chrome that carries the brand (D15; one-product/BRIEF.md
 * section 3.1). `kind` says how the file is judged:
 *
 *   component  it renders <AivoLogo> from the brand component;
 *   image      it renders an image whose `src` is an official file (or a
 *              bundled copy) under `publicDir`, with alt text;
 *   native     it shows the bundled file, labelled or explicitly decorative;
 *   mounts     it renders the component `mounts.component`, and
 *              `mounts.file` (itself registered here) carries the logo;
 *   screen     a screen inside a frame that already carries the logo: it only
 *              may not type the brand.
 *
 * Every kind also fails on a typed brand. `open` names the finding and the
 * owning lane of an entry that does not pass yet; it is printed, not failed,
 * and the gate fails once the entry passes with the marker still on it. A
 * rebuilt frame (Phase B) is added here in the commit that first mounts it.
 */
export const ADULT_HEADERS = [
  // Access frame.
  { frame: "access", file: "apps/web/src/app/(auth)/layout.tsx", kind: "component" },
  {
    frame: "access (onboarding)",
    file: "apps/web/src/app/onboarding/layout.tsx",
    kind: "component",
    open: "AU-12 (codex): onboarding has no shared frame; each page draws its own logo or none",
  },
  // Family workspace.
  {
    frame: "family workspace",
    file: "apps/web/src/components/parent/ParentShell.tsx",
    kind: "mounts",
    mounts: { component: "ParentTopbar", file: "apps/web/src/components/parent/ParentTopbar.tsx" },
  },
  { frame: "family workspace", file: "apps/web/src/components/parent/ParentTopbar.tsx", kind: "component" },
  {
    frame: "family workspace (/family/**)",
    file: "apps/web/src/components/family-iep/home/FamilyChrome.tsx",
    kind: "component",
    open: "FA-2 (codex): the family IEP pages have no shell and no logo",
  },
  // Educator workspace.
  {
    frame: "educator workspace",
    file: "apps/web/src/components/shell/RoleAppShell.tsx",
    kind: "mounts",
    mounts: { component: "Topbar", file: "apps/web/src/components/shell/Topbar.tsx" },
  },
  { frame: "educator workspace", file: "apps/web/src/components/shell/Topbar.tsx", kind: "component" },
  { frame: "workspace navigation", file: "apps/web/src/components/shell/DesktopSidebar.tsx", kind: "component" },
  { frame: "workspace navigation", file: "apps/web/src/components/shell/TabletRail.tsx", kind: "component" },
  // Assessments and the screens around them.
  { frame: "assessment", file: "apps/web/src/components/assessment/RoleAssessmentRunner.tsx", kind: "component" },
  { frame: "assessment", file: "apps/web/src/components/assessment/AssessmentRunner.tsx", kind: "component" },
  {
    frame: "assessment request",
    file: "apps/web/src/components/prelearner/UI.tsx",
    kind: "component",
    open: 'MT-12 (codex): a typed "Aivo Learning" breadcrumb in the frame that already shows the logo',
  },
  {
    frame: "assessment request",
    file: "apps/web/src/components/prelearner/AccessAndLearner.tsx",
    kind: "screen",
    open: 'MT-12 (codex): a typed "AIVO Learning" heading on the invitation',
  },
  {
    frame: "assessment request (mobile)",
    file: "apps/mobile/src/preparation/Respondent.tsx",
    kind: "screen",
    open: 'MT-12 (antigravity): a typed "AIVO Learning" heading on the invitation',
  },
  {
    frame: "profile review",
    file: "apps/web/src/app/profile-review/[learnerId]/ProfileReviewClient.tsx",
    kind: "component",
    open: "IA-19 (codex): profile review has no shell and no logo",
  },
  // Public site.
  { frame: "public site", file: "apps/web/src/components/gate3/Shell.tsx", kind: "image", publicDir: "apps/web/public" },
  { frame: "public site", file: "apps/web/src/components/marketing/nav/SiteHeader.tsx", kind: "component" },
  { frame: "public site (campaign)", file: "apps/web/src/components/marketing/landing/CampaignHeader.tsx", kind: "component" },
  // Platform admin sign-in.
  {
    frame: "platform admin sign-in",
    file: "apps/platform-admin/src/app/login/AuthScreenFrame.tsx",
    kind: "image",
    publicDir: "apps/platform-admin/public",
    open: "AU-7 (codex): the sign-in card shows the square icon, not the official logo",
  },
  {
    frame: "platform admin sign-in (control plane)",
    file: "apps/platform-admin/src/app/login/ControlBrand.tsx",
    kind: "image",
    publicDir: "apps/platform-admin/public",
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

/**
 * Judge the copies known not to be the official bytes yet.
 * @returns {{ failures: string[], open: string[] }}
 */
export function checkOpenCopies(readBytes, logos = OFFICIAL_LOGOS, openCopies = OPEN_COPIES) {
  const failures = [];
  const open = [];
  for (const [copy, { original, open: item }] of Object.entries(openCopies)) {
    const bytes = readBytes(copy);
    if (!(original in logos)) failures.push(`${copy} is registered as a copy of ${original}, which is not an official file.`);
    else if (bytes === null) {
      failures.push(`${copy} is registered in OPEN_COPIES and does not exist. Remove its entry (${item}).`);
    } else if (sha256(bytes) === logos[original]) {
      failures.push(
        `${copy} is now ${original}, byte for byte, and OPEN_COPIES still marks it open (${item}). ` +
          `Move it to BUNDLED_COPIES so it stays pinned.`,
      );
    } else open.push(`${copy}: not the bytes of ${original} [${item}]`);
  }
  return { failures, open };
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
  for (const tag of images) problems.push(...embeddedLogoProblems(tag, digests));

  const typed = typedBrandInMarkup(visibleMarkup(html));
  if (typed) problems.push(typed);
  return problems;
}

/** Problems with one sample `<img>` that stands for the logo: official bytes, embedded whole, named. */
function embeddedLogoProblems(tag, digests) {
  const problems = [];
  const src = attribute(tag, "src") ?? "";
  const prefix = "data:image/png;base64,";
  if (!src.startsWith(prefix)) {
    problems.push("the logo is not embedded as a PNG data URI, so the sample does not carry it offline");
  } else if (!digests.has(sha256(Buffer.from(src.slice(prefix.length), "base64")))) {
    problems.push("the embedded logo is not an official file's own bytes (redrawn, re-encoded or resized)");
  }
  const alt = (attribute(tag, "alt") ?? "").trim();
  if (!/\baivo\b/i.test(alt)) problems.push(`the logo's alt text is ${JSON.stringify(alt)}; it names Aivo`);
  return problems;
}

/** The typed-brand problem of a sample's visible markup, or null. */
function typedBrandInMarkup(markup) {
  const typed = /<([a-z][\w-]*)\b[^>]*>\s*aivo(?:\s+learning)?\s*<\/\1\s*>/i.exec(markup);
  return typed ? `a typed brand stands in for the logo: ${typed[0].replace(/\s+/g, " ").slice(0, 80)}` : null;
}

/** Whether a D15 sample page declares that it shows no brand at all. */
function declaresNoBrand(markup) {
  for (const tag of markup.match(/<meta\b[^>]*>/gi) ?? []) {
    if ((attribute(tag, "name") ?? "").toLowerCase() === "aivo-brand") {
      return (attribute(tag, "content") ?? "").trim().toLowerCase() === "none";
    }
  }
  return false;
}

const BRAND_NAME_ONLY = /^aivo(?:\s+learning)?(?:\s+logo)?$/i;

/**
 * Problems with one adult, public or document sample of D15
 * (design/samples/2026-12-one-product/**).
 *
 * The logo is `<img data-aivo-logo alt="Aivo Learning" src="data:image/png;base64,...">`:
 * an official file embedded whole. A page shows it at least once (a page may
 * draw several screens, each with its own), unless it declares
 * `<meta name="aivo-brand" content="none">`, as a sheet of parts with no frame
 * does. A learner header (`<header id="learner-header">`) counts as a marked
 * logo and is held to checkEvidence's rule by the caller.
 *
 * @param {string} html the sample
 * @param {Iterable<string>} officialDigests SHA-256 of every official file
 */
export function checkBrandSample(html, officialDigests = Object.values(OFFICIAL_LOGOS)) {
  const problems = [];
  const digests = new Set(officialDigests);
  const markup = visibleMarkup(html);
  const hasLearnerHeader = learnerHeader(html) !== null;
  // The learner header's own image is judged by checkEvidence.
  const outside = markup.replace(/<header\b[^>]*\bid\s*=\s*["']learner-header["'][^>]*>[\s\S]*?<\/header\s*>/gi, "");

  const marked = [];
  for (const tag of outside.match(/<[a-z][\w-]*\b[^>]*\sdata-aivo-logo\b[^>]*>/gi) ?? []) {
    if (/^<img\b/i.test(tag)) marked.push(tag);
    else {
      problems.push(
        `data-aivo-logo is on ${tag.slice(0, 40).replace(/\s+/g, " ")}…; the logo is an <img> of the official file, never drawn`,
      );
    }
  }
  const none = declaresNoBrand(markup);
  if (none && (marked.length > 0 || hasLearnerHeader)) {
    problems.push('the page declares <meta name="aivo-brand" content="none"> and shows a logo; remove one');
  }
  if (!none && marked.length === 0 && !hasLearnerHeader) {
    problems.push(
      "no official logo on the page: mark the frame's logo image with data-aivo-logo, or declare " +
        '<meta name="aivo-brand" content="none"> on a page that shows no brand',
    );
  }
  for (const tag of marked) problems.push(...embeddedLogoProblems(tag, digests));

  for (const tag of outside.match(/<img\b[^>]*>/gi) ?? []) {
    if (/\sdata-aivo-logo\b/i.test(tag)) continue;
    if (BRAND_NAME_ONLY.test((attribute(tag, "alt") ?? "").trim())) {
      problems.push("an image named as the Aivo logo is not marked data-aivo-logo, so its bytes are not checked");
    }
  }
  for (const tag of outside.match(/<svg\b[^>]*>/gi) ?? []) {
    const name = (attribute(tag, "aria-label") ?? attribute(tag, "title") ?? "").trim();
    if (BRAND_NAME_ONLY.test(name)) problems.push("an <svg> stands in for the logo; the logo is the official file, never redrawn");
  }

  const typed = typedBrandInMarkup(markup);
  if (typed) problems.push(typed);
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

/** A typed brand in JSX: an element whose whole text is the brand name. */
export function typedBrandInSource(source) {
  const m = />\s*(?:aivo|Aivo|AIVO)(?:\s+[Ll]earning)?\s*<\//.exec(code(source));
  return m ? `types the brand (${m[0].replace(/\s+/g, " ").trim()}); the brand is the official logo` : null;
}

/**
 * Problems with a frame that shows the logo as an image of an official file.
 * @param {string} source
 * @param {string} publicDir the app's public folder, repository-relative
 * @param {Iterable<string>} officialFiles repository paths that are official bytes (pinned files and bundled copies)
 */
export function checkImageHeader(source, publicDir, officialFiles) {
  const official = new Set(officialFiles);
  const tags = code(source).match(/<(?:Image|img)\b[^>]*?>/g) ?? [];
  const logos = tags.filter((tag) => {
    const src = attribute(tag, "src");
    return src !== null && official.has(path.posix.join(publicDir, src));
  });
  if (logos.length === 0) return [`does not show an official logo file from ${publicDir}`];
  const problems = [];
  for (const tag of logos) {
    const literal = attribute(tag, "alt");
    const translated = /\salt=\{[^}]+\}/.test(tag);
    if (!translated && !/\baivo\b/i.test(literal ?? "")) {
      problems.push(`shows the logo with alt text ${JSON.stringify(literal ?? "")}; it names Aivo`);
    }
  }
  return problems;
}

/** Problems with one adult or public header, by its kind. */
export function checkAdultHeader(header, readText, officialFiles, headers = ADULT_HEADERS) {
  const source = readText(header.file);
  if (source === null) return null;
  const problems = [];
  if (header.kind === "component") problems.push(...checkWebHeader(source));
  else if (header.kind === "native") problems.push(...checkNativeHeader(source));
  else if (header.kind === "image") problems.push(...checkImageHeader(source, header.publicDir, officialFiles));
  else if (header.kind === "mounts") {
    const { component, file } = header.mounts;
    const text = code(source);
    if (!new RegExp(`<${component}\\b`).test(text) || !new RegExp(`import\\s*\\{[^}]*\\b${component}\\b[^}]*\\}\\s*from`).test(text)) {
      problems.push(`does not render <${component}>, which carries the logo`);
    }
    const target = headers.find((h) => h.file === file);
    if (!target || target.kind === "mounts" || target.open) {
      problems.push(`mounts ${file}, which is not a registered header that carries the logo`);
    } else {
      const inner = checkAdultHeader(target, readText, officialFiles, headers);
      if (inner === null) problems.push(`mounts ${file}, which does not exist`);
      else for (const problem of inner) problems.push(`${file} ${problem}`);
    }
  } else if (header.kind !== "screen") problems.push(`has an unknown kind ${JSON.stringify(header.kind)}`);
  const typed = typedBrandInSource(source);
  if (typed) problems.push(typed);
  return problems;
}

/**
 * Judge the registered adult and public headers.
 * @returns {{ failures: string[], open: string[] }}
 */
export function checkAdultHeaders(readText, headers = ADULT_HEADERS, officialFiles = [...Object.keys(OFFICIAL_LOGOS), ...Object.keys(BUNDLED_COPIES)]) {
  const failures = [];
  const open = [];
  for (const header of headers) {
    const problems = checkAdultHeader(header, readText, officialFiles, headers);
    if (problems === null) {
      failures.push(`${header.file} is registered as a header of the ${header.frame} frame and does not exist. Update ADULT_HEADERS.`);
    } else if (header.open) {
      if (problems.length === 0) {
        failures.push(
          `${header.file} now passes, and ADULT_HEADERS still marks it open (${header.open}). ` +
            `Remove the marker so the header stays checked.`,
        );
      } else open.push(`${header.file}: ${problems.join("; ")} [${header.open}]`);
    } else {
      for (const problem of problems) failures.push(`${header.file} ${problem}`);
    }
  }
  return { failures, open };
}

/** Every .html under the D15 sample folder; none when the folder is absent. */
export function oneProductSamples(root, sampleRoot = ONE_PRODUCT_SAMPLE_ROOT) {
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
      else if (entry.name.endsWith(".html")) found.push(rel);
    }
  };
  walk(sampleRoot);
  return found.sort();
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
  const openCopies = checkOpenCopies(readBytes);
  failures.push(...openCopies.failures);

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

  const adultHeaders = checkAdultHeaders(readText);
  failures.push(...adultHeaders.failures);

  const brandSamples = oneProductSamples(repoRoot);
  const focusSamples = oneProductSamples(repoRoot, FOCUS_SAMPLE_ROOT);
  for (const sample of [...brandSamples, ...focusSamples]) {
    for (const problem of checkBrandSample(readText(sample) ?? "")) failures.push(`${sample}: ${problem}`);
  }

  if (failures.length > 0) {
    console.error("FAIL: official Aivo Learning logo (D11)\n");
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
  const copies = Object.keys(BUNDLED_COPIES).length;
  console.log(
    `OK: ${Object.keys(OFFICIAL_LOGOS).length} official logo files and ${copies} bundled ${copies === 1 ? "copy" : "copies"} match their pins; ` +
      `${samples.length} learner design sample(s) embed the official file; ` +
      `${LEARNER_HEADERS.length - headers.open.length} of ${LEARNER_HEADERS.length} learner headers carry it; ` +
      `${ADULT_HEADERS.length - adultHeaders.open.length} of ${ADULT_HEADERS.length} adult and public headers carry it; ` +
      `${brandSamples.length} one-product sample page(s) checked; ` +
      `${focusSamples.length} Focus sample page(s) checked.`,
  );
  for (const item of [...openCopies.open, ...headers.open, ...adultHeaders.open]) console.log(`  open: ${item}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
