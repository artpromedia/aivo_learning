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
    //
    // Measure EVERYTHING after the first (sign-in) runFlow block, not just the
    // slice up to the next runFlow: a real journey may open with a conditional
    // `runFlow: when:` guard right after sign-in (e.g. pick a learner when the
    // accreted staging roster forces an explicit choice), and splitting on
    // every runFlow would score only the empty gap before that guard and
    // misread a multi-screen journey as a login check. Slicing from the FIRST
    // runFlow's end keeps the whole body — nested guard taps included — so the
    // depth signal is honest for guarded and unguarded flows alike.
    const journeys = roleFlows.filter((f) => {
      const signIn = /runFlow:[\s\S]*?\n\n/.exec(f.body);
      const afterSignIn = signIn ? f.body.slice(signIn.index + signIn[0].length) : f.body;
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
  // Precondition steps may be conditional (the canonical caregiver's accreting
  // grant list makes the home ask for a learner pick — nightly 34434510318),
  // but the boundary assertions themselves must sit OUTSIDE every `when:`
  // block: a skipped precondition fails the flow at the boundary, a skipped
  // boundary passes it vacuously.
  const conditionalBlocks = /- runFlow:\n\s+when:[\s\S]*?(?=\n- |\n#|$)/g;
  const conditional = [...restricted.body.matchAll(conditionalBlocks)].map((m) => m[0]).join("\n");
  const unconditional = restricted.body.replace(conditionalBlocks, "");
  assert.match(unconditional, /assertNotVisible/, "the boundary flow must assert data is ABSENT, not merely that a notice appears");
  assert.match(unconditional, /Not shared/, "the restricted state must be asserted unconditionally");
  assert.ok(!/assertNotVisible|Not shared/.test(conditional), "the boundary assertions must not be conditionally skipped");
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

// ---------------------------------------------------------------------------
// Stable-selector coverage (design spec §6/§7; directive Phase 1/4).
//
// The flows now interact through testIDs. Two silent failure modes exist:
// a flow references an id no component renders (hangs on a device 25 minutes
// after CI went green), or a flow needs a MAESTRO_* fixture the workflow
// never passes (fails with a misleading on-screen symptom). Both are pinned
// here, at unit-test speed, against the REAL sources of truth: the app
// source for ids, the workflow env blocks for fixtures.
// ---------------------------------------------------------------------------

const APP_SRC_DIRS = [
  fileURLToPath(new URL("../../src/", import.meta.url)),
  fileURLToPath(new URL("../../", import.meta.url)), // App.tsx lives at the app root
];
const STUDIO_NATIVE_SRC = fileURLToPath(new URL("../../../../packages/studio-slices/src/native/", import.meta.url));
const HELPERS = fileURLToPath(new URL("../../.maestro/helpers/", import.meta.url));

function appSource(): string {
  let out = "";
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (["node_modules", "__tests__", ".maestro", "android", "ios", "dist"].includes(entry.name)) continue;
        walk(join(dir, entry.name));
      } else if (/\.(tsx|ts)$/.test(entry.name)) {
        out += readFileSync(join(dir, entry.name), "utf8");
      }
    }
  };
  // App root: only App.tsx (walking the whole root would re-read src/).
  walk(APP_SRC_DIRS[0]);
  out += readFileSync(join(APP_SRC_DIRS[1], "App.tsx"), "utf8");
  // The app renders studio-slices' native components through a relative
  // import (lessonShellGeneratedActivity.tsx), so their testIDs ship in it.
  walk(STUDIO_NATIVE_SRC);
  return out;
}

function expandIdSelector(selector: string): string[] {
  const group = /\(([^()]*)\)/.exec(selector);
  if (!group) {
    assert.ok(!/[()]/.test(selector), `unbalanced selector group: ${selector}`);
    return selector.split("|");
  }
  const prefix = selector.slice(0, group.index);
  const suffix = selector.slice(group.index + group[0].length);
  return [...new Set(group[1].split("|").flatMap((branch) => expandIdSelector(`${prefix}${branch}${suffix}`)))];
}

test("Maestro selector coverage expands every grouped alternative without discarding unknown IDs", () => {
  assert.deepEqual(expandIdSelector("(lesson-next|feedback-(ok|support|accepted|retry))"), [
    "lesson-next", "feedback-ok", "feedback-support", "feedback-accepted", "feedback-retry",
  ]);
  assert.deepEqual(expandIdSelector("attempt-sync-(saved|verified)"), ["attempt-sync-saved", "attempt-sync-verified"]);
  assert.deepEqual(expandIdSelector("lesson-(choice-1|scene-attest)"), ["lesson-choice-1", "lesson-scene-attest"]);
  assert.deepEqual(expandIdSelector("(lesson-next|missing-(control|action))"), [
    "lesson-next", "missing-control", "missing-action",
  ]);
  assert.deepEqual(expandIdSelector("auth-pin-key-${PIN_D1}"), ["auth-pin-key-${PIN_D1}"]);
  assert.throws(() => expandIdSelector("feedback-(ok|accepted"), /unbalanced selector group/);
});

