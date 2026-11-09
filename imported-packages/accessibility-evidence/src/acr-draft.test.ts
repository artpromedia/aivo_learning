import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { renderAcrDraftMarkdown, WCAG22_AA_CRITERIA } from "./index.js";

/**
 * The committed internal ACR draft must be exactly what the generator renders
 * from the evidence store — a hand-edited or stale draft fails the build.
 * Regenerate with `pnpm --filter @aivo/accessibility-evidence acr:draft`.
 */

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const draftPath = path.join(repoRoot, "docs", "compliance", "acr-draft-internal.md");

describe("committed internal ACR draft", () => {
  const committed = fs.readFileSync(draftPath, "utf8");

  it("is exactly the generator's render of the current evidence store", () => {
    expect(committed).toBe(renderAcrDraftMarkdown());
  });

  it("is headed as an unpublishable internal draft gated on an external-audit approval", () => {
    expect(committed).toContain("INTERNAL DRAFT - not for publication");
    expect(committed).toContain("No external audit has occurred");
    expect(committed).toContain("packages/accessibility-evidence/src/approvals.json");
  });

  it('never claims "Supports" — the seeded store has no per-criterion evidence rows', () => {
    const criteriaSection = committed.split("## Assistive-technology journey evidence")[0];
    expect(criteriaSection).not.toContain("| Supports |");
    const notEvaluated = criteriaSection.match(/\| Not evaluated \|/g) ?? [];
    expect(notEvaluated).toHaveLength(WCAG22_AA_CRITERIA.length);
  });
});
