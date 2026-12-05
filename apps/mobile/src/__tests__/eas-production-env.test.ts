import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

test("RT-46: production EAS build profiles set EXPO_PUBLIC_ENV=production", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const easPath = resolve(here, "../../eas.json");
  const eas = JSON.parse(readFileSync(easPath, "utf8")) as {
    build: Record<string, { env?: Record<string, string> }>;
  };
  assert.equal(eas.build.production?.env?.EXPO_PUBLIC_ENV, "production");
  assert.equal(eas.build["production-focus-future"]?.env?.EXPO_PUBLIC_ENV, "production");
});
