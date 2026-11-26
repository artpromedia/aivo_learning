import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const MOBILE_ROOT = path.resolve(import.meta.dirname, "..", "..");

test("CMP5: mobile Privacy.tsx persists and shares exported learner data via shareJsonExport", () => {
  const privacySrc = fs.readFileSync(path.join(MOBILE_ROOT, "src/screens/Privacy.tsx"), "utf8");
  const reportFileSrc = fs.readFileSync(path.join(MOBILE_ROOT, "src/lib/reportFile.ts"), "utf8");

  assert.match(privacySrc, /import\s*\{\s*shareJsonExport\s*\}\s*from\s*"@mobile\/lib\/reportFile"/);
  assert.match(privacySrc, /const\s+res\s*=\s*await\s+api\.exportLearnerData\(id\)/);
  assert.match(privacySrc, /await\s+shareJsonExport\(/);
  assert.match(reportFileSrc, /export\s+async\s+function\s+shareJsonExport/);
  assert.match(reportFileSrc, /mimeType:\s*"application\/json"/);
  assert.ok(
    !/^import .*expo-file-system/m.test(reportFileSrc),
    "expo-file-system must stay lazily required",
  );
  assert.ok(
    !/^import .*expo-sharing/m.test(reportFileSrc),
    "expo-sharing must stay lazily required",
  );
});
