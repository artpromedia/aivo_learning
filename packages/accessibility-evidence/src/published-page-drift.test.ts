import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ACCESSIBILITY_EVIDENCE,
  publishedEnvironment,
  publishedResultLabel,
  publishedTechnologyLabel,
  publishedTestedLabel,
} from "./index.js";

/**
 * Public-claims drift gate (WS13): the tested-AT table published on
 * /accessibility (apps/web/src/content/legal/accessibility.md) must match the
 * governed evidence store row for row. If either side changes without the
 * other, this test fails the build — the page can never claim more (or other)
 * than the store evidences.
 */

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const pagePath = path.join(repoRoot, "apps", "web", "src", "content", "legal", "accessibility.md");

interface PublishedRow {
  technology: string;
  environment: string;
  result: string;
  tested: string;
}

function parsePublishedTable(markdown: string): PublishedRow[] {
  const section = markdown.split("## Tested assistive-technology combinations")[1];
  expect(section, "accessibility.md must keep the tested-combinations section").toBeTruthy();
  const lines = section
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("|"));
  // Drop the header row and the |---| separator row.
  const bodyLines = lines.slice(2);
  return bodyLines.map((line) => {
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());
    expect(cells, line).toHaveLength(4);
    return { technology: cells[0], environment: cells[1], result: cells[2], tested: cells[3] };
  });
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const matrixPath = path.join(repoRoot, "docs", "release", "launch-coverage-matrix.json");

describe("published /accessibility page matches the evidence store (never overclaims)", () => {
  const markdown = fs.readFileSync(pagePath, "utf8");
  const matrix = JSON.parse(fs.readFileSync(matrixPath, "utf8")) as {
    advertisedClaims?: Array<{ id: string; state: string }>;
  };
  const atClaimState = matrix.advertisedClaims?.find((c) => c.id === "assistive-technology-tested-combos")?.state;

  if (atClaimState === "withdrawn") {
    it("does not publish unverified tested-AT combination tables or withdrawn AT names while claim is withdrawn", () => {
      expect(markdown).not.toContain("## Tested assistive-technology combinations");
      expect(markdown).not.toMatch(/\b(NVDA|VoiceOver|TalkBack)\b/);
    });
  } else {
    const published = parsePublishedTable(markdown);

    it("publishes exactly one row per evidence row, in store order", () => {
      expect(published.map((p) => norm(p.technology))).toEqual(
        ACCESSIBILITY_EVIDENCE.results.map((r) => norm(publishedTechnologyLabel(r))),
      );
    });

    it("every published cell matches the store (technology, environment, result, date)", () => {
      for (const [i, r] of ACCESSIBILITY_EVIDENCE.results.entries()) {
        const p = published[i];
        expect(norm(p.technology), `row ${i} technology`).toBe(norm(publishedTechnologyLabel(r)));
        expect(norm(p.environment), `row ${i} environment`).toBe(norm(publishedEnvironment(r)));
        expect(norm(p.result), `row ${i} result`).toBe(norm(publishedResultLabel(r)));
        expect(norm(p.tested), `row ${i} tested date`).toBe(norm(publishedTestedLabel(r)));
      }
    });

    it('the page never publishes a tested date for a not-yet-tested combination', () => {
      for (const [i, r] of ACCESSIBILITY_EVIDENCE.results.entries()) {
        if (r.result === "not_yet_tested") {
          expect(norm(published[i].tested)).toBe("not yet tested");
        }
      }
    });
  }
});
