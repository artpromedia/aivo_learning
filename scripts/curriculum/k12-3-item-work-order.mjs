#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readBankV3 } from "./item-bank-v3.mjs";
import { loadCoverageReport } from "./k12-coverage-report.mjs";
import { validateDraftBank } from "./k12-3-validate-bank.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = "docs/curriculum/k12-3/item-work-order.json";
const GRADES = new Set(["K", ...Array.from({ length: 12 }, (_, i) => String(i + 1))]);
const SLOTS = ["easier", "on_level", "harder"];
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const slotKey = (skillId, index, slot) => `${skillId}#${index}:${slot}`;

export function buildItemWorkOrder(catalogue, coverage, crosswalk, bank) {
  const errors = validateDraftBank(bank, catalogue);
  if (errors.length) throw new Error(errors.join("\n"));

  const skillsById = new Map(catalogue.skills.map((skill) => [skill.id, skill]));
  const entriesBySkill = new Map();
  const blocked = [];
  for (const entry of coverage.entries) {
    if (!GRADES.has(entry.grade) || entry.excludedApproved) continue;
    if (!entry.layers.skill.complete) {
      blocked.push({ entryId: entry.id, subject: entry.subject, grade: entry.grade,
        reason: entry.excludedProposed ? "owner exclusion proposal pending" : entry.layers.skill.reason });
      continue;
    }
    for (const id of entry.layers.skill.skillIds) {
      if (!entriesBySkill.has(id)) entriesBySkill.set(id, new Set());
      entriesBySkill.get(id).add(entry.id);
    }
  }

  const items = new Map();
  for (const item of bank.items) {
    if (!entriesBySkill.has(item.skillId)) {
      throw new Error(`v3 item ${item.itemKey} is outside the skill-complete K–12 work order`);
    }
    items.set(slotKey(item.skillId, item.evidenceStatement, item.difficulty), item.itemKey);
  }

  const cells = new Map();
  const rows = [...entriesBySkill.keys()].sort().map((id) => {
    const skill = skillsById.get(id);
    if (!skill?.evidenceStatements?.length || !GRADES.has(skill.gradeBand)) {
      throw new Error(`coverage has no current K–12 evidence statements for ${id}`);
    }
    const cellKey = `${skill.subject}|${skill.gradeBand}`;
    const cell = cells.get(cellKey) ?? { skills: 0, statements: 0, slots: 0, drafted: 0 };
    cells.set(cellKey, cell);
    cell.skills += 1;
    cell.statements += skill.evidenceStatements.length;
    cell.slots += SLOTS.length * skill.evidenceStatements.length;
    const statements = skill.evidenceStatements.map((text, index) => {
      const slots = Object.fromEntries(SLOTS.map((slot) => {
        const itemKey = items.get(slotKey(id, index, slot)) ?? null;
        if (itemKey) cell.drafted += 1;
        return [slot, itemKey];
      }));
      return { index, text, slots };
    });
    return { skillId: id, subject: skill.subject, gradeBand: skill.gradeBand,
      universeRefs: [...entriesBySkill.get(id)].sort(), statements };
  });

  const statements = rows.reduce((total, row) => total + row.statements.length, 0);
  const slots = statements * SLOTS.length;
  return {
    kind: "aivo.k12-3-item-work-order/1",
    note: "Generated from the skill-complete K–12 entries and the v3 item bank. A null slot still needs an item. bank copies the bank's own origin and review record (packages/item-bank/data/assessment-bank-v3/bank.json); it grants no import, calibration or runtime delivery.",
    bank: { bankId: bank.bankId, version: bank.version, status: bank.status, provenance: bank.provenance,
      reviewer: bank.reviewer, attestation: bank.attestation ?? null },
    summary: { skills: rows.length, statements, slots, drafted: items.size, missing: slots - items.size,
      skillLayerBlockedEntries: blocked.length,
      unmappedLegacyIds: crosswalk.entries.filter((entry) => entry.graphId === "unmapped").length },
    bySubjectGrade: Object.fromEntries([...cells.entries()].sort()),
    skillLayerBlockedEntries: blocked.sort((a, b) => a.entryId.localeCompare(b.entryId)),
    rows,
  };
}

function requireBankV3(root) {
  const bank = readBankV3(root);
  if (!bank) throw new Error("the K12-3 v3 item bank (packages/item-bank/data/assessment-bank-v3/) is missing");
  return bank;
}

export function generateItemWorkOrder({ root = ROOT, check = false } = {}) {
  const order = buildItemWorkOrder(
    readJson(join(root, "packages/skill-graphs/data/catalogue.generated.json")),
    // B08: the report is sharded per subject; the loader merges the rows back.
    loadCoverageReport(root),
    readJson(join(root, "packages/skill-graphs/data/skill-id-crosswalk.json")),
    requireBankV3(root),
  );
  const output = join(root, OUT);
  const body = JSON.stringify(order, null, 2) + "\n";
  if (check) {
    if (!existsSync(output) || readFileSync(output, "utf8") !== body) {
      throw new Error(`${OUT} is stale. Run the work-order generator after regenerating coverage.`);
    }
  } else {
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, body);
  }
  return order;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length > 1 || args.some((arg) => arg !== "--check")) {
      throw new Error("Usage: node scripts/curriculum/k12-3-item-work-order.mjs [--check]");
    }
    const { summary } = generateItemWorkOrder({ check: args.includes("--check") });
    console.log(`K12-3 draft slots: ${summary.drafted}/${summary.slots}, ${summary.missing} open across the work order`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
