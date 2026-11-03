import * as fs from "node:fs";
import * as path from "node:path";

const repoRoot = path.resolve(__dirname, "../../../../../");
const kitPath = "apps/mobile/src/components/mobile-staff-caregiver/index.tsx";
const ownedScreens = [
  "Assessment",
  "GuardianProgress",
  "ParentCalendar",
  "ParentSessions",
  "TeacherCalendar",
  "TeacherIep",
  "TeacherTeach",
  "TeacherTeachLive",
  "TeacherTeachReview",
  "TherapistCalendar",
  "CaregiverIepAdvisory",
  "TherapistGoals",
  "WebHandoff",
  "TeacherGradebook",
  "CaregiverExtras",
  "ParentBrain",
  "TherapistAdaptiveCare",
  "Resources",
  "ProvisionLearner",
  "ResourceDetail",
  "TherapistSessions",
  "BrainInsights",
  "TherapistHome",
  "CaregiverTasks",
  "TeacherHome",
  "AcceptInvite",
  "TherapistNotes",
  "RoleReports",
  "TeacherWeekly",
  "ParentNotifications",
  "CaregiverHome",
  "TeacherImplementation",
  "Messages",
  "Settings",
  "TeacherAssignments",
  "ParentHome",
  "TeacherQuizzes",
  "TeacherSyllabus",
].map((name) => `apps/mobile/src/screens/${name}.tsx`);

const files = [kitPath, ...ownedScreens];
const legacyJsxTag = /<\/?\s*(Card|Tag|GradientButton|OutlineButton|EmojiTile|Pill|DataState|Loading|ErrorState|EmptyState|Skeleton)\b/g;
const allowedFontSizes = new Set([12, 14, 16, 18, 22, 28]);
const allowedRadii = new Set([6, 8, 12]);

function violations(sourcePath: string): string[] {
  const source = fs.readFileSync(path.join(repoRoot, sourcePath), "utf8");
  const failures: string[] = [];
  const lineAt = (index: number) => source.slice(0, index).split("\n").length;

  for (const match of source.matchAll(/\bfontSize\s*:\s*(\d+(?:\.\d+)?)/g)) {
    if (!allowedFontSizes.has(Number(match[1]))) failures.push(`${sourcePath}:${lineAt(match.index ?? 0)} fontSize ${match[1]}`);
  }
  for (const match of source.matchAll(/\bborderRadius\s*:\s*(\d+(?:\.\d+)?)/g)) {
    if (!allowedRadii.has(Number(match[1]))) failures.push(`${sourcePath}:${lineAt(match.index ?? 0)} borderRadius ${match[1]}`);
  }
  for (const match of source.matchAll(/\b(?:elevation|shadow[A-Za-z0-9_]*)\s*:/g)) {
    failures.push(`${sourcePath}:${lineAt(match.index ?? 0)} forbidden shadow/elevation key`);
  }
  for (const match of source.matchAll(/\btextTransform\s*:\s*(['"])uppercase\1/g)) {
    failures.push(`${sourcePath}:${lineAt(match.index ?? 0)} uppercase text transform`);
  }
  for (const match of source.matchAll(legacyJsxTag)) {
    failures.push(`${sourcePath}:${lineAt(match.index ?? 0)} legacy JSX tag ${match[1]}`);
  }
  return failures;
}

describe("mobile staff-caregiver final design specs", () => {
  it("uses the approved design tokens and shared mobile components", () => {
    const failures = files.flatMap(violations);
    expect(failures).toEqual([]);
  });
});
