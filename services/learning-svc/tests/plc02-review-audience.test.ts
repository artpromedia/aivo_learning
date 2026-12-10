import assert from "node:assert/strict";
import { test } from "node:test";
import { learnerRegisterForBirthDate, servedReviewAgeBand, studioAudienceBand } from "../src/services/learner-audience.js";
import { computeRedteamReviewBasis } from "../src/services/redteam-review-agent.js";

const asOf = new Date("2026-06-30T23:59:59Z");
const audience = (dob: string | null) => studioAudienceBand(learnerRegisterForBirthDate(dob, asOf));

function basis(band: string, gradeTarget = "2", deliveryLevel = "2", locale = "en", accommodationTokens: string[] = []) {
  return computeRedteamReviewBasis({
    reviewerModelId: "reviewer", reviewerRevision: "1", gradeTarget, deliveryLevel, locale,
    ageBand: servedReviewAgeBand(gradeTarget, band), accommodationTokens,
  });
}

test("Studio reviews use the planner's register across different subjects and reading levels", () => {
  const middle = audience("2016-05-01");
  const teen = audience("2011-05-01");
  assert.equal(servedReviewAgeBand("3", middle), middle);
  assert.equal(servedReviewAgeBand("5", middle), middle);
  assert.equal(servedReviewAgeBand("2", teen), teen);
  assert.equal(servedReviewAgeBand("10", teen), teen);
  assert.equal(servedReviewAgeBand("5", audience("2020-05-01")), studioAudienceBand("early"));
  assert.notEqual(basis(teen, "10", "2"), basis(teen, "2", "2"));
});

test("the same reserve can reuse its review, but a different audience, locale or AAC requirement cannot", () => {
  const teen = audience("2011-05-01");
  const sameRegister = audience("2012-05-01");
  const child = audience("2016-05-01");
  assert.equal(basis(teen), basis(sameRegister));
  assert.notEqual(basis(teen), basis(child));
  assert.notEqual(basis(teen), basis(teen, "2", "2", "es"));
  assert.notEqual(basis(teen), basis(teen, "2", "2", "en", ["aac"]));
  assert.notEqual(basis(teen), basis(teen, "2", "1"));
});

test("an explicitly neutral Studio audience stays neutral and arbitrary labels never enter reviewer instructions", () => {
  assert.equal(servedReviewAgeBand("2", audience(null)), studioAudienceBand(null));
  assert.equal(servedReviewAgeBand("10", audience(null)), studioAudienceBand(null));
  assert.equal(servedReviewAgeBand("2", "unrecognized label"), servedReviewAgeBand("2"));
  assert.equal(servedReviewAgeBand("K"), "5-8");
  assert.equal(servedReviewAgeBand("5"), "8-11");
  assert.equal(servedReviewAgeBand("7"), "11-14");
  assert.equal(servedReviewAgeBand("10"), "14-18");
});
