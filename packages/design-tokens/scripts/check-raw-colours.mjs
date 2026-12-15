/**
 * Check whole files, so copying a second palette into an adopted component
 * fails even when it predates the comparison commit. Add new migrations to
 * the list. The lead can also pass additional repository-relative paths.
 */
import { readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const adopted = [
  "apps/web/src/app/globals.css",
  "apps/web/src/app/layout.tsx",
  "apps/platform-admin/src/app/control-plane.css",
  "apps/platform-admin/src/app/globals.css",
  "apps/platform-admin/src/app/layout.tsx",
  "apps/mobile/src/theme.ts",
  "apps/mobile/src/__tests__/components/workspace-theme.test.tsx",
  "apps/web/src/components/primitives/Button.tsx",
  "apps/web/src/components/primitives/Card.tsx",
  "apps/web/src/components/primitives/Badge.tsx",
  "apps/web/src/components/primitives/Input.tsx",
  "apps/web/src/components/primitives/Tabs.tsx",
  "apps/web/src/components/primitives/Modal.tsx",
  "apps/web/src/components/primitives/Popover.tsx",
  "apps/web/src/components/primitives/Toast.tsx",
  "apps/web/src/components/primitives/Eyebrow.tsx",
  "apps/web/src/components/primitives/Primitives.test.tsx",
  "apps/web/src/components/primitives/sizeRegister.ts",
  "apps/web/src/components/primitives/Primitives.module.css",
  "apps/web/src/components/admin/SafetyReviewQueue.test.tsx",
  "apps/web/src/components/admin/SafetyReviewQueue.tsx",
  "apps/web/src/components/admin/d01-safety-probe-queue-v4.test.tsx",
  "apps/web/src/components/learner/lesson-shell/LearnerOutcomeSurfaces.test.tsx",
  "apps/web/src/components/learner/lesson-shell/LessonStateScreen.test.tsx",
  "apps/web/src/components/primitives/primitiveStyles.test-utils.ts",
  "apps/web/src/components/teacher/TeacherHomeV2.partial-failure.test.tsx",
  "apps/web/src/components/teacher/curriculum/__tests__/SourceReview.test.tsx",
  "apps/web/src/components/learner/lesson-shell/LessonHeader.tsx",
  "apps/web/src/components/learner/lesson-shell/LessonHeader.test.tsx",
  "apps/web/src/components/learner/lesson-shell/GeneratedAccessControls.css",
  "apps/web/src/components/learner/lesson-shell/GeneratedAccessControls.tsx",
  "apps/web/src/components/learner/lesson-shell/GeneratedActions.access.test.tsx",
  "apps/web/src/components/learner/lesson-shell/GeneratedActivityWorkspace.tsx",
  "apps/web/src/components/learner/lesson-shell/GeneratedStudioWorkspace.tsx",
  "apps/web/src/components/learner/lesson-shell/StepActivity.tsx",
  "apps/web/src/components/learner/home/MissionCard.tsx",
  "apps/web/src/components/learner/home/MissionCard.test.tsx",
  "apps/web/src/components/learner/LearnerHomeV2.tsx",
  "apps/web/src/components/learner/LearnerHomeV2.test.tsx",
  "apps/web/src/components/learner/LearnerAppShell.theme.test.ts",
  "apps/web/src/lib/theme/learner-shell-theme.ts",
  "apps/web/src/lib/seo.ts",
  "apps/web/src/components/shell/nav-config.tsx",
  "apps/web/src/components/admin/v2/sections.ts",
  "apps/web/src/components/brand/access-brand.test.ts",
  "apps/platform-admin/src/app/login/__tests__/brand-panel.test.ts",
  "apps/web/src/components/admin/shell/__tests__/admin-rail-nav.test.tsx",
  "apps/web/src/lib/__tests__/seo-structured-data.test.ts",
  "packages/admin-ui/src/Breakdowns.css",
  "packages/admin-ui/src/Breakdowns.test.tsx",
  "packages/admin-ui/src/Breakdowns.tsx",
  "packages/admin-ui/src/ChartFrame.tsx",
  "packages/admin-ui/src/DashboardStates.css",
  "packages/admin-ui/src/DashboardStates.test.tsx",
  "packages/admin-ui/src/DashboardStates.tsx",
  "packages/admin-ui/src/KpiCard.css",
  "packages/admin-ui/src/KpiCard.test.tsx",
  "packages/admin-ui/src/KpiCard.tsx",
  "packages/admin-ui/src/Patterns.css",
  "packages/admin-ui/src/Patterns.test.tsx",
  "packages/admin-ui/src/Patterns.tsx",
  "packages/admin-ui/src/SourceLine.tsx",
  "packages/admin-ui/src/TimeSeries.css",
  "packages/admin-ui/src/TimeSeries.test.tsx",
  "packages/admin-ui/src/TimeSeries.tsx",
  "packages/admin-ui/src/__fixtures__/dashboard.ts",
  "packages/admin-ui/src/index.ts",
  "packages/admin-ui/src/package-contract.test.ts",
  "packages/admin-ui/src/shared.css",
  "packages/admin-ui/src/types.ts",
  "packages/admin-ui/src/values.ts",
  "apps/web/src/app/design-system/admin-dashboards/DashboardGallery.tsx",
  "apps/web/src/app/design-system/admin-dashboards/__tests__/DashboardGallery.test.tsx",
  "apps/web/src/app/design-system/admin-dashboards/catalog.ts",
  "apps/web/src/app/design-system/admin-dashboards/gallery.css",
  "apps/web/src/app/design-system/admin-dashboards/page.tsx",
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
  "apps/web/src/components/learner/stage/kit/OrderPractice.tsx",
  "apps/web/src/components/learner/stage/kit/OrderPractice.module.css",
  "apps/web/src/app/design-system/learning-patterns/page.tsx",
  "apps/web/src/app/design-system/learning-patterns/OrderPracticeGallery.tsx",
  "apps/web/src/app/design-system/learning-patterns/OrderPracticeGallery.test.tsx",
];

export function check(files, root = fileURLToPath(new URL("../../../", import.meta.url))) {
  const issues = [];
  for (const file of new Set(files)) {
    const path = resolve(root, file);
    const name = relative(root, path).split(sep).join("/");
    if (name.startsWith("../")) throw new Error("Expected a repository path");
    if (name.startsWith("packages/design-tokens/") || !/\.(?:[cm]?[jt]sx?|s?css)$/.test(name)) continue;
    const lines = readFileSync(path, "utf8").split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      for (const match of line.matchAll(/#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\w-])/gi)) {
        issues.push(`${name}:${index + 1}:${match.index + 1} ${match[0]} — use a design token`);
      }
    }
  }
  return issues;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const files = new Set([...adopted, ...process.argv.slice(2)]);
  const issues = check(files);
  if (issues.length) {
    console.error(issues.join("\n"));
    process.exitCode = 1;
  } else {
    console.log(`OK: ${files.size} paths checked for raw colours`);
  }
}
