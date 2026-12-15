#!/usr/bin/env node
/**
 * check-public-claims.mjs
 *
 * The public-claims release gate. Every compliance, capability, pricing, or
 * scope statement on a public surface must trace to an approved record in
 * packages/public-claims-registry/src/records.json. This gate fails the build
 * on:
 *
 *   P0 — registry integrity: expired records, duplicate ids, structural
 *        problems (renderable records without evidence, independent claims
 *        without a validator)
 *   P0 — draft markers in public content: [Date], [confirm], "confirm before
 *        publishing", "template to populate", "state your RPO/RTO", bracketed
 *        example values, internal drafting notes, TODO/FIXME/HACK
 *   P0 — prohibited wordings: the union of every record's
 *        prohibitedAlternatives (fabricated capability, retired terminology,
 *        overclaimed certifications, contradicted pricing)
 *   P0 — SOC 2 wording drift: any public line mentioning SOC 2 must either be
 *        a registry-approved rendering (localizedText) or an explicit denial
 *   P0 — emotion-inference / meltdown-prediction / diagnostic capability
 *        claims stated positively
 *   P0 — learner-count caps ("up to N learners") contradicting the
 *        per-learner subscription rule, in any locale
 *   P1 — trial-length drift (a 30-day trial claim while the plan catalog says
 *        14) in any locale
 *   P1 — "certified" / "audited" / "compliant" / "certification" used
 *        affirmatively outside an approved rendering or denial
 *   P1 — unavailable-report claims (a pen-test/VPAT/ACR/SOC 2 report described
 *        as available when none exists)
 *   P0 — launch scope (P11, scripts/release/public-scope-claims.mjs) in public
 *        scope: universal coverage ("all curricula"), diagnostic/autism-test
 *        equivalence, savings claims, provider/model internals outside the
 *        legal subprocessor register, and a Free claim that contradicts the
 *        plan catalog ($0, no card)
 *   P1 — a coverage-bearing phrase (grade band/level, subject/language count,
 *        curriculum name, offline, functioning level, neurodivergent profile)
 *        that no advertised claim of docs/release/launch-coverage-matrix.json
 *        registered for that dimension and surface explains
 *   P1 — a WITHDRAWN claim of the matrix whose phrase is still in public copy
 *        (withdrawing a claim means the copy no longer carries it)
 *   P1 (--release only) — an advertised claim of the matrix that rests on
 *        statically unqualified slices (rights not cleared / in scope, or no
 *        supported serving evaluation for every combination and learning
 *        profile). Nothing waives it: the matrix accepts no exception field.
 *        Without --release (the per-change gate, `pnpm release:gate`) such a
 *        claim is listed in the report's launchScopeUnqualified and printed,
 *        not failed: qualification needs real-environment evidence (serving
 *        evaluations, signed stage decisions, executed journeys) that no
 *        change can produce, so failing every change on it would deadlock the
 *        repository, and an engineer-recorded waiver would be a fake decision.
 *        The production certificate runs the gate with --release, and refuses
 *        FULL_GO on the same claims through its coverage condition.
 *   P0 — the launch coverage matrix itself is invalid, or a launch-scope rule
 *        no longer detects its own inline samples
 *
 * There is NO allowlist for defects. The only pass conditions are: the exact
 * approved renderings in the registry, explicit denial phrasing, and
 * structural exclusions (tests, build output, this gate, the registry that
 * defines the vocabulary).
 *
 * One narrow, dated exception (D15, 2026-12-14): scripts/release/
 * public-claims-held.json. When the gate's scope grew to the folders the
 * one-product review found outside it, one of them already held findings and
 * is not reachable by the public: a page that is dead behind a permanent
 * redirect and waits for deletion. (A second, the role-gated investor page,
 * was held at first; the owner had it removed on 2026-12-14.) Its
 * findings are HELD: listed in every run, owned, tied to a finding id, and
 * failing again on the entry's expiry (at most 30 days from its record date).
 * A held entry never covers a new finding (the count is exact), must be
 * lowered or removed the moment a finding is fixed, and is refused outside
 * HELD_SCOPES below, so it cannot be used for copy a visitor can read.
 *
 * Output: .sweep/findings-check-public-claims.json (deterministic, ran_at
 * null) + human lines. Exit 1 on any P0/P1.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile, statListed } from "./ci/listed-files.mjs";
import { compileClaimPattern, validateLaunchMatrix } from "./release/launch-coverage-core.mjs";
import { freePlanFacts, runSelfTest as launchScopeSelfTest, scanPublicLine, surfaceOf } from "./release/public-scope-claims.mjs";
import { blankSourceComments } from "./release/source-comments.mjs";
import { blankSourceBindingBrackets } from "./release/source-bindings.mjs";
import { loadProductionFlags, scanFlagBackedClaims } from "./release/flag-backed-claims.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
// --root <dir>: scan another checkout (the planted-overclaim tests run the
// real gate against a disposable copy; production runs never pass it).
const rootIdx = argv.indexOf("--root");
const ROOT = rootIdx >= 0 && argv[rootIdx + 1] ? path.resolve(argv[rootIdx + 1]) : path.resolve(__dirname, "..");
// --now <iso>: the clock registry records expire against (an offline
// certificate reproduction passes its own clock).
const nowIdx = argv.indexOf("--now");
const NOW = nowIdx >= 0 && Number.isFinite(Date.parse(argv[nowIdx + 1] ?? "")) ? Date.parse(argv[nowIdx + 1]) : Date.now();

const args = new Set(argv);
// --release: judge the copy as a RELEASE would — an advertised claim resting on
// unqualified slices is a P1 finding (the production certificate runs this).
const RELEASE = args.has("--release");
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-public-claims";
// A release-mode run never overwrites the per-change findings the release gate reads.
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}${RELEASE ? ".release" : ""}.json`);
const REGISTRY_FILE = path.join(ROOT, "packages/public-claims-registry/src/records.json");
const PROD_FLAGS = loadProductionFlags(ROOT);

/* ------------------------------ Targets ------------------------------- */

