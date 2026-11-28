/**
 * The client entry is client-safe: its import graph never reaches the
 * server-side table of runtime failure codes, and it exports none of it.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as client from "../src/client.js";
import * as root from "../src/index.js";

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");

/** Every local module reachable from `entry`, by following relative imports and re-exports. */
function graph(entry: string, seen = new Set<string>()): Set<string> {
  if (seen.has(entry)) return seen;
  seen.add(entry);
  const text = readFileSync(path.join(src, entry), "utf8");
  for (const match of text.matchAll(/(?:from|import)\s*\(?\s*"(\.\/[^"]+)\.js"/g)) {
    const next = `${match[1]!.slice(2)}.ts`;
    expect(existsSync(path.join(src, next)), `${entry} imports ${next}`).toBe(true);
    graph(next, seen);
  }
  return seen;
}

describe("entry points", () => {
  it("keeps the runtime failure table out of the client entry", () => {
    const reached = graph("client.ts");
    expect([...reached].sort()).toEqual(["client.ts", "documents.ts", "envelope.ts", "errors.ts", "learner-safety.ts", "served.ts", "studio-response.ts", "work.ts"]);
    expect(graph("index.ts").has("runtime-errors.ts")).toBe(true);
    for (const name of ["GENERATION_ERROR_CODES", "LESSON_COMPILE_ERROR_CODES", "LESSON_ERROR_FOR_GENERATION_ERROR", "LESSON_ERROR_FOR_COMPILE_ERROR"]) {
      expect(name in client, name).toBe(false);
      expect(name in root, name).toBe(true);
    }
  });

  it("imports nothing but zod and the client entry of the lesson runtime", () => {
    const external = new Set<string>();
    for (const file of graph("index.ts")) {
      for (const match of readFileSync(path.join(src, file), "utf8").matchAll(/from\s+"([^."][^"]*)"/g)) external.add(match[1]!);
    }
    expect([...external].sort()).toEqual(["@aivo/lesson-shell/client", "zod"]);
  });

  it("sends every runtime failure to a state the contract defines", () => {
    const codes = new Set<string>(root.LESSON_ERROR_CODES);
    expect(Object.keys(root.LESSON_ERROR_FOR_GENERATION_ERROR).sort()).toEqual([...root.GENERATION_ERROR_CODES].sort());
    expect(Object.keys(root.LESSON_ERROR_FOR_COMPILE_ERROR).sort()).toEqual([...root.LESSON_COMPILE_ERROR_CODES].sort());
    for (const entry of [...Object.values(root.LESSON_ERROR_FOR_GENERATION_ERROR), ...Object.values(root.LESSON_ERROR_FOR_COMPILE_ERROR)] as { code: string; unless?: { code: string } }[]) {
      expect(codes.has(entry.code)).toBe(true);
      if (entry.unless) expect(codes.has(entry.unless.code)).toBe(true);
    }
    // An outage is retryable; a rejected or broken lesson is not.
    for (const outage of ["storage_unavailable", "provider_unavailable", "review_unavailable"] as const) {
      expect(root.LESSON_ERROR_STATES[root.LESSON_ERROR_FOR_GENERATION_ERROR[outage].code].retryable).toBe(true);
    }
    for (const refusal of ["generation_rejected", "stored_invalid", "context_invalid", "resume_missing", "resume_mismatch"] as const) {
      expect(root.LESSON_ERROR_STATES[root.LESSON_ERROR_FOR_GENERATION_ERROR[refusal].code].retryable).toBe(false);
    }
  });
});
