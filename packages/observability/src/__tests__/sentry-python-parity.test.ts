import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The FastAPI services vendor sentry_fastapi.py byte-for-byte as <pkg>/_sentry.py
// (no shared Python package exists yet). A drifted copy would scrub less.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const CANONICAL = readFileSync(join(ROOT, "packages", "observability", "src", "sentry_fastapi.py"), "utf8");
const SERVICES = ["ai-svc", "brain-svc", "curriculum-svc", "mastery-svc", "model-serving-svc"];

describe("python Sentry scrubber parity", () => {
  it.each(SERVICES)("%s vendors the canonical scrubber and starts it from main.py", (svc) => {
    const pkg = svc.replace(/-/g, "_");
    const vendored = join(ROOT, "services", svc, "src", pkg, "_sentry.py");
    expect(existsSync(vendored), vendored).toBe(true);
    expect(readFileSync(vendored, "utf8")).toBe(CANONICAL);
    const main = readFileSync(join(ROOT, "services", svc, "src", pkg, "main.py"), "utf8");
    expect(main).toMatch(new RegExp(`^init_sentry\\("${svc}"\\)`, "m"));
    expect(main.indexOf(`init_sentry("${svc}")`)).toBeLessThan(main.indexOf("\napp = FastAPI("));
    expect(readFileSync(join(ROOT, "services", svc, "requirements.txt"), "utf8")).toMatch(/^sentry-sdk==\d+\.\d+\.\d+$/m);
  });

  it("every python-service component is covered", () => {
    const components = JSON.parse(readFileSync(join(ROOT, "ci", "components.json"), "utf8")).components as Array<{
      name: string;
      kind: string;
    }>;
    expect(components.filter((c) => c.kind === "python-service").map((c) => c.name).sort()).toEqual([...SERVICES].sort());
  });
});