const TARGET_GLOBS = [
  "apps/web/src/content/legal",
  "apps/web/messages",
  "apps/web/src/app/(marketing)",
  "apps/web/src/app/(approved-marketing)",
  "apps/web/src/components/marketing",
  // D15 (one product, MT-7): the folders that render most English public
  // pages, the campaign landing, the quiz and legal routes, and the case
  // study page that shows pilot outcomes. Before 2026-12-14 none of them was
  // scanned.
  "apps/web/src/components/gate3",
  "apps/web/src/app/(campaign)",
  "apps/web/src/app/case-study",
  "apps/web/src/app/quiz",
  "apps/web/src/app/legal",
  "apps/web/src/app/onboarding",
  "apps/web/src/app/(auth)/signup",
  "apps/web/src/components/onboarding",
  "apps/web/src/app/parent/billing",
  "apps/web/src/components/parent/billing",
  "apps/web/src/components/parent/LearnerPlanManager.tsx",
  "apps/web/src/lib/billing",
  "apps/web/src/lib/seo.ts",
  "apps/web/src/lib/app-stores.ts",
  "apps/web/src/lib/marketing/support-cost-comparison.ts",
  "apps/shop/src",
  "apps/help-center/src/content",
  "apps/help-center/messages",
  "apps/mobile/store",
  "apps/mobile/src/messages",
  "packages/mobile-store-contract/src",
  "services/comms-svc/src/lib/templates.ts",
  "services/comms-svc/src/routes",
  // D15: the report documents families and staff download (the PDF layout and
  // runners, the report catalogue, the role exports and their routes). The
  // staff audit-evidence export under src/workforce holds no report copy.
  "services/reports-svc/templates",
  "services/reports-svc/src/runners",
  "services/reports-svc/src/registry",
  "services/reports-svc/src/role-exports",
  "services/reports-svc/src/routes",
  "docs/enterprise/admin-guide.md",
  "docs/enterprise/README.md",
];
const FLAG_CLAIM_TARGETS = [
  "apps/help-center/src/app/(site)",
  "apps/help-center/src/components",
  "docs/mobile-app/21-store-review-package.md",
];

const TARGET_EXTS = new Set([".md", ".mdx", ".json", ".ts", ".tsx", ".js", ".jsx", ".html"]);

// Structural exclusions only — never used to hide a real public-claim defect.
const EXCLUDE_SUBSTRINGS = [
  "/node_modules/",
  "/dist/",
  "/.next/",
  "/__tests__/",
  ".test.",
  ".spec.",
  "/publication.ts", // defines the draft-marker vocabulary for the runtime guard
  "/assets/",
];

function listFiles(entry) {
  const abs = path.join(ROOT, entry);
  if (!fs.existsSync(abs)) return [];
  const stat = fs.statSync(abs);
  if (stat.isFile()) return [abs];
  const out = [];
  const walk = (dir) => {
    for (const name of readListedDir(dir)) {
      const p = path.join(dir, name);
      const s = statListed(p);
      if (!s) continue; // listed, then removed
      if (s.isDirectory()) walk(p);
      else if (TARGET_EXTS.has(path.extname(p))) out.push(p);
    }
  };
  walk(abs);
  return out;
}

/* ------------------------------ Registry ------------------------------ */

const registry = JSON.parse(fs.readFileSync(REGISTRY_FILE, "utf8"));
const records = registry.records;
// NOW (above): the clock registry records expire against.

const findings = [];
const rel = (p) => path.relative(ROOT, p);
const add = (file, line, severity, message, evidence) =>
  findings.push({ file, line, severity, message, evidence: evidence?.slice(0, 220) ?? "" });

// -- Registry integrity (P0) --
{
  const regRel = rel(REGISTRY_FILE);
  const seen = new Set();
  for (const r of records) {
    if (seen.has(r.claimId)) add(regRel, 1, "P0", `duplicate claimId ${r.claimId}`, r.claimId);
    seen.add(r.claimId);
    if (r.expiresAt && NOW >= Date.parse(r.expiresAt)) {
      add(regRel, 1, "P0", `claim ${r.claimId} is EXPIRED (${r.expiresAt}) — re-verify or withdraw before building`, r.publicText);
    }
    const renderable = r.status === "verified" || r.status === "independently_verified";
    if (renderable && (!r.evidenceRefs || r.evidenceRefs.length === 0)) {
      add(regRel, 1, "P0", `renderable claim ${r.claimId} has no evidenceRefs`, r.publicText);
    }
    if (renderable && !r.verifiedAt) add(regRel, 1, "P0", `renderable claim ${r.claimId} has no verifiedAt`, "");
    if (r.status === "independently_verified") {
      if (!r.independentValidator) add(regRel, 1, "P0", `${r.claimId}: independently_verified without independentValidator`, "");
      if (r.evidenceType !== "external_report") add(regRel, 1, "P0", `${r.claimId}: independently_verified without external_report evidence`, "");
    }
  }
}

