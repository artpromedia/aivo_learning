#!/usr/bin/env node
// Render matrix for owner direction D13 (lead item L2-6): every generated
// activity, in every grade register, for every key learner presentation.
//
//   validate [--structure-only] [--today yyyy-mm-dd] [--repo-root dir]
//       The matrix definition and the open-cells ledger are well formed and
//       agree with the design tokens and the generated-activity contract.
//       Without --structure-only, an open cell past its expiry fails.
//
//   judge <results.json> [--today yyyy-mm-dd] [--repo-root dir] [--summary file]
//       Compare one run's measurements with the ledger. A failure the ledger
//       does not cover is new and fails the run; so does a cell that was not
//       measured, and an open cell past its expiry. A ledger entry that
//       matches nothing is reported as stale.
//
//   cells [--repo-root dir]
//       Print the cells one run must measure.
//
// The ledger never passes a failing cell. It names the cells known to fail,
// who fixes each and by when, so that a new failure stands out.

import { existsSync, readFileSync, appendFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export const MATRIX_RELPATH = "scripts/ci/render-matrix/matrix.json";
export const LEDGER_RELPATH = "scripts/ci/render-matrix/open-cells.json";
export const TOKENS_RELPATH = "packages/design-tokens/tokens.json";
export const SCHEMA_VERSION = 1;
export const MAX_ENTRY_DAYS = 30;
export const EXPIRY_WARNING_DAYS = 7;
export const REGISTER_IDS = ["prek2", "g35", "g68", "g912"];
export const D11_MIN_TARGET_PX = 64;
export const REQUIRED_PRESENTATIONS = [
  "standard",
  "two-choices-no-reading",
  "switch-scanning",
  "eye-gaze",
  "aac",
  "cvi-low-stimulation",
  "extended-pacing-confirm",
];
export const RULE_IDS = ["renders", "reachable-control", "target-size", "no-horizontal-scroll", "axe"];
export const REQUIRED_VIEWPORT_WIDTHS = [390, 1280];
const AXES = ["surface", "template", "presentation", "register", "viewport"];
const ENTRY_KEYS = new Set(["rule", "tier", "detail", ...AXES, "cause", "item", "owner", "added", "expires"]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ITEM = /^(?:[A-Z][A-Z0-9]*-[A-Z0-9][A-Z0-9-]*|https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull)\/\d+)$/;

/** Whole days since 1970-01-01 for a yyyy-mm-dd date, or null when it is not a real date. */
export function dayNumber(value) {
  if (typeof value !== "string" || !DATE.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
  return Math.floor(ms / 86_400_000);
}

/** The (template, access class, carrier) triples the contract fixture plans. */
export function contractPairs(contract) {
  const pairs = new Map();
  for (const item of contract?.cases ?? []) {
    const accessClass = item?.plan?.accessClass;
    for (const slot of item?.plan?.slots ?? []) {
      if (!slot?.template) continue;
      const template = `${slot.template.id}@${slot.template.version}`;
      pairs.set(`${template}|${accessClass}`, { template, accessClass, carrier: slot.kind });
    }
  }
  return [...pairs.values()].sort((a, b) => (a.template + a.accessClass).localeCompare(b.template + b.accessClass));
}

/** Every cell one run of a tier must measure. */
export function expectedCells(matrix, contract, tier = "web") {
  const pairs = contractPairs(contract);
  const cells = [];
  for (const surface of matrix.surfaces) {
    for (const presentation of matrix.presentations) {
      for (const pair of pairs) {
        if (!presentation.accessClasses.includes(pair.accessClass)) continue;
        for (const register of matrix.registers) {
          for (const viewport of matrix.viewports) {
            cells.push({
              tier,
              surface: surface.id,
              template: pair.template,
              carrier: pair.carrier,
              accessClass: pair.accessClass,
              presentation: presentation.id,
              register: register.id,
              viewport: viewport.id,
            });
          }
        }
      }
    }
  }
  return cells;
}

export function cellKey(cell) {
  return [cell.tier ?? "web", cell.surface, cell.template, cell.accessClass, cell.presentation, cell.register, cell.viewport].join("|");
}

/** The target floor of a cell: the larger of the register floor, the D11 floor and the learner's own minimum. */
export function targetFloorPx(matrix, registerId, presentationId) {
  const register = matrix.registers.find((r) => r.id === registerId);
  const presentation = matrix.presentations.find((p) => p.id === presentationId);
  return Math.max(register?.floorPx ?? 0, matrix.d11MinTargetPx ?? 0, presentation?.minTargetPx ?? 0);
}

export function validateMatrix({ matrix, contract, tokens, fileExists = () => true }) {
  const errors = [];
  const err = (message) => errors.push(message);
  if (!matrix || typeof matrix !== "object") return { errors: ["the matrix is not a JSON object"] };
  if (matrix.schemaVersion !== SCHEMA_VERSION) err(`schemaVersion must be ${SCHEMA_VERSION}`);
  if (matrix.d11MinTargetPx !== D11_MIN_TARGET_PX) err(`d11MinTargetPx must be ${D11_MIN_TARGET_PX} until the owner approves a lower floor (D11)`);

  const registers = Array.isArray(matrix.registers) ? matrix.registers : [];
  if (registers.map((r) => r?.id).join(",") !== REGISTER_IDS.join(",")) err(`registers must be ${REGISTER_IDS.join(", ")}, in that order`);
  // The native tokens hold the floor in px; the web tokens hold the same value in rem.
  for (const register of registers) {
    const native = tokens?.native?.register?.[register?.id]?.target;
    const web = tokens?.root?.register?.[register?.id]?.target;
    const webPx = typeof web === "string" && web.endsWith("rem") ? Number.parseFloat(web) * 16 : null;
    if (typeof native !== "number") err(`register ${register?.id}: no target in the design tokens`);
    else if (register.floorPx !== native) err(`register ${register.id}: floorPx ${register.floorPx} differs from the design token (${native})`);
    else if (webPx !== null && webPx !== native) err(`register ${register.id}: the web token (${web}) and the native token (${native} px) disagree`);
  }

  const viewports = Array.isArray(matrix.viewports) ? matrix.viewports : [];
  for (const width of REQUIRED_VIEWPORT_WIDTHS) {
    if (!viewports.some((v) => v?.width === width)) err(`viewports must include a ${width} px one`);
  }
  if (!viewports.some((v) => v?.width === 390 && v.noHorizontalScroll === true)) err("the 390 px viewport must check for horizontal scrolling");
  for (const viewport of viewports) {
    if (typeof viewport?.id !== "string" || !(viewport.width > 0) || !(viewport.height > 0)) err(`viewport ${JSON.stringify(viewport)} needs an id, a width and a height`);
  }

  const surfaces = Array.isArray(matrix.surfaces) ? matrix.surfaces : [];
  if (surfaces.length === 0) err("surfaces must list at least one renderer");

  const accessClasses = new Set(contractPairs(contract).map((p) => p.accessClass));
  const presentations = Array.isArray(matrix.presentations) ? matrix.presentations : [];
  const presentationIds = presentations.map((p) => p?.id);
  for (const required of REQUIRED_PRESENTATIONS) {
    if (!presentationIds.includes(required)) err(`presentations must include "${required}" (L2-6)`);
  }
  for (const presentation of presentations) {
    const where = `presentation ${presentation?.id}`;
    if (!Array.isArray(presentation?.accessClasses) || presentation.accessClasses.length === 0) err(`${where}: accessClasses must name at least one access class`);
    for (const accessClass of presentation?.accessClasses ?? []) {
      if (!accessClasses.has(accessClass)) err(`${where}: access class "${accessClass}" is not in the contract fixture`);
    }
    if (presentation?.minTargetPx != null && !(presentation.minTargetPx > 0)) err(`${where}: minTargetPx must be a positive number or null`);
    if (typeof presentation?.render !== "object" || presentation.render === null) err(`${where}: render must be an object of render-profile flags`);
  }
  for (const list of [registers, viewports, surfaces, presentations]) {
    const ids = list.map((x) => x?.id);
    for (const id of ids) if (ids.indexOf(id) !== ids.lastIndexOf(id)) err(`duplicate id "${id}"`);
  }

  const rules = (Array.isArray(matrix.rules) ? matrix.rules : []).map((r) => r?.id);
  if (rules.join(",") !== RULE_IDS.join(",")) err(`rules must be ${RULE_IDS.join(", ")}, in that order`);

  // Every template of the contract is drawn in the standard presentation at least.
  const pairs = contractPairs(contract);
  for (const template of contract?.templates ?? []) {
    if (!pairs.some((p) => p.template === template.tag && p.accessClass === "standard")) {
      err(`template ${template.tag} has no fixture lesson in the standard access class, so the matrix cannot draw it`);
    }
  }
  if ((contract?.templates ?? []).length === 0) err("the contract fixture lists no templates");
  if (matrix.contractVersion !== contract?.contractVersion) err(`contractVersion ${matrix.contractVersion} differs from the fixture (${contract?.contractVersion})`);

  for (const key of ["scanDelayMs", "dwellMs"]) {
    if (!(matrix.harness?.[key] > 0)) err(`harness.${key} must be a positive number of milliseconds`);
  }

  const tiers = Array.isArray(matrix.tiers) ? matrix.tiers : [];
  if (!tiers.some((t) => t?.id === "web") || !tiers.some((t) => t?.id === "mobile")) err("tiers must name web and mobile");
  for (const tier of tiers) {
    if (tier?.runner != null && !fileExists(tier.runner)) err(`tier ${tier.id}: runner ${tier.runner} does not exist`);
  }
  return { errors };
}

function axisValues(matrix, contract) {
  return {
    surface: new Set(matrix.surfaces.map((s) => s.id)),
    template: new Set((contract.templates ?? []).map((t) => t.tag)),
    presentation: new Set(matrix.presentations.map((p) => p.id)),
    register: new Set(matrix.registers.map((r) => r.id)),
    viewport: new Set(matrix.viewports.map((v) => v.id)),
  };
}

const asList = (value) => (Array.isArray(value) ? value : [value]);

export function validateLedger({ ledger, matrix, contract, today }) {
  const errors = [];
  const expired = [];
  const expiringSoon = [];
  const entries = [];
  if (!ledger || typeof ledger !== "object" || Array.isArray(ledger)) return { errors: ["the ledger is not a JSON object"], expired, expiringSoon, entries };
  if (ledger.schemaVersion !== SCHEMA_VERSION) errors.push(`schemaVersion must be ${SCHEMA_VERSION}`);
  if (!Array.isArray(ledger.entries)) return { errors: [...errors, "entries must be an array"], expired, expiringSoon, entries };
  const todayN = dayNumber(today);
  if (todayN === null) errors.push(`today "${today}" is not a yyyy-mm-dd date`);
  const values = axisValues(matrix, contract);
  const tiers = new Map(matrix.tiers.map((t) => [t.id, t]));
  const seen = new Set();

  ledger.entries.forEach((entry, index) => {
    const where = `entry ${index + 1}`;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return errors.push(`${where}: not an object`);
    for (const key of Object.keys(entry)) if (!ENTRY_KEYS.has(key)) errors.push(`${where}: unknown key "${key}"`);
    const isTier = entry.rule === "tier";
    if (isTier) {
      if (!tiers.has(entry.tier)) errors.push(`${where}: tier "${entry.tier}" is not in the matrix`);
      else if (tiers.get(entry.tier).runner != null) errors.push(`${where}: tier "${entry.tier}" has a runner, so it cannot be listed as open`);
      for (const axis of [...AXES, "detail"]) if (axis in entry) errors.push(`${where}: a tier entry takes no "${axis}"`);
    } else {
      if (!RULE_IDS.includes(entry.rule)) errors.push(`${where}: rule "${entry.rule}" is not one of ${RULE_IDS.join(", ")}, or "tier"`);
      if ("tier" in entry) errors.push(`${where}: only a tier entry takes "tier"`);
      for (const axis of AXES) {
        if (!(axis in entry)) { errors.push(`${where}: "${axis}" is required ("*" for every value)`); continue; }
        if (entry[axis] === "*") continue;
        const list = asList(entry[axis]);
        if (list.length === 0) errors.push(`${where}: "${axis}" is an empty list`);
        for (const value of list) {
          if (typeof value !== "string" || !values[axis].has(value)) errors.push(`${where}: ${axis} "${value}" is not in the matrix`);
        }
      }
      if ("detail" in entry && (typeof entry.detail !== "string" || entry.detail.length === 0)) errors.push(`${where}: "detail" must be a non-empty string`);
      if (entry.rule === "axe" && !("detail" in entry)) errors.push(`${where}: an axe entry names the axe rule in "detail"`);
    }
    if (typeof entry.cause !== "string" || entry.cause.trim().length < 20) errors.push(`${where}: "cause" must say what is wrong (20 characters or more)`);
    if (typeof entry.item !== "string" || !ITEM.test(entry.item)) errors.push(`${where}: "item" must be a work item id (for example AG2-8) or a GitHub issue or pull request link`);
    if (typeof entry.owner !== "string" || entry.owner.trim().length === 0) errors.push(`${where}: "owner" is required`);
    const added = dayNumber(entry.added);
    const expires = dayNumber(entry.expires);
    if (added === null) errors.push(`${where}: "added" must be a yyyy-mm-dd date`);
    if (expires === null) errors.push(`${where}: "expires" must be a yyyy-mm-dd date`);
    if (added !== null && expires !== null) {
      if (expires <= added) errors.push(`${where}: "expires" must be after "added"`);
      if (expires - added > MAX_ENTRY_DAYS) errors.push(`${where}: an entry lasts at most ${MAX_ENTRY_DAYS} days (${entry.added} to ${entry.expires} is ${expires - added})`);
      if (todayN !== null) {
        if (todayN > expires) expired.push(entry);
        else if (expires - todayN <= EXPIRY_WARNING_DAYS) expiringSoon.push(entry);
      }
    }
    const identity = JSON.stringify([entry.rule, entry.tier ?? null, entry.detail ?? null, ...AXES.map((axis) => entry[axis] ?? null)]);
    if (seen.has(identity)) errors.push(`${where}: duplicate of an earlier entry`);
    seen.add(identity);
    entries.push(entry);
  });

  for (const tier of matrix.tiers) {
    if (tier.runner == null && !ledger.entries.some((e) => e?.rule === "tier" && e.tier === tier.id)) {
      errors.push(`tier "${tier.id}" has no runner and no open entry: add its runner to the matrix or list it as open`);
    }
  }
  return { errors, expired, expiringSoon, entries };
}

const matches = (selector, value) => selector === "*" || asList(selector).includes(value);

/**
 * True when a ledger entry covers one failure of one cell. The detail must be
 * the same on both sides: an entry with no detail covers only failures that
 * carry none, so a new kind of failure of a listed rule is still new.
 */
export function entryCovers(entry, cell, failure) {
  if (entry.rule !== failure.rule) return false;
  if ((entry.detail ?? "") !== (failure.detail ?? "")) return false;
  return AXES.every((axis) => matches(entry[axis], cell[axis]));
}

/**
 * Sort one run's failures into new and open, and find what was not measured.
 * `results.cells` is the list the runner wrote: each with its axes and a
 * `failures` array of { rule, detail?, message }.
 */
export function judgeResults({ results, matrix, contract, entries, tier = "web" }) {
  const expected = expectedCells(matrix, contract, tier);
  const measured = new Map();
  for (const cell of results?.cells ?? []) measured.set(cellKey({ tier, ...cell }), cell);
  const missing = expected.filter((cell) => !measured.has(cellKey(cell)));
  const expectedKeys = new Set(expected.map(cellKey));
  const unexpected = [...measured.keys()].filter((key) => !expectedKeys.has(key));
  const cellEntries = entries.filter((e) => e.rule !== "tier");
  const used = new Set();
  const fresh = [];
  const open = [];
  let failingCells = 0;
  for (const cell of measured.values()) {
    if ((cell.failures ?? []).length > 0) failingCells += 1;
    for (const failure of cell.failures ?? []) {
      const entry = cellEntries.find((e) => entryCovers(e, cell, failure));
      if (entry) { used.add(entry); open.push({ cell, failure, entry }); }
      else fresh.push({ cell, failure });
    }
  }
  const stale = cellEntries.filter((e) => !used.has(e));
  return { expected: expected.length, measured: measured.size, missing, unexpected, fresh, open, stale, failingCells };
}

const md = (value) => String(value ?? "").replace(/[\r\n]+/g, " ").replace(/\|/g, "\\|").replace(/</g, "&lt;").slice(0, 300);

function groupFailures(list) {
  const groups = new Map();
  for (const { cell, failure, entry } of list) {
    const key = [failure.rule, failure.detail ?? "", cell.surface, cell.template, cell.presentation].join("|");
    if (!groups.has(key)) groups.set(key, { rule: failure.rule, detail: failure.detail ?? "", surface: cell.surface, template: cell.template, presentation: cell.presentation, where: new Set(), message: failure.message, entry });
    groups.get(key).where.add(`${cell.register} at ${cell.viewport}`);
  }
  return [...groups.values()];
}

export function renderSummary({ verdict, expired, expiringSoon }) {
  const lines = ["## Render matrix (D13)", ""];
  lines.push(`Cells expected: ${verdict.expected}. Measured: ${verdict.measured}. Cells with a failure: ${verdict.failingCells}.`);
  lines.push(`Failures: ${verdict.fresh.length} new, ${verdict.open.length} covered by the open-cells ledger. Cells not measured: ${verdict.missing.length}.`, "");
  const fresh = groupFailures(verdict.fresh);
  if (fresh.length > 0) {
    lines.push("### New failures", "", "| Rule | Detail | Renderer | Activity | Presentation | Registers and viewports | First message |", "| --- | --- | --- | --- | --- | --- | --- |");
    for (const g of fresh.slice(0, 80)) lines.push(`| ${g.rule} | ${md(g.detail)} | ${g.surface} | ${g.template} | ${g.presentation} | ${g.where.size} | ${md(g.message)} |`);
    if (fresh.length > 80) lines.push("", `${fresh.length - 80} more groups are in the results file.`);
    lines.push("");
  }
  if (verdict.missing.length > 0) {
    lines.push("### Cells not measured", "");
    for (const cell of verdict.missing.slice(0, 20)) lines.push(`- ${cellKey(cell)}`);
    if (verdict.missing.length > 20) lines.push(`- and ${verdict.missing.length - 20} more`);
    lines.push("");
  }
  if (verdict.open.length > 0) {
    const byEntry = new Map();
    for (const item of verdict.open) byEntry.set(item.entry, (byEntry.get(item.entry) ?? 0) + 1);
    lines.push("### Open cells (known, owned, dated)", "", "| Rule | Detail | Failures covered | Item | Owner | Expires |", "| --- | --- | --- | --- | --- | --- |");
    for (const [entry, count] of byEntry) lines.push(`| ${entry.rule} | ${md(entry.detail ?? "")} | ${count} | ${md(entry.item)} | ${md(entry.owner)} | ${entry.expires} |`);
    lines.push("");
  }
  if (verdict.stale.length > 0) {
    lines.push("### Ledger entries that matched nothing (remove them)", "");
    for (const entry of verdict.stale) lines.push(`- ${entry.rule}${entry.detail ? ` (${md(entry.detail)})` : ""}: ${md(entry.item)}, expires ${entry.expires}`);
    lines.push("");
  }
  if (expired.length > 0) {
    lines.push("### Ledger entries past their expiry", "");
    for (const entry of expired) lines.push(`- ${entry.rule}${entry.tier ? ` ${entry.tier}` : ""}: ${md(entry.item)}, expired ${entry.expires}`);
    lines.push("");
  }
  if (expiringSoon.length > 0) {
    lines.push("### Ledger entries that expire soon", "");
    for (const entry of expiringSoon) lines.push(`- ${entry.rule}${entry.tier ? ` ${entry.tier}` : ""}: ${md(entry.item)}, expires ${entry.expires}`);
    lines.push("");
  }
  return lines.join("\n");
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function parseArgs(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--structure-only") flags.structureOnly = true;
    else if (arg.startsWith("--")) { flags[arg.slice(2)] = argv[i + 1]; i += 1; }
    else positional.push(arg);
  }
  return { flags, positional };
}

function load(repoRoot) {
  const matrix = readJson(path.join(repoRoot, MATRIX_RELPATH));
  const contract = readJson(path.join(repoRoot, matrix.contractFixture));
  const tokens = readJson(path.join(repoRoot, TOKENS_RELPATH));
  const ledger = readJson(path.join(repoRoot, LEDGER_RELPATH));
  return { matrix, contract, tokens, ledger };
}

export function main(argv = process.argv.slice(2), env = process.env, write = (line) => process.stdout.write(`${line}\n`)) {
  const [command, ...rest] = argv;
  const { flags, positional } = parseArgs(rest);
  const repoRoot = flags["repo-root"] ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const today = flags.today ?? new Date().toISOString().slice(0, 10);
  if (!["validate", "judge", "cells"].includes(command)) {
    write("usage: render-matrix.mjs validate [--structure-only] | judge <results.json> | cells");
    return 2;
  }
  let loaded;
  try { loaded = load(repoRoot); } catch (error) { write(`::error::render matrix: ${error.message}`); return 1; }
  const { matrix, contract, tokens, ledger } = loaded;
  const matrixCheck = validateMatrix({ matrix, contract, tokens, fileExists: (rel) => existsSync(path.join(repoRoot, rel)) });
  for (const message of matrixCheck.errors) write(`::error file=${MATRIX_RELPATH}::${message}`);
  if (matrixCheck.errors.length > 0) return 1;
  const ledgerCheck = validateLedger({ ledger, matrix, contract, today });
  for (const message of ledgerCheck.errors) write(`::error file=${LEDGER_RELPATH}::${message}`);
  if (ledgerCheck.errors.length > 0) return 1;
  for (const entry of ledgerCheck.expiringSoon) write(`::warning file=${LEDGER_RELPATH}::open cell (${entry.rule}, ${entry.item}) expires on ${entry.expires}`);
  const expiredLevel = flags.structureOnly ? "warning" : "error";
  for (const entry of ledgerCheck.expired) write(`::${expiredLevel} file=${LEDGER_RELPATH}::open cell (${entry.rule}, ${entry.item}) expired on ${entry.expires}: fix the cells or renew the entry with the owner's agreement`);

  if (command === "cells") {
    const cells = expectedCells(matrix, contract);
    write(`${cells.length} web cells: ${contractPairs(contract).length} template and access-class pairs, ${matrix.presentations.length} presentations, ${matrix.registers.length} registers, ${matrix.viewports.length} viewports, ${matrix.surfaces.length} renderers`);
    return 0;
  }
  if (command === "validate") {
    const cells = expectedCells(matrix, contract).length;
    write(`render matrix: ${cells} web cells, ${ledgerCheck.entries.length} open entries${ledgerCheck.expired.length ? `, ${ledgerCheck.expired.length} past expiry` : ""}`);
    return !flags.structureOnly && ledgerCheck.expired.length > 0 ? 1 : 0;
  }
  if (!positional[0]) { write("::error::judge needs the results file"); return 2; }
  let results;
  try { results = readJson(positional[0]); } catch (error) { write(`::error::render matrix: cannot read ${positional[0]}: ${error.message}`); return 1; }
  const verdict = judgeResults({ results, matrix, contract, entries: ledgerCheck.entries });
  const summary = renderSummary({ verdict, expired: ledgerCheck.expired, expiringSoon: ledgerCheck.expiringSoon });
  write(summary);
  const summaryFile = flags.summary ?? env.GITHUB_STEP_SUMMARY;
  if (summaryFile) { try { appendFileSync(summaryFile, `${summary}\n`); } catch { /* the summary is a courtesy */ } }
  for (const entry of verdict.stale) write(`::warning file=${LEDGER_RELPATH}::open cell (${entry.rule}${entry.detail ? `, ${entry.detail}` : ""}, ${entry.item}) matched no failure in this run: remove it`);
  const failed = verdict.fresh.length > 0 || verdict.missing.length > 0 || verdict.unexpected.length > 0 || ledgerCheck.expired.length > 0;
  if (verdict.fresh.length > 0) write(`::error::render matrix: ${verdict.fresh.length} new failure(s) in ${groupFailures(verdict.fresh).length} group(s)`);
  if (verdict.missing.length > 0) write(`::error::render matrix: ${verdict.missing.length} cell(s) were not measured`);
  if (verdict.unexpected.length > 0) write(`::error::render matrix: ${verdict.unexpected.length} measured cell(s) are not in the matrix`);
  return failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
