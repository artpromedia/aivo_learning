/**
 * K12-5 PreK repair skills (`aivo.<subject>.prek.*`) are adult-led
 * observations recorded on the PreK ladder. Each is taught by a PRE_K
 * observation-protocol pack (scripts/curriculum/k12-5-prek-protocol-packs.mjs)
 * and assessed from the PreK observation bank — never by a teaching-first
 * studio segment — so the domain topic crosswalks row every catalogue skill
 * except these. The bank is the source of truth for the set; its freshness
 * and the packs are gated by `pnpm k12:prek-bank:check` and
 * `pnpm k12:prek-packs:check`.
 */
import { readdirSync, readFileSync } from "node:fs";

const PREK_BANK_DIR = new URL("../../../item-bank/data/assessment-bank-prek/", import.meta.url);

export function prekObservationSkillIds(): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const file of readdirSync(PREK_BANK_DIR)) {
    if (!file.endsWith(".json") || file === "bank.json") continue;
    const subjectBank = JSON.parse(readFileSync(new URL(file, PREK_BANK_DIR), "utf8")) as { items: { skillId: string }[] };
    for (const item of subjectBank.items) ids.add(item.skillId);
  }
  return ids;
}

export function withoutPreKObservationSkills<T extends { skills: { id: string }[] }>(catalogue: T): T {
  const prek = prekObservationSkillIds();
  return { ...catalogue, skills: catalogue.skills.filter((skill) => !prek.has(skill.id)) };
}
