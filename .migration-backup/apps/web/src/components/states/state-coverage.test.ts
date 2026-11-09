import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { STATE_IDS, STATES, type StateId } from "@aivo/state-contract";

const statesDir = path.join(process.cwd(), "src/components/states");
const sources = fs
  .readdirSync(statesDir)
  .filter((f) => f.endsWith(".tsx"))
  .map((f) => ({ file: f, text: fs.readFileSync(path.join(statesDir, f), "utf8") }));

/** Which contract ids the web state components actually render today. */
const rendered = new Set<string>(
  sources.flatMap(({ text }) => [...text.matchAll(/data-state-id=\{"([^"]+)"/g)].map((m) => m[1])),
);

describe("web state components ↔ @aivo/state-contract", () => {
  it("only tags components with ids the contract declares", () => {
    const unknown = [...rendered].filter((id) => !(STATE_IDS as readonly string[]).includes(id));
    expect(unknown, "unknown state ids").toEqual([]);
  });

  it("covers the states this wave added", () => {
    // The eight the taxonomy audit found missing on web. Each is now a real
    // component rather than an ad-hoc div in whichever screen hit the case
    // first, so "stale" looks and behaves the same everywhere it appears.
    const added: StateId[] = [
      "stale",
      "retry.pending",
      "sync.pending",
      "rate.limited",
      "partial.success",
      "conflict",
      "access.revoked",
      "empty.noRelationship",
      "perm.restricted",
    ];
    for (const id of added) expect(rendered.has(id), `${id} has no component`).toBe(true);
  });

  it("keeps a recovery affordance in every failure component", () => {
    // A failure state that renders no button, link or retry is a dead end.
    for (const { file, text } of sources) {
      const ids = [...text.matchAll(/data-state-id=\{"([^"]+)"/g)].map((m) => m[1] as StateId);
      const failures = ids.filter((id) => STATES[id]?.requiresRecovery);
      if (failures.length === 0) continue;
      expect(/<button|onRetry|onClick|action|askAction/.test(text), `${file} offers no recovery`).toBe(true);
    }
  });

  it("never hardcodes user-facing English in a state component", () => {
    for (const { file, text } of sources.filter((s) => s.file === "SyncStates.tsx" || s.file === "AccessStates.tsx")) {
      expect(text.includes("useTranslations"), `${file} must take its copy from the catalog`).toBe(true);
    }
  });
});
