// STU-08: the staging unified-Studio flag is a runtime value of the shared,
// promoted web image, never a build argument (see the guard's header).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RUNTIME_PUBLIC_FLAGS,
  checkRepo,
  dockerfileProblems,
  overlayValue,
  readerProblems,
  workflowProblems,
} from "../check-web-runtime-public-flags.mjs";

const FLAG = "NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO";

test("the committed repo keeps the flag a runtime value", () => {
  assert.deepEqual(checkRepo(), []);
  assert.ok(FLAG in RUNTIME_PUBLIC_FLAGS);
});

test("a Dockerfile ARG or ENV for the flag is refused", () => {
  assert.equal(dockerfileProblems(`ARG ${FLAG}\n`, FLAG).length, 1);
  assert.equal(dockerfileProblems(`ENV ${FLAG}=true\n`, FLAG).length, 1);
  assert.deepEqual(dockerfileProblems(`ARG GIT_COMMIT\n# ${FLAG} is runtime\n`, FLAG), []);
});

test("a workflow build-arg is refused, a comment is not", () => {
  const files = [
    ["a.yml", `build-args: |\n  ${FLAG}=true\n`],
    ["b.yml", `# never pass ${FLAG} here\n`],
  ];
  const problems = workflowProblems(files, FLAG);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^a\.yml:2 /);
});

test("a client reader outside the allow-list is refused and a server reader is required", () => {
  const server = ["page.tsx", `const on = process.env.${FLAG} === "true";`];
  const client = ["Widget.tsx", `"use client";\nconst on = process.env.${FLAG};`];
  assert.deepEqual(readerProblems([server], FLAG, []), []);
  assert.equal(readerProblems([server, client], FLAG, []).length, 1);
  assert.deepEqual(readerProblems([server, client], FLAG, ["Widget.tsx"]), []);
  assert.match(readerProblems([client], FLAG, ["Widget.tsx"])[0], /no server file/);
});

test("overlay values are read from JSON-patch and ConfigMap data forms", () => {
  assert.equal(overlayValue(`- { op: add, path: /data/${FLAG}, value: "true" }`, FLAG), "true");
  assert.equal(overlayValue(`data:\n  ${FLAG}: "false"\n`, FLAG), "false");
  assert.equal(overlayValue("data:\n  OTHER: x\n", FLAG), null);
});
