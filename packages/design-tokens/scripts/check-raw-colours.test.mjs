import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { adopted, check } from "./check-raw-colours.mjs";

test("every adopted file exists and uses tokens", () => {
  assert.deepEqual(check(adopted), []);
});

test("rejects short, opaque and alpha hex in TSX and CSS, even in utility classes", (t) => {
  const root = mkdtempSync(join(tmpdir(), "colour-check-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "packages/design-tokens"), { recursive: true });
  writeFileSync(join(root, "view.tsx"), 'className="bg-[#abc] text-[#ABcd]"');
  writeFileSync(join(root, "theme.css"), '.panel { background:#F9F8FE;\n color:#111122ef }');
  writeFileSync(join(root, "packages/design-tokens/source.ts"), 'const ink = "#28233F"');
  writeFileSync(join(root, "safe.ts"), 'const ink = "var(--access-ink)"');
  const errors = check(["view.tsx", "theme.css", "packages/design-tokens/source.ts", "safe.ts"], root);
  assert.equal(errors.length, 4);
  assert.match(errors[0], /^view\.tsx:1:.*#abc /);
  assert.match(errors[3], /^theme\.css:2:.*#111122ef /);
});

test("adopts dashboard parts, styles and gallery alongside the other shared controls", () => {
  for (const path of [
    "packages/admin-ui/src/KpiCard.tsx",
    "packages/admin-ui/src/shared.css",
    "apps/web/src/app/design-system/admin-dashboards/DashboardGallery.tsx",
    "apps/web/src/app/design-system/admin-dashboards/gallery.css",
  ]) assert.ok(adopted.includes(path), path);
});

test("keeps the lesson card, measured charts, skill picker, coach and console frame on the token check", () => {
  for (const path of [
    "apps/web/src/components/iep-canonical/LessonPracticeCard.tsx",
    "apps/web/src/components/iep-canonical/LessonPracticeCard.test.tsx",
    "apps/web/src/components/staff-iep/author/LessonSkillPicker.tsx",
    "apps/web/src/components/staff-iep/author/LessonSkillPicker.test.tsx",
    "apps/web/src/components/staff-iep/author/LessonSkillCatalogue.test.ts",
    "apps/web/src/components/primitives/CloudCoachStrip.tsx",
    "apps/web/src/components/primitives/CloudCoachStrip.test.tsx",
    "apps/web/src/components/primitives/CloudCoachStrip.module.css",
    "apps/web/src/components/staff-iep/author/StaffIepChooser.test.tsx",
    "apps/web/src/components/staff-iep/author/StaffIepAuthoring.tsx",
    "apps/web/src/components/iep-canonical/GoalProgressDetail.tsx",
    "apps/web/src/components/iep-canonical/RecommendationReview.tsx",
    "apps/web/src/components/admin/v3/shell/renderConsoleFrame.tsx",
    "apps/web/src/app/admin/__tests__/dashboard-shell.test.tsx",
  ]) assert.ok(adopted.includes(path), path);
});

test("checks the order practice control, styles and gallery on every run", () => {
  for (const path of [
    "apps/web/src/components/learner/stage/kit/OrderPractice.tsx",
    "apps/web/src/components/learner/stage/kit/OrderPractice.module.css",
    "apps/web/src/app/design-system/learning-patterns/page.tsx",
    "apps/web/src/app/design-system/learning-patterns/OrderPracticeGallery.tsx",
    "apps/web/src/app/design-system/learning-patterns/OrderPracticeGallery.test.tsx",
  ]) assert.ok(adopted.includes(path), path);
});