/* ------------------------ Pilot figures (D15, P0) ---------------------- */
// The pilot page shows reported figures and their limits. They are the
// pilot-summary record's: its figures.series, its approved English sentences and
// its disclosure (owner, 2026-12-14, D15 choice 15: the averages of the outcomes
// of the 47 pilot learners, shown with today's caveats). The page's data file and
// its English catalogue must equal the record, so a number or a caveat cannot
// change on the page alone. Change the record first, with the owner; then the page.
const PILOT_PAGE_FILES = {
  page: "apps/web/src/components/gate3/Pilot.tsx",
  data: "apps/web/src/components/gate3/pilotData.ts",
  messages: "apps/web/src/components/gate3/pilotMessages.json",
};
// The English sentences that say what the figures are, and the four limits.
const PILOT_PINNED_KEYS = ["measured", "scope", "join", "measurement", "comparison", "english"];
/** `export const <name> = [...] as const;` in a data file, as rows of numbers; null when absent or not numbers. */
function readNumberRows(source, name) {
  const m = new RegExp(`export const ${name}\\s*=\\s*(\\[[\\s\\S]*?\\])\\s*as const;`).exec(source);
  if (!m) return null;
  if (!/^[\d\s.,\-[\]]+$/.test(m[1])) return null;
  try {
    return JSON.parse(m[1].replace(/,(\s*\])/g, "$1"));
  } catch {
    return null;
  }
}
{
  const present = Object.values(PILOT_PAGE_FILES).filter((f) => fs.existsSync(path.join(ROOT, f)));
  if (present.length > 0) {
    const regRel = rel(REGISTRY_FILE);
    const pilot = records.find((r) => r.claimId === "pilot-summary");
    const renderable = pilot && (pilot.status === "verified" || pilot.status === "independently_verified");
    if (!renderable) {
      add(regRel, 1, "P0", "the pilot page exists and no renderable pilot-summary record does: the page may not show pilot figures", present.join(", "));
    } else if (!pilot.figures?.series || !pilot.figures.source || !pilot.disclosure) {
      add(regRel, 1, "P0", "pilot-summary must carry figures (a source and its series) and a disclosure", "");
    } else {
      const read = (f) => {
        try {
          return fs.readFileSync(path.join(ROOT, f), "utf8");
        } catch {
          return null;
        }
      };
      const data = read(PILOT_PAGE_FILES.data);
      if (data === null) {
        add(PILOT_PAGE_FILES.data, 1, "P0", "the pilot page's data file is missing: its figures are pinned to the pilot-summary record", "");
      } else {
        for (const [name, rows] of Object.entries(pilot.figures.series)) {
          const found = readNumberRows(data, name);
          if (found === null) {
            add(PILOT_PAGE_FILES.data, 1, "P0", `pilot figures: the series "${name}" of the pilot-summary record is not in the data file as rows of numbers`, "");
          } else if (JSON.stringify(found) !== JSON.stringify(rows)) {
            add(PILOT_PAGE_FILES.data, 1, "P0", `pilot figures: "${name}" differs from the pilot-summary record — change the record first, with the owner`, JSON.stringify(found));
          }
        }
      }
      const messages = read(PILOT_PAGE_FILES.messages);
      let en = null;
      try {
        en = messages === null ? null : JSON.parse(messages).en ?? null;
      } catch {
        en = null;
      }
      if (en === null) {
        add(PILOT_PAGE_FILES.messages, 1, "P0", "the pilot page's English catalogue is missing or unreadable: its caveats are pinned to the pilot-summary record", "");
      } else {
        const approved = new Set(pilot.localizedText?.en ?? []);
        for (const key of PILOT_PINNED_KEYS) {
          if (typeof en[key] !== "string" || !approved.has(en[key])) {
            add(PILOT_PAGE_FILES.messages, 1, "P0", `pilot caveats: en.${key} is not an approved sentence of the pilot-summary record — change the record first, with the owner`, String(en[key] ?? ""));
          }
        }
        // Every sentence of the record's disclosure is in the page's catalogue.
        const pageText = PILOT_PINNED_KEYS.map((key) => en[key] ?? "").join(" ");
        for (const sentence of pilot.disclosure.match(/[^.]+\./g) ?? []) {
          if (!pageText.includes(sentence.trim())) {
            add(PILOT_PAGE_FILES.messages, 1, "P0", "pilot caveats: a sentence of the pilot-summary disclosure is not on the page", sentence.trim());
          }
        }
        // And the page draws them: the method section lists each of the four.
        const pageSource = read(PILOT_PAGE_FILES.page);
        if (pageSource !== null) {
          for (const key of ["join", "measurement", "comparison", "english"]) {
            if (!new RegExp(`\\bt\\.${key}\\b`).test(pageSource)) {
              add(PILOT_PAGE_FILES.page, 1, "P0", `pilot caveats: the page no longer draws t.${key}, a limit the pilot-summary record requires beside the figures`, "");
            }
          }
        }
      }
    }
  }
}

