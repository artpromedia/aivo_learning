#!/usr/bin/env node
/**
 * Special-needs fix CC6 (audit CT1, CT3) and D4 as amended 2026-12-06: the
 * level-claim register and the after-release sample audit of agent-checked
 * variants.
 *
 * For every seed pack in `@aivo/content-pack` (SEEDED_PACKS), counts the
 * NON_VERBAL and PRE_SYMBOLIC claims (activities that declare the level),
 * the claims that count under the floor's level checks
 * (`measureLevelClaims`), split by authorship, and the findings by code.
 * Read-only over the built package: run
 * `pnpm --filter @aivo/content-pack build` first.
 *
 *   node scripts/special-needs/level-claim-register.mjs              print totals
 *   node scripts/special-needs/level-claim-register.mjs --write      write the register
 *   node scripts/special-needs/level-claim-register.mjs --check      fail if `current` is stale
 *   node scripts/special-needs/level-claim-register.mjs --sample <batch> [--size N]
 *        draw a random sample of a batch's agent-checked variants for review
 *        (docs/release/special-needs-fix/level-claim-samples/<batch>.json)
 *   node scripts/special-needs/level-claim-register.mjs --record <batch>
 *        read the reviewed sample file, compute the verdict, add it to the
 *        register's `audits`, and say what to do with a failed batch
 *
 * The register keeps `before` (the first measured run, CC6), `current`
 * (rewritten by each `--write`) and `audits` (appended by `--record`, never
 * edited by hand). It has no allowlist and no exemptions.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "../..");
const REGISTER = path.join(ROOT, "docs/release/special-needs-fix/level-claim-register.json");
const SAMPLES = path.join(ROOT, "docs/release/special-needs-fix/level-claim-samples");
const DIST = path.join(ROOT, "packages/content-pack/dist/index.js");

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const value = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};

if (!fs.existsSync(DIST)) {
  console.error(`level-claim-register: ${path.relative(ROOT, DIST)} is missing; run pnpm --filter @aivo/content-pack build first.`);
  process.exit(2);
}

const cp = await import(pathToFileURL(DIST).href);
if (typeof cp.levelVariantFindings !== "function") {
  console.error("level-claim-register: the built @aivo/content-pack has no levelVariantFindings; rebuild it.");
  process.exit(2);
}

const LEVELS = cp.LEVEL_CLAIM_LEVELS;

function sortKeys(o) {
  return Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** Every counted agent_checked variant, with what a reviewer needs to judge it. */
function agentCheckedVariants() {
  const out = [];
  for (const id of Object.keys(cp.SEEDED_PACKS).sort()) {
    const pack = cp.SEEDED_PACKS[id];
    const unclaimed = new Set(Object.keys(pack.unclaimedLevels ?? {}));
    for (const activity of pack.activities) {
      const declared = new Set(activity.adaptations?.functioningLevels ?? []);
      for (const level of LEVELS) {
        if (!declared.has(level) || unclaimed.has(level)) continue;
        const variant = activity.adaptations?.variants?.[level];
        if (variant?.authoredBy !== "agent_checked") continue;
        if (cp.levelVariantFindings(activity, level, String(pack.subject)).length > 0) continue;
        out.push({
          packId: id,
          activityId: activity.id,
          level,
          skillId: activity.skillId,
          batch: variant.agentReview.batch,
          standardPrompt: activity.prompt,
          variantPrompt: variant.prompt,
          type: variant.type ?? activity.type,
          choices: (variant.choices ?? activity.choices ?? []).map((c) => ({ label: c.label, correct: c.correct === true })),
          scoring: variant.scoring ?? "accuracy",
          evidenceClaim: variant.evidenceClaim ?? null,
          writer: variant.agentReview.writer,
          reviewer: variant.agentReview.reviewer,
        });
      }
    }
  }
  return out;
}

