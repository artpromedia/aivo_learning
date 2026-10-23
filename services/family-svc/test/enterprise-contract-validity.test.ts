/**
 * RT-07 — enterprise contract validity gating for collaboration limits.
 * Pure unit tests: limits read through a suspended / expired / not-yet-
 * started / past-grace contract must fail closed exactly like unprovisioned
 * ones, so collaboration eligibility respects contract status and dates at
 * read time while reconciliation catches up.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { enterpriseContractCurrentlyValid } from "../src/lib/collaboration-seats.js";

const now = new Date("2026-06-15T00:00:00Z");
const d = (s: string) => new Date(s);

test("active contract inside its window is valid", () => {
  assert.equal(
    enterpriseContractCurrentlyValid(
      { status: "active", startsAt: d("2026-01-01T00:00:00Z"), endsAt: d("2027-01-01T00:00:00Z"), graceEndsAt: null },
      now,
    ),
    true,
  );
});

test("open-ended active and pilot contracts are valid", () => {
  assert.equal(
    enterpriseContractCurrentlyValid({ status: "active", startsAt: null, endsAt: null, graceEndsAt: null }, now),
    true,
  );
  assert.equal(
    enterpriseContractCurrentlyValid({ status: "pilot", startsAt: null, endsAt: null, graceEndsAt: null }, now),
    true,
  );
});

test("suspended and expired contracts are invalid regardless of dates", () => {
  for (const status of ["suspended", "expired"]) {
    assert.equal(
      enterpriseContractCurrentlyValid(
        { status, startsAt: d("2026-01-01T00:00:00Z"), endsAt: d("2027-01-01T00:00:00Z"), graceEndsAt: null },
        now,
      ),
      false,
      status,
    );
  }
});

test("a contract that has not started yet is invalid", () => {
  assert.equal(
    enterpriseContractCurrentlyValid(
      { status: "active", startsAt: d("2026-09-01T00:00:00Z"), endsAt: null, graceEndsAt: null },
      now,
    ),
    false,
  );
});

test("past end date: only a live grace window keeps it valid", () => {
  const ended = { status: "active", startsAt: d("2026-01-01T00:00:00Z"), endsAt: d("2026-06-01T00:00:00Z") };
  assert.equal(enterpriseContractCurrentlyValid({ ...ended, graceEndsAt: null }, now), false);
  assert.equal(
    enterpriseContractCurrentlyValid({ ...ended, graceEndsAt: d("2026-07-01T00:00:00Z") }, now),
    true,
  );
  assert.equal(
    enterpriseContractCurrentlyValid({ ...ended, graceEndsAt: d("2026-06-10T00:00:00Z") }, now),
    false,
  );
});

test("grace status honors its own window; a missing contract is invalid", () => {
  assert.equal(
    enterpriseContractCurrentlyValid(
      { status: "grace", startsAt: null, endsAt: null, graceEndsAt: d("2026-07-01T00:00:00Z") },
      now,
    ),
    true,
  );
  assert.equal(
    enterpriseContractCurrentlyValid(
      { status: "grace", startsAt: null, endsAt: null, graceEndsAt: d("2026-06-01T00:00:00Z") },
      now,
    ),
    false,
  );
  assert.equal(enterpriseContractCurrentlyValid(null, now), false);
});
