#!/usr/bin/env node
/**
 * Mastery / Brain write-authority reconciliation — DRY RUN (CC-08).
 *
 * Compares the canonical stores against their projections and explains
 * every divergence it finds. It NEVER mutates: read-only queries only, and
 * it opens its connection with `default_transaction_read_only = on` so a
 * regression that adds a write fails loudly instead of silently repairing.
 *
 * Canonical truth (docs/brain/MASTERY_WRITE_AUTHORITY.md):
 *   - per-skill mastery: mastery-svc `learner_skill_mastery`
 *   - brain state:       brain-svc `brain_states` (+ `brain_state_commands` ledger)
 * Projections checked:
 *   1. brain_states.mastery_levels[<projection key>] vs the canonical
 *      subject mean (learner_skill_mastery, same learner + CANONICAL
 *      subject). The two stores use two key spaces — mastery-svc keys rows
 *      by @aivo/scoring canonicalSubjectKey (reading, social, …) while the
 *      brain projection is keyed by the family vocabulary the dashboard
 *      reads (ela, sel, …) — so every projection key for a canonical
 *      subject is compared (PROJECTION_SUBJECT_ALIASES ∪ the fold ledger's
 *      recorded key pairs). A projection that trails the canonical mean is
 *      "explained" when an owner command or a projection sync for that
 *      learner is still pending in the outbox.
 *   2. brain_states.scaffold_levels / mastery_levels vs the `after` state
 *      recorded on the LAST applied brain_state_commands row per type — a
 *      difference means an owner-side edit since (expected: parent
 *      amendment, master upgrade, canonical sync) and is reported as
 *      `owner_edit_since_last_command` (explained, re-anchored on the next
 *      command).
 *   3. gradebook_entries vs web_skill_masteries for the same learner+skill
 *      (both projections of the same session evidence; scale-normalized).
 *   4. Outbox / inbox health: pending, delivering, failed and dead-lettered
 *      owner commands and observation batches (lag is explained; dead
 *      letters are not).
 *   5. Inbox ledger integrity: rejected commands / batches by reason code.
 *
 *   DATABASE_URL=postgres://… node scripts/reconcile-mastery-authority.mjs [--out report.json] [--tolerance 0.01] [--fail-on-unexplained]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// The `postgres` driver is a dependency of @aivo/db; resolve it from there so
// this script needs no root dependency.
const requireFromDb = createRequire(path.join(ROOT, "packages", "db", "package.json"));

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

/** (0,1] fractions are ×100 — the read-side rule family-svc / learning-svc use. */
export function toPct(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const v = value > 0 && value <= 1 ? value * 100 : value;
  return Math.max(0, Math.min(100, v));
}

export function subjectAggregatePct(levels, subject) {
  const v = levels?.[subject];
  if (typeof v === "number") return toPct(v);
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const nums = Object.values(v).filter((n) => typeof n === "number" && Number.isFinite(n)).map(toPct);
    return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
  }
  return null;
}

/**
 * Canonical subject key (mastery-svc `learner_skill_mastery.subject`,
 * @aivo/scoring canonicalSubjectKey) → the FAMILY projection key(s) under
 * which brain_states.mastery_levels carries the same subject (learning-svc
 * familySubjectKey — the vocabulary family-svc reads). Derived from the brand
 * tutor domains; pinned bidirectionally against learning-svc's two key
 * functions by services/learning-svc/tests/projection-subject-aliases.test.ts.
 * The fold ledger's recorded (subjectKey, canonicalSubjectKey) pairs are
 * unioned in at run time so a subject outside this table is still compared.
 */
export const PROJECTION_SUBJECT_ALIASES = Object.freeze({
  math: ["math"],
  reading: ["ela"],
  science: ["science"],
  "social-studies": ["history"],
  coding: ["coding"],
  speech: ["speech"],
  social: ["sel"],
  geography: ["geography"],
  music: ["music"],
  "physical-education": ["pe"],
  "world-languages": ["languages"],
  engineering: ["stem"],
  "life-skills": ["life_skills"],
  art: ["creative"],
});

/** Every projection key to compare for one canonical subject (canonical key itself included). */
export function projectionKeysFor(canonicalKey, ledgerPairs = []) {
  const keys = new Set([canonicalKey, ...(PROJECTION_SUBJECT_ALIASES[canonicalKey] ?? [])]);
  for (const pair of ledgerPairs) {
    if (pair.canonicalKey === canonicalKey && pair.projectionKey) keys.add(pair.projectionKey);
  }
  return [...keys];
}

function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
}

