/**
 * Server-produced fixtures for the Profile Visibility & Recap frontend handoff.
 * Tests call `writeFixture` with real route responses; nothing is written unless
 * AIVO_WRITE_HANDOFF_FIXTURES=1, and ids/timestamps/digests are normalized so the
 * committed files are deterministic.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const FIXTURE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../docs/adaptive-learning/fixtures/profile-visibility-recap");

/** Replace every uuid with a stable placeholder so fixtures are deterministic. */
export function normalizeIds(value: unknown): unknown {
  const seen = new Map<string, string>();
  const json = JSON.stringify(value, null, 2)
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, (id) => {
      if (!seen.has(id)) seen.set(id, `00000000-0000-4000-8000-${String(seen.size + 1).padStart(12, "0")}`);
      return seen.get(id)!;
    })
    .replace(/"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z"/g, '"2026-10-22T12:00:00.000Z"')
    .replace(/sha256:[0-9a-f]{64}/g, "sha256:<digest>");
  return JSON.parse(json);
}

export function writeFixture(name: string, value: unknown): void {
  if (process.env.AIVO_WRITE_HANDOFF_FIXTURES !== "1") return;
  mkdirSync(FIXTURE_DIR, { recursive: true });
  writeFileSync(resolve(FIXTURE_DIR, `${name}.json`), JSON.stringify(normalizeIds(value), null, 2) + "\n");
}
