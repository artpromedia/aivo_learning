import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { deriveLegacyAccessCompatLevel } from "../src/services/legacy-functioning-level.js";
import type { AccessCompatLevel, AccessCompatSignals } from "../src/services/legacy-functioning-level.js";

const fixture = new URL(
  "../../../docs/release/special-needs-fix/fixtures/legacy-access-compat-levels.json",
  import.meta.url,
);
const cases = JSON.parse(readFileSync(fixture, "utf8")) as Array<
  AccessCompatSignals & { expectedLevel: AccessCompatLevel["level"] }
>;

for (const { expectedLevel, ...signals } of cases) {
  test(`legacy access compatibility | ${Object.values(signals).join(", ")}`, () => {
    assert.equal(deriveLegacyAccessCompatLevel(signals).level, expectedLevel);
  });
}
