import assert from "node:assert/strict";
import { test } from "node:test";
import { selectSupersededRuns } from "../select-superseded-mobile-e2e-runs.mjs";

const RELEASE_SHA = "a".repeat(40);

function run(overrides = {}) {
  return {
    databaseId: 42,
    event: "schedule",
    displayTitle: "Mobile E2E — schedule",
    status: "in_progress",
    ...overrides,
  };
}

test("keeps a completed scheduled run", () => {
  assert.deepEqual(selectSupersededRuns([run({ status: "completed" })], RELEASE_SHA), []);
});

test("cancels scheduled runs in every active status", () => {
  const statuses = ["queued", "in_progress", "waiting", "pending", "requested"];
  const selected = selectSupersededRuns(
    statuses.map((status, databaseId) => run({ databaseId, status })),
    RELEASE_SHA,
  );
  assert.deepEqual(selected, [0, 1, 2, 3, 4]);
});

test("cancels active exact-release runs for a different full or seven-character SHA", () => {
  const differentFullSha = "b".repeat(40);
  const selected = selectSupersededRuns(
    [
      run({
        databaseId: 10,
        event: "workflow_dispatch",
        displayTitle: `Mobile E2E — exact-release lane: ${differentFullSha}`,
      }),
      run({
        databaseId: 11,
        event: "workflow_dispatch",
        displayTitle: `Mobile E2E — exact-release lane: ${differentFullSha.slice(0, 7)}`,
      }),
    ],
    RELEASE_SHA,
  );
  assert.deepEqual(selected, [10, 11]);
});

test("keeps active exact-release runs for the same full or seven-character SHA", () => {
  const selected = selectSupersededRuns(
    [
      run({
        databaseId: 10,
        event: "workflow_dispatch",
        displayTitle: `Mobile E2E — exact-release lane: ${RELEASE_SHA}`,
      }),
      run({
        databaseId: 11,
        event: "workflow_dispatch",
        displayTitle: `Mobile E2E — exact-release lane: ${RELEASE_SHA.slice(0, 7)}`,
      }),
    ],
    RELEASE_SHA,
  );
  assert.deepEqual(selected, []);
});

test("accepts a 40-character hexadecimal release SHA case-insensitively", () => {
  const selected = selectSupersededRuns(
    [
      run({
        event: "workflow_dispatch",
        displayTitle: `Mobile E2E — exact-release lane: ${RELEASE_SHA.slice(0, 7)}`,
      }),
    ],
    RELEASE_SHA.toUpperCase(),
  );
  assert.deepEqual(selected, []);
});

test("keeps active PR lanes, manual dispatches, and unparseable dispatch titles", () => {
  const selected = selectSupersededRuns(
    [
      run({ databaseId: 1, event: "pull_request", displayTitle: "Mobile E2E — PR lane: #12" }),
      run({ databaseId: 2, event: "workflow_dispatch", displayTitle: "Mobile E2E — workflow_dispatch" }),
      run({ databaseId: 3, event: "workflow_dispatch", displayTitle: "Mobile E2E — exact-release lane: not-a-sha" }),
    ],
    RELEASE_SHA,
  );
  assert.deepEqual(selected, []);
});

test("rejects a release SHA that is not exactly 40 hexadecimal characters", () => {
  assert.throws(() => selectSupersededRuns([], "not-a-sha"), /40-character hexadecimal SHA/);
  assert.throws(() => selectSupersededRuns([], "a".repeat(39)), /40-character hexadecimal SHA/);
});