/* --------------------------- Launch scope (P11) ------------------------ */
// Advertised coverage must match docs/release/launch-coverage-matrix.json, and
// the Free claim must match the plan catalog. A matrix that does not validate,
// or a rule that stopped detecting its own samples, fails the gate (P0).
const MATRIX_FILE = path.join(ROOT, "docs/release/launch-coverage-matrix.json");
const SERVING_MATRIX_FILE = path.join(ROOT, "ml/evals/coverage/supported-matrix.json");
const REQUIREMENTS_FILE = path.join(ROOT, "docs/release/production-certificate-requirements.json");
const PLANS_FILE = path.join(ROOT, "packages/billing-entitlements/src/plans.ts");
const readJsonOrNull = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};
const CLAIM_PATTERNS = [];
// Patterns of WITHDRAWN claims: their phrase may not stay in public copy.
const WITHDRAWN_PATTERNS = [];
// Advertised claims resting on unqualified slices (listed in the report and
// the text output; P1 findings with --release).
const LAUNCH_SCOPE_UNQUALIFIED = [];
let FREE_FACTS = null;
{
  const matrixRel = rel(MATRIX_FILE);
  const matrix = readJsonOrNull(MATRIX_FILE);
  const requirements = readJsonOrNull(REQUIREMENTS_FILE);
  if (!matrix) {
    add(matrixRel, 1, "P0", "launch coverage matrix is missing or unreadable — advertised coverage cannot be checked", "");
  } else {
    const journeyIds = requirements ? new Set((requirements.journeys ?? []).map((j) => j.id)) : null;
    const { problems, claims } = validateLaunchMatrix(matrix, {
      servingMatrix: readJsonOrNull(SERVING_MATRIX_FILE),
      fileExists: (p) => fs.existsSync(path.join(ROOT, p)),
      journeyIds,
    });
    for (const problem of problems) add(matrixRel, 1, "P0", `launch coverage matrix: ${problem}`, "");
    for (const c of matrix.advertisedClaims ?? []) {
      if (c?.state !== "advertised" && c?.state !== "withdrawn") continue;
      for (const src of c.patterns ?? []) {
        try {
          const compiled = { id: c.id, re: compileClaimPattern(src), dimensions: Array.isArray(c.dimensions) ? c.dimensions : [], surfaces: Array.isArray(c.surfaces) ? c.surfaces : [] };
          (c.state === "advertised" ? CLAIM_PATTERNS : WITHDRAWN_PATTERNS).push(compiled);
        } catch {
          /* reported by validateLaunchMatrix */
        }
      }
    }
    // Registering a phrase is not qualifying it. An advertised claim resting
    // on slices whose rights or evaluation cannot qualify them is listed (and
    // is a P1 finding with --release); nothing in the matrix can waive it.
    for (const c of claims) {
      if (c.state !== "advertised" || c.staticallyUnqualifiedSlices.length === 0) continue;
      LAUNCH_SCOPE_UNQUALIFIED.push({ claim: c.id, unqualifiedSlices: c.staticallyUnqualifiedSlices });
      if (RELEASE) {
        add(matrixRel, 1, "P1", `advertised claim ${c.id} rests on slices that are not qualified (${c.staticallyUnqualifiedSlices.join(", ")}) — a release may advertise only qualified coverage: qualify the slices, or narrow the copy and withdraw the claim`, "");
      }
    }
  }
  try {
    FREE_FACTS = freePlanFacts(fs.readFileSync(PLANS_FILE, "utf8"));
  } catch {
    FREE_FACTS = null;
  }
  if (!FREE_FACTS) add(rel(PLANS_FILE), 1, "P0", "the Free plan's amountCents / requiresPaymentMethodForTrial could not be read — the Free claim cannot be checked against the product", "");
  for (const failure of launchScopeSelfTest()) add("scripts/release/public-scope-claims.mjs", 1, "P0", `launch-scope rule self-test failed: ${failure}`, "");
}

/* ------------------------------ Vocab -------------------------------- */