export async function reconcile(sql, { tolerancePct = 1 } = {}) {
  const report = {
    reconciliationVersion: "cc-08-v2",
    mode: "dry-run",
    generatedAtUtc: new Date().toISOString(),
    tolerancePct,
    checks: {},
    divergences: [],
    counts: {},
  };
  const push = (d) => report.divergences.push(d);

  // ── Mode guard: the session must be read-only. ──────────────────────
  const [{ ro }] = await sql`SELECT current_setting('default_transaction_read_only') AS ro`;
  report.readOnlySession = ro === "on";

  // ── 1. canonical subject means vs brain projection ─────────────────
  const canonical = await sql`
    SELECT learner_id, subject, AVG(p_mastery)::float AS mean_p, COUNT(*)::int AS n
    FROM learner_skill_mastery
    WHERE skill_id NOT LIKE 'baseline:%'
    GROUP BY learner_id, subject`;
  const brains = await sql`
    SELECT DISTINCT ON (learner_id) id, learner_id, tenant_id, mastery_levels, scaffold_levels, state_seq, updated_at
    FROM brain_states ORDER BY learner_id, version DESC, created_at DESC`;
  const brainByLearner = new Map(brains.map((b) => [b.learner_id, b]));
  const pendingOutbox = await sql`
    SELECT learner_id, event_type, audience, status, payload
    FROM adaptive_event_outbox
    WHERE status IN ('pending','failed','delivering') AND (event_type = 'owner.command' OR event_type LIKE 'learning.mastery_observation%')`;
  const pendingByLearner = new Map();
  for (const row of pendingOutbox) {
    const list = pendingByLearner.get(row.learner_id) ?? [];
    list.push(row);
    pendingByLearner.set(row.learner_id, list);
  }
  // The fold ledger records (subjectKey = projection key, canonicalSubjectKey)
  // per applied/superseded command — the run-time truth of which projection
  // key each canonical subject was folded under.
  const ledgerPairs = (
    await sql`
      SELECT DISTINCT result->>'subjectKey' AS projection_key, result->>'canonicalSubjectKey' AS canonical_key
      FROM brain_state_commands
      WHERE command_type = 'brain.mastery_projection.fold' AND status IN ('applied','superseded')
        AND result ? 'subjectKey' AND result ? 'canonicalSubjectKey'`
  ).map((r) => ({ projectionKey: r.projection_key, canonicalKey: r.canonical_key }));
  let compared = 0;
  let projectionKeysCompared = 0;
  for (const c of canonical) {
    const brain = brainByLearner.get(c.learner_id);
    if (!brain) continue;
    compared += 1;
    const canonicalPct = c.mean_p * 100;
    const keys = projectionKeysFor(c.subject, ledgerPairs);
    const present = keys
      .map((key) => ({ key, projected: subjectAggregatePct(brain.mastery_levels, key) }))
      .filter((x) => x.projected !== null);
    if (present.length === 0) {
      push({ kind: "canonical_vs_brain_projection", learnerId: c.learner_id, subject: c.subject, projectionKey: null, projectionKeysChecked: keys, canonicalPct: Number(canonicalPct.toFixed(2)), projectedPct: null, explained: true, explanation: `projection absent for the subject under every known key (${keys.join(" | ")}) — never folded; brain-svc fills it on the next fold/sync` });
      continue;
    }
    for (const p of present) {
      projectionKeysCompared += 1;
      const delta = Math.abs(p.projected - canonicalPct);
      if (delta > tolerancePct) {
        const pending = (pendingByLearner.get(c.learner_id) ?? []).length;
        push({
          kind: "canonical_vs_brain_projection",
          learnerId: c.learner_id,
          subject: c.subject,
          projectionKey: p.key,
          canonicalPct: Number(canonicalPct.toFixed(2)),
          projectedPct: Number(p.projected.toFixed(2)),
          deltaPct: Number(delta.toFixed(2)),
          canonicalRows: c.n,
          explained: pending > 0,
          explanation: pending > 0 ? `${pending} owner command/observation row(s) still undelivered for this learner` : `projection mastery_levels[${p.key}] diverges from the canonical mean of subject ${c.subject} with nothing in flight — the next brain.mastery_projection.fold for this subject is superseded by the canonical mean; until then run mastery-svc sync_brain_state_aggregate for the subject`,
        });
      }
    }
  }
  report.checks.canonicalVsBrainProjection = { canonicalSubjects: canonical.length, compared, projectionKeysCompared, ledgerKeyPairs: ledgerPairs.length };

  // ── 2. ledger after-state vs current brain columns ─────────────────
  const lastApplied = await sql`
    SELECT DISTINCT ON (learner_id, command_type) learner_id, command_type, result, applied_state_seq, adjudicated_at
    FROM brain_state_commands WHERE status IN ('applied','superseded')
    ORDER BY learner_id, command_type, applied_state_seq DESC, received_at DESC`;
  let ledgerChecked = 0;
  for (const row of lastApplied) {
    const brain = brainByLearner.get(row.learner_id);
    if (!brain) continue;
    const field = row.command_type === "brain.scaffold.apply_evidence" ? "scaffoldLevels" : row.command_type === "brain.mastery_projection.fold" ? "masteryLevels" : null;
    if (!field) continue;
    ledgerChecked += 1;
    const after = row.result?.after?.[field];
    const current = field === "scaffoldLevels" ? brain.scaffold_levels : brain.mastery_levels;
    if (canonicalJson(after ?? null) !== canonicalJson(current ?? null)) {
      push({
        kind: "owner_edit_since_last_command",
        learnerId: row.learner_id,
        commandType: row.command_type,
        field,
        appliedStateSeq: row.applied_state_seq,
        currentStateSeq: Number(brain.state_seq ?? 0),
        explained: true,
        explanation: "brain column moved after the last applied command (owner-side edit: parent amendment, master upgrade, canonical sync, or a superseding fold); the next command re-anchors its replay on the current value",
      });
    }
  }
  report.checks.ledgerVsBrain = { lastAppliedRows: lastApplied.length, checked: ledgerChecked };

  // ── 3. gradebook vs web mastery store ──────────────────────────────
  const gradebook = await sql`SELECT learner_id, tenant_id, skill, mastery_score FROM gradebook_entries`;
  const webRows = await sql`SELECT learner_id, tenant_id, data FROM web_skill_masteries`;
  const webByKey = new Map();
  for (const w of webRows) {
    const skillId = w.data?.skillId;
    if (skillId) webByKey.set(`${w.learner_id}|${skillId}`, w);
  }
  let joined = 0;
  for (const g of gradebook) {
    const w = webByKey.get(`${g.learner_id}|${g.skill}`);
    if (!w) continue;
    joined += 1;
    const gPct = toPct(Number(g.mastery_score));
    const wPct = toPct(Number(w.data?.score));
    if (gPct !== null && wPct !== null && Math.abs(gPct - wPct) > tolerancePct) {
      push({ kind: "gradebook_vs_web_store", learnerId: g.learner_id, skill: g.skill, gradebookPct: Number(gPct.toFixed(2)), webStorePct: Number(wPct.toFixed(2)), explained: true, explanation: "the two projections fold the same evidence with different priors (gradebook stores the derived subject aggregate; the web store applies its own EWMA from its prior) — both are reproducible from lesson_sessions.mastery_after; neither is authority" });
    }
  }
  report.checks.gradebookVsWebStore = { gradebookRows: gradebook.length, webRows: webRows.length, joined };

  // ── 4. outbox / inbox health ───────────────────────────────────────
  const outboxHealth = await sql`
    SELECT audience, status, COUNT(*)::int AS n FROM adaptive_event_outbox
    WHERE event_type = 'owner.command' OR event_type LIKE 'learning.mastery_observation%'
    GROUP BY audience, status ORDER BY audience, status`;
  report.counts.outbox = outboxHealth.map((r) => ({ audience: r.audience, status: r.status, n: r.n }));
  for (const r of outboxHealth) {
    if (r.status === "dead_letter") {
      push({ kind: "dead_lettered_owner_traffic", audience: r.audience, count: r.n, explained: false, explanation: "dead-lettered owner commands/batches never reached the owner — replayDeadLetters after fixing the cause" });
    }
  }
  const commandsByStatus = await sql`SELECT status, reason_code, COUNT(*)::int AS n FROM brain_state_commands GROUP BY status, reason_code ORDER BY status, reason_code`;
  const intakeByStatus = await sql`SELECT status, reason_code, COUNT(*)::int AS n FROM mastery_observation_intake GROUP BY status, reason_code ORDER BY status, reason_code`;
  report.counts.brainStateCommands = commandsByStatus.map((r) => ({ status: r.status, reasonCode: r.reason_code, n: r.n }));
  report.counts.masteryObservationIntake = intakeByStatus.map((r) => ({ status: r.status, reasonCode: r.reason_code, n: r.n }));
  for (const r of commandsByStatus) {
    if (r.status === "rejected") push({ kind: "rejected_brain_commands", reasonCode: r.reason_code, count: r.n, explained: true, explanation: "owner refused these commands (auditable ledger rows); CROSS_TENANT_ID / INVALID_PAYLOAD from a producer are a producer bug to investigate" });
  }
  for (const r of intakeByStatus) {
    if (r.status === "rejected") push({ kind: "rejected_observation_batches", reasonCode: r.reason_code, count: r.n, explained: true, explanation: "owner refused these batches (auditable); EVIDENCE_HASH_MISMATCH / CLIENT_MASTERY_REJECTED are tamper or client-mastery attempts" });
  }

  report.summary = {
    divergences: report.divergences.length,
    unexplained: report.divergences.filter((d) => !d.explained).length,
    byKind: report.divergences.reduce((acc, d) => ((acc[d.kind] = (acc[d.kind] ?? 0) + 1), acc), {}),
  };
  return report;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is required (read-only connection is opened).");
    process.exit(2);
  }
  const postgres = requireFromDb("postgres");
  const sql = postgres(url, { max: 1, connection: { default_transaction_read_only: "on" } });
  try {
    const report = await reconcile(sql, { tolerancePct: Number(arg("--tolerance", "1")) });
    const out = arg("--out", null);
    const body = JSON.stringify(report, null, 2) + "\n";
    if (out) {
      mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
      writeFileSync(out, body);
      console.log(`[reconcile-mastery-authority] dry-run report written to ${out} — ${report.summary.divergences} divergence(s), ${report.summary.unexplained} unexplained`);
    } else {
      process.stdout.write(body);
    }
    if (process.argv.includes("--fail-on-unexplained") && report.summary.unexplained > 0) process.exit(1);
  } finally {
    await sql.end({ timeout: 5 });
  }
}
