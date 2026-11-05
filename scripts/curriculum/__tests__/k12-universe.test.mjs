import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { validateUniverse } from "../k12-universe-validate.mjs";

/** Minimal fixture world: one subject, one sub-domain spanning K-1. */
function fixture({ entries, gaps = [], cellsMissingReason = [], exclusions }) {
  const dir = mkdtempSync(join(tmpdir(), "k12-universe-"));
  mkdirSync(join(dir, "sources"), { recursive: true });
  const vocabPath = join(dir, "sources/subdomains.json");
  writeFileSync(vocabPath, JSON.stringify({
    kind: "aivo.k12-subdomain-vocabulary/1",
    subjects: {
      math: {
        subDomains: [{ id: "counting", label: "Counting", grades: ["K", "1"], frameworks: [] }],
      },
    },
  }));
  writeFileSync(join(dir, "math.json"), JSON.stringify({
    kind: "aivo.k12-universe/1",
    subject: "math",
    entries,
    gaps,
    cellsMissingReason,
  }));
  const proposedPath = join(dir, "exclusions.proposed.json");
  writeFileSync(proposedPath, JSON.stringify(
    exclusions ?? { kind: "aivo.k12-exclusions-proposed/1", exclusions: [] },
  ));
  return {
    universeDir: dir,
    vocabPath,
    proposedPath,
    approvedPath: join(dir, "exclusions.approved.json"),
  };
}

const goodEntry = {
  id: "u.math.aivo.counting.k.count-to-5",
  subject: "math",
  subDomain: "counting",
  grade: "K",
  source: { aivoScope: true },
  descriptor: "Count up to 5 objects by touching each one once.",
  flags: [],
};

test("a valid universe passes", () => {
  const paths = fixture({
    entries: [goodEntry],
    gaps: [{ subDomain: "counting", grade: "1", reason: "covered by framework retrieval later" }],
  });
  const { problems, totalEntries } = validateUniverse(paths, ["math"]);
  assert.deepEqual(problems, []);
  assert.equal(totalEntries, 1);
});

test("a cell with zero entries and no reason fails", () => {
  const paths = fixture({
    entries: [goodEntry],
    cellsMissingReason: [{ subDomain: "counting", grade: "1" }],
  });
  const { problems } = validateUniverse(paths, ["math"]);
  assert.ok(problems.some((p) => p.includes("zero entries and NO reason")), problems.join("; "));
});

test("an unknown sub-domain and an out-of-span grade fail", () => {
  const paths = fixture({
    entries: [
      { ...goodEntry, id: "u.math.aivo.ghost.k.x", subDomain: "ghost" },
      { ...goodEntry, id: "u.math.aivo.counting.7.x", grade: "7" },
    ],
  });
  const { problems } = validateUniverse(paths, ["math"]);
  assert.ok(problems.some((p) => p.includes("unknown subDomain ghost")));
  assert.ok(problems.some((p) => p.includes("grade 7 outside span")));
});

test("placeholder descriptors and silent empty descriptors fail", () => {
  const paths = fixture({
    entries: [
      { ...goodEntry, id: "u.math.aivo.counting.k.a", descriptor: "TODO write this" },
      { ...goodEntry, id: "u.math.aivo.counting.k.b", descriptor: "", flags: [] },
      { ...goodEntry, id: "u.math.aivo.counting.k.c", descriptor: "Count forks.", flags: ["descriptor_pending"] },
    ],
  });
  const { problems } = validateUniverse(paths, ["math"]);
  assert.ok(problems.some((p) => p.includes("placeholder text in descriptor")));
  assert.ok(problems.some((p) => p.includes("empty descriptor without descriptor_pending")));
  assert.ok(problems.some((p) => p.includes("has a descriptor but still flagged")));
});

test("duplicate ids and two-faced sources fail", () => {
  const paths = fixture({
    entries: [
      goodEntry,
      { ...goodEntry },
      { ...goodEntry, id: "u.math.aivo.counting.k.z", source: { aivoScope: true, framework: "X", code: "1" } },
    ],
  });
  const { problems } = validateUniverse(paths, ["math"]);
  assert.ok(problems.some((p) => p.includes("duplicate id")));
  assert.ok(problems.some((p) => p.includes("exactly one of framework+code or aivoScope")));
});

test("an exclusion prefix that matches nothing fails; a matching one passes", () => {
  const bad = fixture({
    entries: [goodEntry],
    exclusions: {
      exclusions: [{ prefixes: ["u.math.aivo.calculus."], reason: "owner decision pending" }],
    },
  });
  assert.ok(validateUniverse(bad, ["math"]).problems.some((p) => p.includes("matches no universe entry")));

  const good = fixture({
    entries: [goodEntry],
    exclusions: {
      exclusions: [{ prefixes: ["u.math.aivo.counting."], reason: "owner decision pending" }],
    },
  });
  assert.deepEqual(validateUniverse(good, ["math"]).problems, []);
});

test("an exclusion without a reason fails", () => {
  const paths = fixture({
    entries: [goodEntry],
    exclusions: { exclusions: [{ prefixes: ["u.math.aivo.counting."], reason: " " }] },
  });
  assert.ok(validateUniverse(paths, ["math"]).problems.some((p) => p.includes("exclusion without a reason")));
});
