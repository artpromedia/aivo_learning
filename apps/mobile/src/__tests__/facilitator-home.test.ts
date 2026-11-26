import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const MOBILE_ROOT = path.resolve(import.meta.dirname, "..", "..");

test("CMP10: mobile FacilitatorHome uses official Aivo brand header and live family-svc cohort endpoints", () => {
  const screenSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, "src/screens/FacilitatorHome.tsx"),
    "utf8",
  );
  const appSrc = fs.readFileSync(path.join(MOBILE_ROOT, "App.tsx"), "utf8");
  const handoffSrc = fs.readFileSync(
    path.join(MOBILE_ROOT, "src/screens/WorkspaceHandoff.tsx"),
    "utf8",
  );

  assert.match(screenSrc, /<MobileHeader[\s\S]*brand/);
  assert.match(screenSrc, /\/api\/bff\/family\/api\/family\/facilitator\/workspace/);
  assert.match(screenSrc, /\/api\/bff\/family\/api\/family\/facilitator\/checkins/);
  assert.match(screenSrc, /authHeaders\(\)/);
  assert.match(appSrc, /authRole === "community_facilitator" \? <FacilitatorHome \/>/);
  assert.match(handoffSrc, /"community_facilitator"/);
});
