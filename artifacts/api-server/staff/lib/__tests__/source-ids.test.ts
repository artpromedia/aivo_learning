import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";

/**
 * Section-state keys must be the exact provenance labels the server reads
 * render, or a StatStrip (keyed by `provenance.source`) would stop sharing
 * failure state with the grid that reads the same endpoint.
 */
describe("SOURCE_IDS", () => {
  const server = readFileSync(path.resolve(__dirname, "../platform-api/server.ts"), "utf8");
  const tutorOps = readFileSync(path.resolve(__dirname, "../platform-api/tutor-ops.ts"), "utf8");
  const labels = new Set(
    [...`${server}\n${tutorOps}`.matchAll(/source: "([^"]+)"/g)]
      .map((m) => m[1].replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))),
  );

  for (const [key, id] of Object.entries(SOURCE_IDS)) {
    it(`${key} is a server read's provenance label`, () => {
      expect(labels.has(id), id).toBe(true);
    });
  }
});
