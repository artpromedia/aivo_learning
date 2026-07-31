import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * E2E coverage floor.
 *
 * The Maestro suite used to stop at the login assertion for teacher, therapist
 * and caregiver: three release-critical roles whose only proof was "the
 * password worked". A teacher whose roster, IEP queue and gradebook all failed
 * to load passed that suite. So did a caregiver whose permission gate had
 * stopped enforcing anything.
 *
 * This test is the floor, not the coverage itself — it asserts that each role
 * has a flow that goes somewhere past sign-in, so the suite cannot silently
 * regress to login-only again. The flows themselves are what actually test the
 * journeys.
 */

const FLOWS = fileURLToPath(new URL("../../.maestro/flows/", import.meta.url));

interface Flow {
  file: string;
  source: string;
  tags: string[];
  /** Commands after the front matter — where the actual journey lives. */
  body: string;
}

const flows: Flow[] = readdirSync(FLOWS)
  .filter((f) => f.endsWith(".yaml"))
  .map((file) => {
    // Normalize CRLF so the line-anchored regexes below work on Windows checkouts.
    const source = readFileSync(join(FLOWS, file), "utf8").replace(/\r\n/g, "\n");
    const [front = "", ...rest] = source.split(/^---$/m);
    const tagBlock = /tags:\s*\n((?:\s*-\s*\S+\n)+)/.exec(front)?.[1] ?? "";
    return {
      file,
      source,
      tags: [...tagBlock.matchAll(/-\s*(\S+)/g)].map((m) => m[1]),
      body: rest.join("---"),
    };
  });

const ROLES = ["parent", "teacher", "therapist", "caregiver", "learner"] as const;

test("every flow declares an appId and a name", () => {
  for (const flow of flows) {
    assert.match(flow.source, /^appId:\s*\S+/m, `${flow.file} must declare appId`);
    assert.match(flow.source, /^name:\s*\S+/m, `${flow.file} must declare a name`);
  }
});

for (const role of ROLES) {
  test(`${role} has a journey flow that continues past sign-in`, () => {
    const roleFlows = flows.filter((f) => f.tags.includes(role));
    assert.ok(roleFlows.length > 0, `no Maestro flow is tagged "${role}"`);

    // A flow "goes past login" when it acts on the app AFTER the sign-in
    // subflow: at least one tap/scroll of its own, plus an assertion. A flow
    // whose only commands are runFlow + one wait is a login check.
    const journeys = roleFlows.filter((f) => {
      const afterSignIn = f.body.split(/runFlow:[\s\S]*?\n\n/)[1] ?? f.body;
      const interactions = (afterSignIn.match(/^\s*-\s*(tapOn|scrollUntilVisible|inputText|back|launchApp):/gm) ?? []).length;
      const assertions = (afterSignIn.match(/^\s*-?\s*(assertVisible|assertNotVisible|extendedWaitUntil):/gm) ?? []).length;
      return interactions >= 2 && assertions >= 2;
    });

    assert.ok(
      journeys.length > 0,
      `"${role}" has only login-depth flows (${roleFlows.map((f) => f.file).join(", ")}). ` +
        "A release-critical role needs a flow that reaches its real destinations.",
    );
  });
}

test("the multi-learner and hardware-back regressions have E2E flows", () => {
  // Both are fixes whose failure mode is invisible in a unit test run: one
  // showed the wrong child's data under the right child's name, the other made
  // Android's back button close the app from any depth.
  const names = flows.map((f) => f.file);
  assert.ok(names.includes("parent-learner-switch.yaml"), "multi-learner isolation needs an E2E flow");
  assert.ok(names.includes("android-back-navigation.yaml"), "hardware back needs an E2E flow");
});

test("the caregiver permission boundary is tested separately from the happy path", () => {
  // Folding the restricted-section check into the journey flow behind a skip
  // condition would let it pass vacuously on a seed that grants everything —
  // which is exactly the failure the check exists to catch.
  const restricted = flows.find((f) => f.file === "caregiver-restricted-section.yaml");
  assert.ok(restricted, "caregiver-restricted-section.yaml must exist");
  assert.match(restricted.body, /assertNotVisible/, "the boundary flow must assert data is ABSENT, not merely that a notice appears");
  assert.ok(!/when:\s*\n\s*(not)?[vV]isible/.test(restricted.body), "the boundary flow must not be conditionally skipped");
});

test("no flow hardcodes a credential", () => {
  // Credentials come from MAESTRO_* env placeholders. A literal here would be
  // committed to the repo and shipped in the test artifacts.
  for (const flow of flows) {
    const emails = [...flow.source.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)].map((m) => m[0]);
    for (const email of emails) {
      // Placeholder examples inside comments are fine; real assignments are not.
      const assigned = new RegExp(String.raw`(EMAIL|PASSWORD)\s*:\s*["']?${email.replace(/[.+]/g, "\\$&")}`);
      assert.ok(!assigned.test(flow.source), `${flow.file} hardcodes a credential (${email})`);
    }
    assert.ok(
      !/PASSWORD:\s*["']?[^$\s"']/.test(flow.source),
      `${flow.file} must pass PASSWORD via a \${MAESTRO_*} placeholder`,
    );
  }
});
