/**
 * CC12 follow-up: FIXTURE_HOMEWORK_HELP_SAFETY_REPLY carries the shared
 * safety screen's English distress reply verbatim. This package does not
 * depend on `@aivo/aivo-intelligence-contracts`, so the test reads the
 * generated lexicon file that the screen publishes for other languages.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FIXTURE_HOMEWORK_HELP_SAFETY_REPLY } from "../payloads.ts";

const lexiconPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../aivo-intelligence-contracts/fixtures/learner-safety-lexicon.json",
);

test("the homework safety fixture is the shared screen's English distress reply", () => {
  const lexicon = JSON.parse(readFileSync(lexiconPath, "utf8")) as {
    routeVersion: string;
    replies: Record<string, Record<string, string>>;
  };
  assert.equal(lexicon.routeVersion, "learner-safety-route/2");
  assert.equal(FIXTURE_HOMEWORK_HELP_SAFETY_REPLY.response, lexicon.replies.en!.distress);
});
