import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, it } from "node:test";

const checker = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../check-subject-screen-coverage.mjs",
);
const temporaryRoots = [];

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function fixtureRoot({
  rowPatternId = "TEST",
  patternOverrides = {},
  scenes = [{ sceneId: "test-scene", skill: "test-skill", band: "k5", bandActivity: { density: "prek2" } }],
  scoringTest = true,
  accessibilityTest = true,
  exception,
} = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "subject-coverage-"));
  temporaryRoots.push(root);
  const write = (relativePath, content) => {
    const filename = path.join(root, relativePath);
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, content);
  };
  write(
    "docs/subject-screens/coverage-matrix.csv",
    `subject,sub-domain,band,pattern ID\nMath,Counting,Pre-K to 2,${rowPatternId}\n`,
  );
  write(
    "docs/subject-screens/P9/coverage-exceptions.json",
    JSON.stringify(exception ?? { rows: [], patterns: [] }),
  );
  write("docs/mobile-parity-design/03-exception-matrix.md", "");
  write(
    "packages/content-pack/src/pattern-coverage.ts",
    `export const PATTERN_COVERAGE = [${JSON.stringify({
      id: "TEST",
      status: "band-activity",
      bands: ["prek2"],
      native: ["apps/mobile/native.tsx"],
      web: ["apps/web/widget.tsx"],
      exemplars: ["test-skill"],
      tests: [
        ...(scoringTest ? ["tests/scoring.test.mjs"] : []),
        ...(accessibilityTest ? ["tests/a11y.test.mjs"] : []),
      ],
      ...patternOverrides,
    })}];`,
  );
  write("packages/content-pack/src/index.ts", "export const DOMAIN_TASK_GALLERY_FIXTURES = [];\n");
  write(
    "packages/content-pack/src/scenes/index.ts",
    `export const FIXTURE_SCENES = ${JSON.stringify(scenes)};\n`,
  );
  write("apps/mobile/native.tsx", "export {};\n");
  write("apps/web/widget.tsx", "export {};\n");
  if (scoringTest) {
    write(
      "tests/scoring.test.mjs",
      'import { evaluateSceneAnswer } from "scene-answer";\nassert.equal(evaluateSceneAnswer(), "correct");\n',
    );
  }
  if (accessibilityTest) {
    write("tests/a11y.test.mjs", 'assert.equal(screen.getByRole("button").name, "Continue");\n');
  }
  return root;
}

function run(root) {
  return spawnSync(process.execPath, [checker, "--root", root], {
    encoding: "utf8",
  });
}

function assertFailure(options, expected) {
  const result = run(fixtureRoot(options));
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, expected);
}

describe("subject-screen coverage gate negative cases", () => {
  it("rejects a CSV row with no pattern", () => {
    assertFailure(
      { rowPatternId: "" },
      /FAIL R1 row-2: row Math \/ Counting \/ Pre-K to 2 has no pattern ID/,
    );
  });

  it("rejects an expired row exception", () => {
    assertFailure(
      {
        rowPatternId: "",
        exception: {
          rows: [
            {
              subject: "Math",
              subDomain: "Counting",
              band: "Pre-K to 2",
              reason: "expired",
              decidedBy: "test",
              date: "2026-01-01",
              reviewBy: "2026-11-02",
            },
          ],
          patterns: [],
        },
      },
      /FAIL EXCEPTIONS coverage-exceptions: rows\[0\]\.reviewBy is earlier than 2026-11-03/,
    );
  });

  it("rejects a pattern without a native path", () => {
    assertFailure({ patternOverrides: { native: [] } }, /FAIL R2 TEST: native paths must be a non-empty list/);
  });

  it("rejects a claimed band without a matching exemplar scene", () => {
    assertFailure({ scenes: [] }, /FAIL R4 TEST: no content-pack scene matches exemplar skill and band prek2/);
  });

  it("rejects a missing deterministic answer test", () => {
    assertFailure(
      { scoringTest: false },
      /FAIL R5 TEST: no existing registered test exercises deterministic scoring/,
    );
  });

  it("rejects a missing accessibility test", () => {
    assertFailure(
      { accessibilityTest: false },
      /FAIL R6 TEST: no existing registered test asserts accessibility semantics/,
    );
  });
});
