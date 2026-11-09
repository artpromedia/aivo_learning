#!/usr/bin/env node
/**
 * Operator funnel report — the reporting consumer of
 * GET /api/product-analytics/funnel (aggregates only; the endpoint is
 * authorize("audit:read")-guarded server-side, so this script needs an
 * operator session token).
 *
 * Usage:
 *   AIVO_BASE=https://staging.aivolearning.com \
 *   AIVO_TOKEN=<operator bearer token> \
 *   node scripts/ops/product-analytics-funnel.mjs
 *
 * Prints the activation-funnel step conversion, plan mix, trial→paid,
 * day-1/7/30 return rates and browser-handoff completion as a markdown
 * table — the weekly funnel review artifact
 * (docs/privacy/product-analytics.md §reporting).
 */
const base = process.env.AIVO_BASE || "https://staging.aivolearning.com";
const token = process.env.AIVO_TOKEN;
if (!token) {
  console.error("AIVO_TOKEN is required (operator bearer token with audit:read).");
  process.exit(1);
}

const res = await fetch(`${base}/api/product-analytics/funnel`, {
  headers: { authorization: `Bearer ${token}` },
});
if (!res.ok) {
  console.error(`funnel endpoint answered ${res.status} — no report produced (never fabricate numbers).`);
  process.exit(1);
}
const { data } = await res.json();

const pct = (v) => (typeof v === "number" ? `${(v * 100).toFixed(1)}%` : "—");
console.log(`# Activation funnel — ${base} — ${new Date().toISOString()}\n`);
console.log("| step | sessions | conversion |");
console.log("|---|---|---|");
for (const row of data.funnel ?? []) {
  console.log(`| ${row.step} | ${row.sessions} | ${pct(row.conversion)} |`);
}
console.log("\n| metric | value |");
console.log("|---|---|");
console.log(`| plan mix | ${JSON.stringify(data.planMix ?? {})} |`);
if (data.trialToPaid) {
  console.log(`| trial → paid | ${data.trialToPaid.paid}/${data.trialToPaid.trials} (${pct(data.trialToPaid.conversion)}) |`);
}
if (data.returns) {
  console.log(`| day-1 / 7 / 30 return | ${pct(data.returns.d1)} / ${pct(data.returns.d7)} / ${pct(data.returns.d30)} (of ${data.returns.activated} activated) |`);
}
if (data.browserHandoff) {
  console.log(`| browser-auth handoff completion | ${data.browserHandoff.returned}/${data.browserHandoff.started} (${pct(data.browserHandoff.rate)}) |`);
}