function measureAll(audits) {
  const packs = {};
  const totals = { packs: 0, activities: 0 };
  for (const level of LEVELS) {
    totals[level] = { claimed: 0, counted: 0, countedBy: { human: 0, generated_reviewed: 0, agent_checked: 0 }, findings: {} };
  }
  for (const id of Object.keys(cp.SEEDED_PACKS).sort()) {
    const pack = cp.SEEDED_PACKS[id];
    const m = cp.measureLevelClaims(pack);
    const entry = { activities: pack.activities.length };
    for (const level of LEVELS) {
      const findings = {};
      for (const f of m.findings) if (f.level === level) findings[f.code] = (findings[f.code] ?? 0) + 1;
      entry[level] = { ...m.levels[level], findings: sortKeys(findings) };
      totals[level].claimed += m.levels[level].claimed;
      totals[level].counted += m.levels[level].counted;
      for (const [k, n] of Object.entries(m.levels[level].countedBy)) totals[level].countedBy[k] += n;
      for (const [code, n] of Object.entries(findings)) totals[level].findings[code] = (totals[level].findings[code] ?? 0) + n;
    }
    packs[id] = entry;
    totals.packs += 1;
    totals.activities += pack.activities.length;
  }
  for (const level of LEVELS) totals[level].findings = sortKeys(totals[level].findings);

  const batches = {};
  for (const v of agentCheckedVariants()) {
    const b = (batches[v.batch] ??= { variants: 0, audit: "not audited" });
    b.variants += 1;
  }
  for (const a of audits) if (batches[a.batch]) batches[a.batch].audit = a.verdict;
  for (const b of cp.WITHDRAWN_AGENT_BATCHES) (batches[b] ??= { variants: 0, audit: "not audited" }).withdrawn = true;

  return {
    mode: cp.LEVEL_CLAIM_CHECK_MODE,
    limits: cp.LEVEL_CLAIM_LIMITS,
    sampleRule: { size: cp.AGENT_BATCH_SAMPLE_SIZE, maxUnfit: cp.AGENT_BATCH_MAX_UNFIT },
    totals,
    batches: sortKeys(batches),
    packs,
  };
}

function summary(run) {
  const lines = [`packs ${run.totals.packs}, activities ${run.totals.activities}, mode ${run.mode}`];
  for (const level of LEVELS) {
    const t = run.totals[level];
    const by = Object.entries(t.countedBy).map(([k, n]) => `${k} ${n}`).join(", ");
    lines.push(`${level}: claimed ${t.claimed}, counted ${t.counted} (${by})`);
    for (const [code, n] of Object.entries(t.findings)) lines.push(`  ${code}: ${n}`);
  }
  const batches = Object.entries(run.batches);
  lines.push(`agent-checked batches: ${batches.length}${batches.map(([b, s]) => `\n  ${b}: ${s.variants} variants, ${s.audit}${s.withdrawn ? ", withdrawn" : ""}`).join("")}`);
  return lines.join("\n");
}

function readRegister() {
  return fs.existsSync(REGISTER) ? JSON.parse(fs.readFileSync(REGISTER, "utf8")) : null;
}

function writeRegister(prior, run, audits) {
  const register = {
    kind: "aivo.special-needs.level-claim-register/1",
    source: "SEEDED_PACKS in @aivo/content-pack, measured by measureLevelClaims (packages/content-pack/src/validate-floor.ts)",
    regenerate: "node scripts/special-needs/level-claim-register.mjs --write",
    note: "A claim is an activity that declares the level. It counts only with no finding. before is the CC6 measure run and never changes; current is rewritten each wave; audits are appended by --record.",
    before: prior?.before ?? run,
    current: run,
    audits,
  };
  fs.writeFileSync(REGISTER, `${JSON.stringify(register, null, 2)}\n`);
}

/** Deterministic shuffle: the same batch and seed always draw the same sample. */
function seededSample(items, size, seed) {
  const keyed = items.map((item) => ({
    item,
    key: crypto.createHash("sha256").update(`${seed}:${item.packId}:${item.activityId}:${item.level}`).digest("hex"),
  }));
  keyed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return keyed.slice(0, size).map((k) => k.item);
}

const prior = readRegister();
const audits = prior?.audits ?? [];