const DRAFT_MARKERS = [
  [/\[Date\]/, "[Date] placeholder"],
  [/\[confirm/i, "bracketed confirm placeholder"],
  [/confirm(?:ed)? before publi(?:shing|cation)/i, "confirm-before-publishing instruction"],
  [/confirm\/adjust/i, "confirm/adjust instruction"],
  [/template to populate/i, "template-to-populate instruction"],
  [/populate and (keep|maintain)/i, "populate-and-maintain instruction"],
  [/populate with the specific/i, "populate-with instruction"],
  [/state your (committed )?(rpo|rto)/i, "state-your-RPO/RTO instruction"],
  // `](` is a markdown link, not a placeholder.
  [/\[(In progress|Planned|Available|If pursued|Timeline|Observation window|Cadence|Region(\(s\))?|Short.?lived|Browser|OS|Supports|Device|Platform|Tool)\b[^\]]*\](?!\()/, "bracketed status placeholder"],
  [/\[\d+(?:[–-]\d+)?\]\s*(days?|months?|business days|years?|y\b|[hm]\b)/i, "bracketed numeric placeholder"],
  [/RPO \[\d+h?\]|RTO \[\d+h?\]/i, "bracketed RPO/RTO placeholder"],
  [/\[participates \/ does not/i, "unresolved participation placeholder"],
  [/\b(TODO|FIXME|HACK)\b/, "TODO/FIXME/HACK marker"],
  // Observed in the 2026-09-18 legal review: editorial notes explaining a
  // bracket convention that survived into published documents.
  [/to confirm and finalize/i, "confirm-and-finalize editorial note"],
  [/bracketed (values?|periods?|amounts?|dates?)/i, "bracket-convention editorial note"],
  [/values? to confirm\b/i, "values-to-confirm editorial note"],
];
// Bracket-shaped placeholders below fire only in prose files: in ts/tsx an
// ordinary array or index expression would false-positive. Internal drafting
// notes likewise.
const PROSE_DRAFT_MARKERS = [
  [/\*?\((Consider|Ensure|Maintain|Populate|Confirm)\b[^)]{0,160}\)\*?/, "internal drafting note"],
  // [as required], [As provided], [per statute], [Cure (sunset per statute)]
  [/\[(as|per|cure)\b[^\]]{0,60}\](?!\()/i, "bracketed unresolved-value placeholder"],
  // [60-day cure], [30-day cure] — any hyphen variant incl. U+2011/U+2013.
  [/\[\d+[‐‑‒–-]?\s?day[^\]]*\](?!\()/i, "bracketed period placeholder"],
  // Example value lists left in prose: "on days [1, 3, 5, 7]".
  [/\[\d+(?:\s*,\s*\d+)+\]/, "bracketed value-list placeholder"],
  // Unresolved date placeholders beyond the exact [Date] form.
  [/\[(month|year|mm\/|dd\/|yyyy)[^\]]*\](?!\()/i, "unresolved date placeholder"],
];

const DENIAL_RE =
  /\b(do(es)? not|don['’]t|never|not claim|no completed|until (the )?(report|test|audit)|will not|won['’]t|must not|prohibited|barred|banned|is(n['’]t| not)|are not|without|not yet|no longer|we do not|does not exist|nothing on this page|nothing publicly|cannot|reject|unless we say so)\b/i;

const EMOTION_CLAIMS = [
  /reads? (the )?(child|learner|student)['’]?s? (energy|emotions?|frustration|mood)/i,
  /(detects?|predicts?|prevents?|detecting|predicting|preventing) meltdowns?/i,
  /before meltdowns? (occur|happen)/i,
  /diagnos(es|e|ing) (frustration|autism|adhd|anxiety|learning disabilit)/i,
  /knows? how your child (thinks|feels)/i,
  /reads? emotions?/i,
];

const LEARNER_CAP_CLAIMS = [
  /(up to|hasta|jusqu['’]à|bis zu|até)\s*\d+\s*(learners?|lernende|estudiantes|apprenants|alunos)/i,
  /学習者は最大\d+人/,
  /학습자 최대 \d+명/,
  /最多 \d+ 位学习者/,
  /حتى \d+ متعل/,
  /अधिकतम \d+ शिक्षार्थी/,
];

const TRIAL_WORD_RE = /(trial|testzeitraum|testphase|essai|prueba|teste gratuito|teste grátis|トライアル|試用|试用|체험|परीक्षण|تجرب|النسخة التجريبية)/i;
const THIRTY_DAY_RE = /\b30\s*[--]?\s*(day|days|tage?n?|jours?|días?|dias?|日間?|일)\b|30日間/i;

// "audited" meaning "recorded in the audit log" is truthful product language;
// only external-examination phrasings are certification claims.
const CERT_WORD_RE = /\b(certified|certification|accredited|compliant)\b|\b(independently|externally|third[- ]party) audited\b|\baudited annually\b/i;
const CERT_ALLOWED = [
  /Compliance Notice/, // statutory notice titles
  /compliance@aivolearning\.com/,
  /how we comply with/i,
  /PCI[- ]?DSS/i,
  /PCI-compliant payment processor/i,
  /certification of destruction/i, // return/destroy commitment to schools
  /written certification/i, // destruction certification provided to schools on request
  /certification \(school\)/i, // the school's own certification in deletion records
];

const REPORT_AVAILABLE_RE = /\b(available|erhältlich|disponible|disponível|利用可能)\b/i;
const REPORT_SUBJECT_RE = /(penetration|pen[- ]test|VPAT|\bACR\b|SOC\s*2)/i;
const FUTURE_RE = /\b(will be|after|once|when|planned|expected|upon completion|only after)\b/i;

const SOC2_RE = /SOC\s*2/i;

// Approved renderings across all records/locales (exempt a line from claim rules).
const APPROVED_TEXTS = [];
for (const r of records) {
  if (r.status !== "verified" && r.status !== "independently_verified") continue;
  if (r.publicText) APPROVED_TEXTS.push(r.publicText);
  for (const texts of Object.values(r.localizedText ?? {})) APPROVED_TEXTS.push(...texts);
}
const SOC2_APPROVED = (() => {
  const soc2 = records.find((r) => r.claimId === "soc2-status");
  const out = [];
  if (soc2) {
    if (soc2.publicText) out.push(soc2.publicText);
    for (const texts of Object.values(soc2.localizedText ?? {})) out.push(...texts);
  }
  return out;
})();

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Also unescape JSON-encoded quotes so approved renderings match raw locale-file lines.
const normalize = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/‑/g, "-").replace(/\\"/g, '"');

const PROHIBITED = [];
for (const r of records) {
  for (const alt of r.prohibitedAlternatives ?? []) {
    if (!alt) continue;
    // Short all-caps acronyms (RPO, RTO) match case-sensitively on word
    // boundaries so they cannot fire inside unrelated words ("interpolation").
    const acronym = /^[A-Z0-9]{2,5}$/.test(alt);
    const re = acronym
      ? new RegExp(`\\b${escapeRe(alt)}\\b`)
      : new RegExp(escapeRe(normalize(alt)).replace(/\s+/g, "\\s+"), "i");
    PROHIBITED.push({ claimId: r.claimId, text: alt, re, reAll: new RegExp(re.source, `${re.flags}g`) });
  }
}

/* ------------------------------- Scan --------------------------------- */

const files = TARGET_GLOBS.flatMap(listFiles).filter(
  (f) => !EXCLUDE_SUBSTRINGS.some((s) => f.includes(s)),
);

// In locale message files, certification/report-availability rules apply only
// to namespaces that render on public surfaces; in-product admin vocabulary
// ("Indicator 13 — compliant transition IEPs", "audited read") is legitimate.
// Every other rule (prohibited wordings, SOC 2, emotion claims, learner caps,
// trial drift) applies to every namespace — an authenticated surface must not
// overclaim either.
const PUBLIC_MESSAGE_PREFIXES = ["marketing.", "trust.", "common.footer.", "onboarding.", "auth.", "parent.billing.", "billing.", "help."];

function messagePublicPaths(raw) {
  // Returns the set of raw line numbers whose string value lives under a
  // public namespace prefix.
  const publicLines = new Set();
  let doc;
  try {
    doc = JSON.parse(raw);
  } catch {
    return publicLines;
  }
  const lines = raw.split("\n");
  // Track which lines belong to which top-level path by re-walking the raw
  // text with a simple indentation-based key stack (2-space indented JSON).
  const stack = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(\s*)"([^"]+)":/);
    if (!m) continue;
    const depth = Math.max(0, m[1].length / 2 - 1);
    stack.length = depth;
    stack[depth] = m[2];
    const p = stack.join(".") + ".";
    if (PUBLIC_MESSAGE_PREFIXES.some((pre) => p.startsWith(pre) || pre.startsWith(p))) {
      if (PUBLIC_MESSAGE_PREFIXES.some((pre) => p.startsWith(pre))) publicLines.add(i + 1);
    }
  }
  return publicLines;
}

const sentenceLength = (t) => (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(t) ? 15 : 40);
const APPROVED_TEXTS_NORM = APPROVED_TEXTS.filter(Boolean).map((t) => normalize(t));
const APPROVED_SENTENCES_NORM = APPROVED_TEXTS
  .filter((t) => t && t.length >= sentenceLength(t))
  .map((t) => normalize(t));
const SOC2_APPROVED_NORM = SOC2_APPROVED.filter(Boolean).map((t) => normalize(t));

for (const file of files) {
  const fileRel = rel(file);
  const isProse = file.endsWith(".md") || file.endsWith(".html");
  const isMessages = file.endsWith(".json") && file.includes(`${path.sep}messages${path.sep}`);
  const raw = readListedFile(file);
  if (raw === null) continue; // listed, then removed: nothing to scan
  const lines = raw.split("\n");
  const publicLines = isMessages ? messagePublicPaths(raw) : null;
  // The launch-scope rules judge rendered copy, so comment text in ts/tsx is
  // not public text. A tokenizer (scripts/release/source-comments.mjs) blanks
  // exactly the comments — never a string, template or regex literal, JSX
  // attribute or JSX text that merely contains "//" or "/*" — and whatever
  // remains on a line, including copy after a `{/* … */}`, is judged.
  const isSource = /\.(ts|tsx|js|jsx)$/.test(file);
  const isJsx = /\.(tsx|jsx)$/.test(file);
  const codeLines = isSource ? blankSourceComments(raw, { jsx: isJsx }).split("\n") : null;
  const draftLines = isSource ? blankSourceBindingBrackets(raw, { jsx: isJsx }).split("\n") : null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const norm = normalize(line);
    const lineNo = i + 1;
    const inPublicScope = publicLines === null || publicLines.has(lineNo);
    // The line without its comments (ts/tsx/js/jsx) — the text the launch-scope rules judge.
    const launchText = isSource ? (codeLines[i] ?? "") : line;
    const draftNorm = isSource ? normalize(draftLines?.[i] ?? line) : norm;

    // Draft markers apply everywhere in public content.
    for (const [re, label] of DRAFT_MARKERS) {
      if (re.test(draftNorm)) add(fileRel, lineNo, "P0", `draft marker in public content: ${label}`, line.trim());
    }
    if (isProse) {
      for (const [re, label] of PROSE_DRAFT_MARKERS) {
        if (re.test(norm)) add(fileRel, lineNo, "P0", `draft marker in public content: ${label}`, line.trim());
      }
    }

    const approved = APPROVED_TEXTS_NORM.some((t) => norm.includes(t));
    // Only a full-sentence approved rendering exempts a line from
    // prohibited-term scanning; short vocabulary matches ("Virtual Brain",
    // "TLS") must never grant a blanket pass. CJK/Hangul sentences carry far
    // more information per character, so their sentence threshold is lower.
    const approvedSentence = APPROVED_SENTENCES_NORM.some((t) => norm.includes(t));
    const denial = DENIAL_RE.test(norm);

    // Prohibited wordings from the registry. A line carrying an exact
    // registry-approved rendering is exempt: approved renderings may
    // deliberately name a retired term (e.g. the rename notice explaining
    // that "Brain Clone" became "Virtual Brain").
    //
    // A denial exempts the line only when its denial word is OUTSIDE the
    // prohibited phrase: "we do not offer a digital twin" denies the phrase,
    // but "the emergency exit is never blocked" IS the prohibited claim, and
    // its own "never" must not excuse it (D17 item F13: a false claim worded
    // as a negative passed this gate on any line).
    // Every prohibited phrase is taken out before the line is asked for a
    // denial, so two such claims on one line cannot excuse each other.
    if (!approvedSentence) {
      const hits = PROHIBITED.filter(({ re }) => re.test(norm));
      if (hits.length > 0) {
        const outside = hits.reduce((rest, { reAll }) => rest.replace(reAll, " "), norm);
        if (!(denial && DENIAL_RE.test(outside))) {
          for (const { claimId, text } of hits) {
            add(fileRel, lineNo, "P0", `prohibited wording for claim ${claimId}: "${text}"`, line.trim());
          }
        }
      }
    }

    // SOC 2 wording must be registry-approved or an explicit denial.
    if (SOC2_RE.test(norm) && !denial) {
      const ok = SOC2_APPROVED_NORM.some((t) => norm.includes(t));
      if (!ok) add(fileRel, lineNo, "P0", "SOC 2 wording is not a registry-approved rendering", line.trim());
    }

    // Fabricated capability claims.
    if (!denial) {
      for (const re of EMOTION_CLAIMS) {
        if (re.test(norm)) add(fileRel, lineNo, "P0", "emotion-inference / meltdown-prediction / diagnostic capability claim", line.trim());
      }
    }

    // Learner caps contradict the per-learner rule.
    for (const re of LEARNER_CAP_CLAIMS) {
      if (re.test(norm)) add(fileRel, lineNo, "P0", "learner-count cap contradicts the per-learner subscription rule", line.trim());
    }

    // Affirmative certification language outside approved renderings.
    // Pure code comments in ts/tsx/js/jsx are not rendered prose; every other rule
    // still applies to them (TODO markers, prohibited wordings).
    const isCodeComment = /\.(ts|tsx|js|jsx)$/.test(file) && /^\s*(\/\/|\/?\*)/.test(line);
    if (
      inPublicScope &&
      CERT_WORD_RE.test(norm) &&
      !denial &&
      !approved &&
      !isCodeComment &&
      !CERT_ALLOWED.some((re) => re.test(norm))
    ) {
      add(fileRel, lineNo, "P1", "certification language (certified/audited/compliant) outside an approved claim rendering", line.trim());
    }

    // Launch scope (P11): universal coverage, diagnostic equivalence, savings,
    // provider internals, Free-claim drift, unregistered coverage phrases.
    if (inPublicScope && launchText.trim() !== "") {
      const english = !isMessages || path.basename(file) === "en.json";
      const legalDisclosure = fileRel.startsWith("apps/web/src/content/legal/");
      for (const f of scanPublicLine(normalize(launchText), { english, legalDisclosure, claimPatterns: CLAIM_PATTERNS, freeFacts: FREE_FACTS, surface: surfaceOf(fileRel) })) {
        add(fileRel, lineNo, f.severity, f.message, line.trim());
      }
      // A withdrawn claim means the copy no longer carries it.
      for (const w of WITHDRAWN_PATTERNS) {
        const m = w.re.exec(normalize(launchText));
        if (m) add(fileRel, lineNo, "P1", `claim ${w.id} is withdrawn in docs/release/launch-coverage-matrix.json but its phrase "${m[0]}" is still in public copy — narrow the copy, or advertise (register) the claim again`, line.trim());
      }
      // Flag-backed capability claims (PR1 / B2 / B7): fail when public copy
      // makes a positive claim whose required production flags are OFF.
      if (Object.keys(PROD_FLAGS).length > 0) {
        for (const ff of scanFlagBackedClaims(normalize(launchText), PROD_FLAGS, { fileRel, legacyExempt: denial || approvedSentence })) {
          add(fileRel, lineNo, ff.severity, ff.message, line.trim());
        }
      }
    }

    // Reports described as available when none exists.
    if (
      inPublicScope &&
      REPORT_AVAILABLE_RE.test(norm) &&
      REPORT_SUBJECT_RE.test(norm) &&
      !FUTURE_RE.test(norm) &&
      !denial &&
      !approved
    ) {
      add(fileRel, lineNo, "P1", "assurance report described as available; no such report exists", line.trim());
    }
  }
}

// The additional Help Center UI paths and reviewer notes need the production
// availability check. Strip source comments there just as for web pages.
for (const file of FLAG_CLAIM_TARGETS.flatMap(listFiles).filter((f) => !EXCLUDE_SUBSTRINGS.some((s) => f.includes(s)))) {
  const fileRel = rel(file);
  if (Object.keys(PROD_FLAGS).length === 0) continue;
  const raw = readListedFile(file);
  if (raw === null) continue; // listed, then removed: nothing to scan
  const source = /\.(ts|tsx|js|jsx)$/.test(file) ? blankSourceComments(raw, { jsx: /\.(tsx|jsx)$/.test(file) }) : raw;
  const lines = source.split("\n");
  for (const [i, line] of lines.entries()) {
    for (const finding of scanFlagBackedClaims(normalize(line), PROD_FLAGS, { fileRel })) {
      add(fileRel, i + 1, finding.severity, finding.message, line.trim());
    }
  }
}

/* ------------------- Subprocessor table drift check ------------------- */
// The public Trust Center table must equal the governed register: same rows,
// same cells, same order, and an AI-training column never softer than the
// record. A hand-edited table row that disagrees with the register is a P0.
{
  const SUBPROC_FILE = path.join(ROOT, "packages/subprocessor-registry/src/registry.json");
  const TRUST_MD = path.join(ROOT, "apps/web/src/content/legal/trust.md");
  if (fs.existsSync(SUBPROC_FILE) && fs.existsSync(TRUST_MD)) {
    const reg = JSON.parse(fs.readFileSync(SUBPROC_FILE, "utf8"));
    const approved = reg.records.filter((r) => r.approval?.status === "approved");
    const aiLabel = (r) => (r.modelTrainingAllowed ? "Model training permitted" : r.promptContent ? "Training prohibited by contract" : "Not used for AI");

    const mdLines = fs.readFileSync(TRUST_MD, "utf8").split("\n");
    const start = mdLines.findIndex((l) => /^## Subprocessor register/i.test(l.trim()));
    const tableRows = [];
    if (start >= 0) {
      for (let i = start + 1; i < mdLines.length; i++) {
        const t = mdLines[i].trim();
        if (/^##\s/.test(t) || /^<a id=/.test(t) && tableRows.length > 0) break;
        if (t.startsWith("|") && !/^\|[\s:|-]+\|?$/.test(t) && !/^\|\s*Provider/i.test(t)) {
          tableRows.push({ line: i + 1, cells: t.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()) });
        }
      }
    }
    const trustRel = rel(TRUST_MD);
    if (start < 0) {
      add(trustRel, 1, "P0", "trust.md is missing the '## Subprocessor register' section backed by the governed register", "");
    } else if (tableRows.length !== approved.length) {
      add(trustRel, start + 1, "P0", `subprocessor table has ${tableRows.length} rows but the governed register approves ${approved.length}`, "");
    } else {
      const eq = (a, b) => normalize(a).toLowerCase() === normalize(b).toLowerCase();
      approved.forEach((r, idx) => {
        const row = tableRows[idx];
        const expected = [r.legalName, r.service, r.dataCategories.join(", "), r.dataSubjects.join(", "), r.regions.join(", "), r.retention, aiLabel(r)];
        expected.forEach((want, c) => {
          const got = row.cells[c] ?? "";
          if (!eq(got, want)) {
            add(trustRel, row.line, "P0", `subprocessor table drift for ${r.id} column ${c + 1}: table says "${got}", register says "${want}"`, "");
          }
        });
      });
    }
  }
}

/* ------------------------------ Report -------------------------------- */

const seen = new Set();
const deduped = [];
for (const f of findings) {
  const key = `${f.file}:${f.line}:${f.severity}:${f.message}`;
  if (seen.has(key)) continue;
  seen.add(key);
  deduped.push(f);
}

/* --------------------------- Held findings ---------------------------- */
// See the header. Only this folder may hold a finding: it cannot be read by
// the public (a permanent redirect). Widening this list is a change to the
// gate and is reviewed as one.
const HELD_SCOPES = ["apps/web/src/app/case-study/"];
const HELD_FILE = path.join(ROOT, "scripts/release/public-claims-held.json");
const HELD_MAX_DAYS = 30;
const held = [];
{
  const heldRel = rel(HELD_FILE);
  const ledger = fs.existsSync(HELD_FILE) ? readJsonOrNull(HELD_FILE) : { entries: [] };
  const problems = [];
  const entries = Array.isArray(ledger?.entries) ? ledger.entries : null;
  if (entries === null) problems.push("the held-findings ledger is unreadable or has no entries array");
  const keyOf = (file, message) => `${file}\u0000${message}`;
  const byKey = new Map();
  for (const f of deduped) {
    const k = keyOf(f.file, f.message);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(f);
  }
  const heldKeys = new Set();
  const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v));
  for (const [i, e] of (entries ?? []).entries()) {
    const where = `entry ${i + 1}${e?.file ? ` (${e.file})` : ""}`;
    const text = (v) => typeof v === "string" && v.trim() !== "";
    if (!text(e?.file) || !text(e?.message) || !text(e?.owner) || !text(e?.finding) || !text(e?.reason)) {
      problems.push(`${where}: file, message, owner, finding and reason are all required`);
      continue;
    }
    if (!Number.isInteger(e.count) || e.count < 1) {
      problems.push(`${where}: count must be a whole number of at least 1`);
      continue;
    }
    if (!isDay(e.recorded) || !isDay(e.expires)) {
      problems.push(`${where}: recorded and expires must be dates (YYYY-MM-DD)`);
      continue;
    }
    if (!HELD_SCOPES.some((scope) => e.file.startsWith(scope))) {
      problems.push(`${where}: a finding may be held only under ${HELD_SCOPES.join(" or ")}; copy a visitor can read is never held`);
      continue;
    }
    const k = keyOf(e.file, e.message);
    if (heldKeys.has(k)) {
      problems.push(`${where}: a second entry for the same file and message`);
      continue;
    }
    heldKeys.add(k);
    const days = (Date.parse(e.expires) - Date.parse(e.recorded)) / 86_400_000;
    if (days < 0 || days > HELD_MAX_DAYS) {
      problems.push(`${where}: expires must be within ${HELD_MAX_DAYS} days of recorded (${e.recorded})`);
      continue;
    }
    const actual = byKey.get(k) ?? [];
    if (NOW >= Date.parse(e.expires)) {
      problems.push(`${where}: held until ${e.expires} and that day has come; fix the finding (${e.finding}, ${e.owner})`);
      continue;
    }
    if (actual.length < e.count) {
      problems.push(`${where}: holds ${e.count} and the gate finds ${actual.length}; lower the count, or remove the entry when none is left`);
      continue;
    }
    if (actual.length > e.count) {
      problems.push(`${where}: holds ${e.count} and the gate finds ${actual.length}; a held entry never covers a new finding`);
      continue;
    }
    for (const f of actual) held.push({ ...f, owner: e.owner, finding: e.finding, expires: e.expires });
  }
  for (const problem of problems) deduped.push({ file: heldRel, line: 1, severity: "P0", message: `held findings: ${problem}`, evidence: "" });
  if (held.length > 0) {
    const heldSet = new Set(held.map((f) => `${f.file}:${f.line}:${f.severity}:${f.message}`));
    for (let i = deduped.length - 1; i >= 0; i--) {
      const f = deduped[i];
      if (heldSet.has(`${f.file}:${f.line}:${f.severity}:${f.message}`)) deduped.splice(i, 1);
    }
  }
}

const summary = { total: deduped.length, p0: 0, p1: 0, p2: 0, p3: 0, held: held.length };
for (const f of deduped) summary[f.severity.toLowerCase()]++;

const report = {
  script: SCRIPT_NAME,
  ran_at: null,
  findings: deduped.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity.localeCompare(b.severity);
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    return a.line - b.line;
  }),
  summary,
  held: held.sort((a, b) => (a.file !== b.file ? a.file.localeCompare(b.file) : a.line - b.line)),
  mode: RELEASE ? "release" : "change",
  launchScopeUnqualified: LAUNCH_SCOPE_UNQUALIFIED,
};

fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

if (JSON_OUT) {
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
} else {
  if (!QUIET) console.log(`check-public-claims — ${files.length} public files, ${records.length} registry records`);
  if (!RELEASE) {
    for (const e of LAUNCH_SCOPE_UNQUALIFIED) {
      console.log(`[unqualified] advertised claim ${e.claim} rests on unqualified slices (${e.unqualifiedSlices.join(", ")}) — a release fails on it (--release) and the production certificate HOLDs on it until the slices qualify or the copy is narrowed and the claim withdrawn`);
    }
  }
  for (const f of report.findings) {
    console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
    if (f.evidence) console.log(`    > ${f.evidence}`);
  }
  for (const f of report.held) {
    console.log(`[held until ${f.expires}, ${f.finding}, ${f.owner}] ${f.file}:${f.line}  ${f.message}`);
  }
  const fail = summary.p0 + summary.p1 > 0;
  console.log(`${fail ? "FAIL" : "PASS"} — ${summary.total} findings (P0:${summary.p0} P1:${summary.p1} P2:${summary.p2} P3:${summary.p3})${summary.held ? `, ${summary.held} held` : ""}`);
}

process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
