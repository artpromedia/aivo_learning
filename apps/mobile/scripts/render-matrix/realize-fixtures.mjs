#!/usr/bin/env node
/**
 * Realize every lesson in packages/lesson-shell/fixtures/generated-activity-contract.json
 * through the exact server pipeline used by the web render-matrix harness
 * (realizeGeneratedLesson -> lessonSchema.safeParse -> projectLessonForClient),
 * producing the 27 (template, accessClass) activity fixtures for D13-R3.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "..", "..", "..", "..");

export async function realizeRenderMatrixFixtures(repoRoot = REPO_ROOT) {
  const matrix = JSON.parse(
    readFileSync(path.join(repoRoot, "scripts/ci/render-matrix/matrix.json"), "utf8"),
  );
  const contract = JSON.parse(
    readFileSync(path.join(repoRoot, matrix.contractFixture), "utf8"),
  );
  const lessonShell = await import(
    pathToFileURL(path.join(repoRoot, "packages/lesson-shell/dist/index.js")).href
  );
  const {
    realizeGeneratedLesson,
    lessonSchema,
    projectLessonForClient,
    standardRenderProfile,
  } = lessonShell;

  const context = { tutorSlug: "nova", skillCode: "4.NF.2", subject: "Mathematics" };
  const activities = new Map();
  const problems = [];

  for (const item of contract.cases ?? []) {
    const realized = realizeGeneratedLesson(
      structuredClone(item.example),
      item.plan,
      context,
    );
    if (realized.problems.length > 0 || !realized.lesson) {
      problems.push(
        `${item.name}: ${
          realized.problems
            .map((p) => (typeof p === "string" ? p : JSON.stringify(p)))
            .join("; ") || "no lesson"
        }`,
      );
      continue;
    }
    const parsed = lessonSchema.safeParse({
      ...realized.lesson,
      skillCode: context.skillCode,
    });
    if (!parsed.success) {
      problems.push(
        `${item.name}: ${parsed.error.issues
          .slice(0, 3)
          .map((issue) => `${issue.path.join(".") || "lesson"}: ${issue.message}`)
          .join("; ")}`,
      );
      continue;
    }
    const lesson = projectLessonForClient(parsed.data);
    for (const step of lesson.steps ?? []) {
      const template = step.activity?.template;
      if (!template) continue;
      const key = `${template.id}@${template.version}|${item.plan.accessClass}`;
      if (activities.has(key)) continue;
      activities.set(key, {
        key,
        template: `${template.id}@${template.version}`,
        accessClass: item.plan.accessClass,
        carrier: step.kind,
        source: `${item.name}/${step.id}`,
        step,
        lesson,
      });
    }
  }

  return {
    matrix,
    baseRenderProfile: standardRenderProfile(),
    activities: [...activities.values()].sort((a, b) =>
      (a.template + a.accessClass).localeCompare(b.template + b.accessClass),
    ),
    problems,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outIdx = process.argv.indexOf("--out");
  const outPath = outIdx >= 0 ? process.argv[outIdx + 1] : null;
  const payload = await realizeRenderMatrixFixtures();
  const serialized = JSON.stringify(payload);
  if (outPath) {
    writeFileSync(outPath, serialized, "utf8");
  } else {
    process.stdout.write(serialized);
  }
}