function maestroIdSelectors(): Map<string, string[]> {
  const ids = new Map<string, string[]>();
  const dirs = [FLOWS, HELPERS];
  for (const dir of dirs) {
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".yaml"))) {
      const src = readFileSync(join(dir, file), "utf8");
      for (const match of src.matchAll(/^\s*(?:-\s*)?id:\s*(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s#]+))/gm)) {
        const selector = match[1] ?? match[2] ?? match[3];
        for (const id of expandIdSelector(selector)) {
          if (!ids.has(id)) ids.set(id, []);
          ids.get(id)!.push(`${file}`);
        }
      }
    }
  }
  return ids;
}

test("every id selector a flow uses exists as a testID in the app source", () => {
  const src = appSource();

  /** Does the app render this concrete id — as a literal testID, or via a
   *  template whose static prefix matches (testID={`auth-mode-${…`)? */
  const rendered = (id: string): boolean => {
    if (src.includes(`"${id}"`) || src.includes(`\`${id}\``)) return true;
    // Try progressively shorter dash-prefixes as template stems.
    const parts = id.split("-");
    for (let i = parts.length - 1; i >= 1; i--) {
      const stem = parts.slice(0, i).join("-");
      if (src.includes(`\`${stem}-\${`)) return true;
    }
    // Composed wildcard (band-adjuster-.*-increment): a literal testID with
    // the prefix is passed to a component that renders `${testID}-suffix`.
    const composed = /^([a-z0-9-]+-)\.\*(-[a-z0-9-]+)$/.exec(id);
    if (composed) {
      const [, prefix, suffix] = composed;
      const literal = new RegExp(`testID="${prefix}[a-z0-9-]+"`).test(src);
      if (literal && src.includes(`\${testID}${suffix}\``)) return true;
    }
    return false;
  };

  /** Every literal a yaml env block binds to VAR (e.g. ROLE_ID: "auth-role-parent"). */
  const envBindings = (name: string): string[] => {
    const out: string[] = [];
    for (const dir of [FLOWS, HELPERS]) {
      for (const file of readdirSync(dir).filter((f) => f.endsWith(".yaml"))) {
        const yaml = readFileSync(join(dir, file), "utf8");
        for (const m of yaml.matchAll(new RegExp(`${name}:\\s*"([^"]+)"`, "g"))) out.push(m[1]);
      }
    }
    return out;
  };

  const missing: string[] = [];
  for (const [id, files] of maestroIdSelectors()) {
    if (/^\$\{[A-Z0-9_]+\}$/.test(id)) {
      // A pure-placeholder id (tapOn: id: ${ROLE_ID}) is legal only when
      // every value any caller binds to it is itself a rendered id.
      const name = id.slice(2, -1);
      const bindings = envBindings(name);
      if (bindings.length === 0) {
        missing.push(`${id} (no env binding found) ← ${files.join(", ")}`);
      } else {
        for (const b of bindings) if (!rendered(b)) missing.push(`${id} → ${b} ← ${files.join(", ")}`);
      }
      continue;
    }
    if (id.includes("${")) {
      // Seed-templated id (auth-pin-key-${…}): the static prefix must exist
      // as a template testID stem — the concrete value is seed data.
      const stem = id.slice(0, id.indexOf("${"));
      if (!src.includes(`\`${stem}\${`)) {
        missing.push(`${id} (template; expected \`${stem}\${…}\` testID) ← ${files.join(", ")}`);
      }
      continue;
    }
    if (!rendered(id)) missing.push(`${id} ← ${files.join(", ")}`);
  }
  assert.deepEqual(missing, [], `flows reference testIDs the app never renders:\n  ${missing.join("\n  ")}`);
});

test("every MAESTRO_* fixture the flows need is passed by the E2E workflow", () => {
  const workflow = readFileSync(
    fileURLToPath(new URL("../../../../.github/workflows/mobile-e2e.yml", import.meta.url)),
    "utf8",
  );
  const needed = new Set<string>();
  const collect = (dir: string) => {
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".yaml"))) {
      const src = readFileSync(join(dir, file), "utf8");
      for (const m of src.matchAll(/\$\{(MAESTRO_[A-Z0-9_]+)\}/g)) needed.add(m[1]);
    }
  };
  collect(FLOWS);
  collect(HELPERS);
  // A fixture is "provided" when the workflow either declares it as an env
  // key (`NAME:`) or exports it into the ambient job env via a GITHUB_ENV
  // write (`echo "NAME=...`). The PIN DIGITS are the deliberate exception
  // (security response P0, run 33433327407): GITHUB_ENV values are echoed
  // into every later step's env log header, where one-character digits can
  // never be masked — so D1..D4 exist ONLY inside the secure wrapper's child
  // process. They count as provided exactly when the workflow declares the
  // single MAESTRO_LEARNER_PIN secret AND routes Maestro through the wrapper
  // that derives them in memory.
  const pinDigitProvided =
    workflow.includes("MAESTRO_LEARNER_PIN: ${{ secrets.MAESTRO_LEARNER_PIN }}") &&
    workflow.includes("run-maestro-with-secure-pin.mjs");
  const provided = (v: string) =>
    /^MAESTRO_LEARNER_PIN_D[1-4]$/.test(v)
      ? pinDigitProvided
      : workflow.includes(`${v}:`) || workflow.includes(`echo "${v}=`);
  const missing = [...needed].filter((v) => !provided(v)).sort();
  assert.deepEqual(missing, [],
    `flows read fixtures the workflow never provides: ${missing.join(", ")} — add them to mobile-e2e.yml (an env block, or a GITHUB_ENV derive/adopt step) AND the seed-preflight validation`);
});
