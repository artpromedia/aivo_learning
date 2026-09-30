#!/usr/bin/env node
/**
 * Public marketing-domain smoke gate.
 *
 * Production once served retired homepage sections ("first week", "wedge")
 * while main and staging did not; every backend health check stayed green.
 * This gate reads what a visitor actually sees on each public origin:
 *
 *   per origin (staging + apex by default):
 *     GET /           → 200 HTML; the canonical H1; a primary CTA to the
 *                        canonical app-host /signup; none of the retired
 *                        claims in the VISIBLE text
 *     GET /pricing    → 200 HTML; 14-day free trial + no-card wording and
 *                        no "card required" wording in the visible text
 *     GET /api/health → deployed SHA, recorded only (never counts as a pass)
 *   www:
 *     GET https://www.<apex>/ → 301/308 to the apex, no redirect chain
 *
 * "Visible text" excludes <script>/<style>: the RSC payload serialises the
 * whole message catalogue (including FAQ answers that mention retired names
 * to explain them), so raw-HTML matching would be meaningless.
 *
 * Env (all optional):
 *   MARKETING_SMOKE_ORIGINS   comma list (default staging + apex)
 *   MARKETING_SMOKE_WWW       www origin to check (default https://www.aivolearning.com, "" to skip)
 *   MARKETING_SMOKE_APEX      redirect target (default https://aivolearning.com)
 *   MARKETING_SMOKE_SIGNUP    canonical signup URL (default https://app.aivolearning.com/signup)
 * Exit 0 only when every check on every origin passes.
 */
import { fileURLToPath } from "node:url";

export const HEADLINE = "Every learner understood. Every lesson adapted. Every adult aligned.";
export const RETIRED_CLAIMS = [
  /\bfirst[- ]week\b/i,
  /\bby friday\b/i,
  /\bwedge\b/i,
  /\bone sitting\b/i,
  /\bbrain clone\b/i,
  /\bvirtual brain\b/i,
  /\biep generator\b/i,
];
const TRIAL_REQUIRED = /\b14-day free trial\b/i;
const NO_CARD = /\bno (credit )?card\b/i;
const CARD_REQUIRED = /(?<!\bno (credit )?)\bcard (is )?required\b|\brequires? a card\b|\bcard up front\b/i;

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

export function visibleText(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => {
      if (ENTITIES[e]) return ENTITIES[e];
      if (e.startsWith("#x")) return String.fromCodePoint(parseInt(e.slice(2), 16));
      if (e.startsWith("#")) return String.fromCodePoint(Number(e.slice(1)));
      return m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

export function h1Texts(html) {
  const body = html.replace(/<script\b[\s\S]*?<\/script>/gi, " ");
  return [...body.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => visibleText(m[1]));
}

export function anchorHrefs(html) {
  const body = html.replace(/<script\b[\s\S]*?<\/script>/gi, " ");
  return [...body.matchAll(/<a\b[^>]*\bhref="([^"]*)"/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
}

/** Pure homepage checks → list of failure strings (empty = pass). */
export function checkHomepage(html, { signupUrl }) {
  const failures = [];
  const h1s = h1Texts(html);
  if (h1s.length !== 1) failures.push(`expected exactly one <h1>, found ${h1s.length}`);
  else if (h1s[0] !== HEADLINE) failures.push(`unexpected H1: "${h1s[0].slice(0, 120)}"`);
  const hrefs = anchorHrefs(html);
  if (!hrefs.some((h) => h === signupUrl || h.startsWith(`${signupUrl}?`))) {
    failures.push(`no anchor to canonical signup ${signupUrl}`);
  }
  const offHost = hrefs.filter((h) => /\/signup(\?|$)/.test(h) && !h.startsWith(signupUrl));
  if (offHost.length) failures.push(`non-canonical signup links: ${[...new Set(offHost)].join(", ")}`);
  const text = visibleText(html);
  for (const re of RETIRED_CLAIMS) {
    const m = text.match(re);
    if (m) failures.push(`retired claim visible: "${m[0]}"`);
  }
  return failures;
}

/** Pure pricing checks → list of failure strings (empty = pass). */
export function checkPricing(html) {
  const failures = [];
  const text = visibleText(html);
  if (!TRIAL_REQUIRED.test(text)) failures.push('pricing does not state "14-day free trial"');
  if (!NO_CARD.test(text)) failures.push('pricing does not state "no card"');
  const m = text.match(CARD_REQUIRED);
  if (m) failures.push(`pricing contradicts the no-card trial: "${m[0]}"`);
  return failures;
}

/** Pure www-redirect check. */
export function checkWwwRedirect(status, location, apex) {
  const target = apex.replace(/\/$/, "");
  if (status !== 301 && status !== 308) return [`www answered ${status}, expected 301/308`];
  if (!location || location.replace(/\/$/, "") !== target) return [`www redirects to ${location}, expected ${target}/`];
  return [];
}

async function get(url, redirect = "follow") {
  // accept */*: an explicit text/html document request makes the staging
  // Clerk dev instance answer with a handshake redirect loop.
  const res = await fetch(url, {
    redirect,
    headers: { "user-agent": "aivo-marketing-public-smoke/1", accept: "*/*" },
    signal: AbortSignal.timeout(30_000),
  });
  return { status: res.status, location: res.headers.get("location"), body: redirect === "manual" ? "" : await res.text() };
}

async function checkOrigin(origin, signupUrl) {
  const out = { origin, sha: null, failures: [] };
  const home = await get(`${origin}/`);
  if (home.status !== 200) out.failures.push(`GET / → ${home.status}`);
  else out.failures.push(...checkHomepage(home.body, { signupUrl }));
  const pricing = await get(`${origin}/pricing`);
  if (pricing.status !== 200) out.failures.push(`GET /pricing → ${pricing.status}`);
  else out.failures.push(...checkPricing(pricing.body).map((f) => `/pricing: ${f}`));
  try {
    const health = await get(`${origin}/api/health`);
    out.sha = JSON.parse(health.body)?.data?.sha ?? null;
  } catch {
    out.sha = null;
  }
  return out;
}

async function main() {
  const origins = (process.env.MARKETING_SMOKE_ORIGINS ?? "https://staging.aivolearning.com,https://aivolearning.com")
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);
  const apex = process.env.MARKETING_SMOKE_APEX ?? "https://aivolearning.com";
  const www = process.env.MARKETING_SMOKE_WWW ?? "https://www.aivolearning.com";
  const signupUrl = process.env.MARKETING_SMOKE_SIGNUP ?? "https://app.aivolearning.com/signup";

  let failed = false;
  for (const origin of origins) {
    const r = await checkOrigin(origin, signupUrl).catch((e) => ({ origin, sha: null, failures: [`fetch error: ${e.message}${e.cause ? ` (${e.cause.code ?? e.cause.message})` : ""}`] }));
    console.log(`${r.failures.length ? "FAIL" : "PASS"} ${r.origin} (sha ${r.sha ?? "unknown"})`);
    for (const f of r.failures) console.log(`  - ${f}`);
    failed ||= r.failures.length > 0;
  }
  if (www) {
    const r = await get(`${www}/`, "manual").catch((e) => ({ status: 0, location: null, error: e.message }));
    const failures = r.error ? [`fetch error: ${r.error}`] : checkWwwRedirect(r.status, r.location, apex);
    console.log(`${failures.length ? "FAIL" : "PASS"} ${www} → ${r.location ?? "(none)"} [${r.status}]`);
    for (const f of failures) console.log(`  - ${f}`);
    failed ||= failures.length > 0;
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