if (value("--sample") !== undefined) {
  const batch = value("--sample");
  const size = Number(value("--size") ?? cp.AGENT_BATCH_SAMPLE_SIZE);
  const inBatch = agentCheckedVariants().filter((v) => v.batch === batch);
  if (inBatch.length === 0) {
    console.error(`level-claim-register: no counted agent_checked variant is in batch "${batch}".`);
    process.exit(1);
  }
  const seed = value("--seed") ?? batch;
  const drawn = seededSample(inBatch, Math.min(size, inBatch.length), seed);
  fs.mkdirSync(SAMPLES, { recursive: true });
  const file = path.join(SAMPLES, `${batch}.json`);
  const sample = {
    kind: "aivo.special-needs.agent-batch-sample/1",
    batch,
    batchSize: inBatch.length,
    seed,
    rule: `The batch stays when at most ${cp.AGENT_BATCH_MAX_UNFIT} of the ${drawn.length} sampled variants are unfit for their level; otherwise it is withdrawn and rewritten.`,
    howToReview:
      "For each item set verdict to \"fit\" or \"unfit\"; for unfit, say why in reason. Fill reviewerRole (for example \"special educator\" or \"SLP\") and reviewedOn. Use a role, not a name or contact. Then run --record with this batch.",
    reviewerRole: "",
    reviewedOn: "",
    items: drawn.map((v) => ({ ...v, verdict: "", reason: "" })),
  };
  fs.writeFileSync(file, `${JSON.stringify(sample, null, 2)}\n`);
  console.log(`drew ${drawn.length} of ${inBatch.length} variants from batch ${batch} into ${path.relative(ROOT, file)}`);
} else if (value("--record") !== undefined) {
  const batch = value("--record");
  const file = path.join(SAMPLES, `${batch}.json`);
  if (!fs.existsSync(file)) {
    console.error(`level-claim-register: ${path.relative(ROOT, file)} is missing; draw it with --sample first.`);
    process.exit(1);
  }
  const sample = JSON.parse(fs.readFileSync(file, "utf8"));
  const open = sample.items.filter((i) => i.verdict !== "fit" && i.verdict !== "unfit");
  if (open.length > 0 || !String(sample.reviewerRole).trim() || Number.isNaN(Date.parse(sample.reviewedOn))) {
    console.error(
      `level-claim-register: the sample for ${batch} is not fully reviewed (${open.length} items without a verdict, reviewerRole and reviewedOn required).`,
    );
    process.exit(1);
  }
  const missingReason = sample.items.filter((i) => i.verdict === "unfit" && !String(i.reason).trim());
  if (missingReason.length > 0) {
    console.error(`level-claim-register: ${missingReason.length} unfit item(s) in ${batch} have no reason.`);
    process.exit(1);
  }
  const unfit = sample.items.filter((i) => i.verdict === "unfit").length;
  const verdict = unfit <= cp.AGENT_BATCH_MAX_UNFIT ? "passed" : "failed";
  const record = {
    batch,
    batchSize: sample.batchSize,
    sampled: sample.items.length,
    unfit,
    maxUnfit: cp.AGENT_BATCH_MAX_UNFIT,
    verdict,
    reviewerRole: sample.reviewerRole,
    reviewedOn: sample.reviewedOn,
  };
  const nextAudits = [...audits.filter((a) => !(a.batch === batch && a.reviewedOn === sample.reviewedOn)), record];
  writeRegister(prior, measureAll(nextAudits), nextAudits);
  console.log(`recorded the audit of ${batch}: ${unfit} unfit of ${sample.items.length}, ${verdict}.`);
  if (verdict === "failed") {
    console.log(
      `Withdraw it now: add "${batch}" to WITHDRAWN_AGENT_BATCHES in packages/content-pack/src/validate-floor.ts. Its variants stop being served at once; rewrite them under a new batch id.`,
    );
  }
} else {
  const run = measureAll(audits);
  if (flag("--write")) {
    writeRegister(prior, run, audits);
    console.log(`wrote ${path.relative(ROOT, REGISTER)}\n${summary(run)}`);
  } else if (flag("--check")) {
    if (!prior) {
      console.error(`level-claim-register: ${path.relative(ROOT, REGISTER)} is missing; run with --write.`);
      process.exit(1);
    }
    if (JSON.stringify(prior.current) !== JSON.stringify(run)) {
      console.error("level-claim-register: current is stale; run node scripts/special-needs/level-claim-register.mjs --write and commit it.");
      process.exit(1);
    }
    console.log(`level-claim-register: current matches the seed packs.\n${summary(run)}`);
  } else {
    console.log(summary(run));
  }
}
