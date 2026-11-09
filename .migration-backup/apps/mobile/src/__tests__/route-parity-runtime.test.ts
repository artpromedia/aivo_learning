import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GLOBAL_ROUTE_PARITY,
  MOBILE_PARITY_ROLE_ORDER,
  WEB_TO_MOBILE_ROUTE_PARITY,
  isValidRouteIntent,
  resolveDeepRoute,
  routeIntentKey,
} from "../routeParity.ts";
import { DESTINATION_CONTRACTS, destinationContract } from "../navigation/destinationContracts.ts";

/**
 * Runtime route-parity (ADR 0021): every route DECLARED in the parity tables
 * must actually resolve through the deep-link router the app ships — for both
 * the bare form ("learners/abc") and the role-prefixed web form
 * ("/parent/learners/abc") — and the resolution must carry EVERY named
 * parameter, the query, the fragment, the declared subview/mode, and a valid
 * full RouteIntent. A parity row that stops resolving (or starts dropping
 * context) fails CI instead of being a static, audit-only claim.
 */
function substituteParams(pattern: string): string[] {
  if (pattern === "") return [];
  return pattern.split("/").map((part) =>
    part.startsWith("[") && part.endsWith("]") ? `test-${part.slice(1, -1)}` : part,
  );
}

function paramNames(pattern: string): string[] {
  if (pattern === "") return [];
  return pattern
    .split("/")
    .filter((p) => p.startsWith("[") && p.endsWith("]"))
    .map((p) => p.slice(1, -1));
}

for (const role of MOBILE_PARITY_ROLE_ORDER) {
  const table = WEB_TO_MOBILE_ROUTE_PARITY[role];
  for (const [pattern, entry] of Object.entries(table)) {
    test(`[${role}] "${pattern || "(root)"}" resolves to screen "${entry.mobileScreen}" with full context`, () => {
      const segments = substituteParams(pattern);
      const query = { utm: "x", ...(entry.queryKeys ? Object.fromEntries(entry.queryKeys.map((k) => [k, `q-${k}`])) : {}) };
      const fragment = "frag-check";

      // Bare path (as carried in push payloads and same-role links).
      const bare = resolveDeepRoute(role, segments, { query, fragment, source: "push" });
      assert.ok(bare && bare.status === "match", `bare path ${JSON.stringify(segments)} did not match for ${role}`);
      assert.equal(bare.intent.screen, entry.mobileScreen);

      // Role-prefixed web form (as produced by web URLs / emails).
      const prefixed = resolveDeepRoute(role, [role, ...segments], { query, fragment, source: "universal_link" });
      assert.ok(prefixed && prefixed.status === "match", `role-prefixed path did not match for ${role}/${pattern}`);
      const intent = prefixed.intent;
      assert.equal(intent.screen, entry.mobileScreen);

      // EVERY named parameter is captured — assignmentId, quizId ("id"),
      // slug, learnerId, tutorId, token … nothing is dropped or renamed.
      for (const name of paramNames(pattern)) {
        assert.equal(intent.params[name], `test-${name}`, `param [${name}] lost on ${role}/${pattern}`);
      }
      // Query and fragment survive verbatim; declared keys are present.
      assert.equal(intent.fragment, fragment);
      assert.equal(intent.query.utm, "x");
      for (const key of entry.queryKeys ?? []) {
        assert.equal(intent.query[key], `q-${key}`, `query key ?${key} lost on ${role}/${pattern}`);
      }
      // Declared subview/mode derivation is honored.
      if (entry.subview) assert.equal(intent.subview, entry.subview);
      if (entry.mode) assert.equal(intent.mode, entry.mode);
      // The learner context anchor rides params.learnerId.
      if (paramNames(pattern).includes("learnerId")) {
        assert.equal(intent.learnerContext, "test-learnerId");
      }
      // Source + receipt time + canonical path travel with the intent, and
      // the whole intent passes the persistence validator (navState v2).
      assert.equal(intent.source, "universal_link");
      assert.ok(intent.receivedAt.length > 0);
      assert.ok(intent.canonicalPath.startsWith("/"), "canonicalPath must be web-shaped");
      assert.ok(isValidRouteIntent(intent), `intent for ${role}/${pattern} fails structural validation`);
    });
  }
}

// ---------------------------------------------------------------------------
// Global (non-role-prefixed) routes — /quiz/[id], accept-invite, reset-password…
// ---------------------------------------------------------------------------

for (const [pattern, roleMap] of Object.entries(GLOBAL_ROUTE_PARITY)) {
  for (const role of MOBILE_PARITY_ROLE_ORDER) {
    const entry = roleMap[role];
    if (entry) {
      test(`[global] ${role} resolves "${pattern}" to "${entry.mobileScreen}" with params`, () => {
        const segments = substituteParams(pattern);
        const r = resolveDeepRoute(role, segments, { source: "universal_link" });
        assert.ok(r && r.status === "match", `global ${pattern} did not match for ${role}`);
        assert.equal(r.intent.screen, entry.mobileScreen);
        for (const name of paramNames(pattern)) {
          assert.equal(r.intent.params[name], `test-${name}`, `global param [${name}] lost`);
        }
      });
    } else {
      test(`[global] ${role} gets a wrong-role recovery for "${pattern}" (fail-closed)`, () => {
        const r = resolveDeepRoute(role, substituteParams(pattern));
        assert.ok(r, "global route must never resolve to null");
        assert.equal(r!.status, "wrong_role", `${role} must not open ${pattern}`);
        assert.equal(r!.intent.screen, "link-recovery");
      });
    }
  }
}

test("quiz A and quiz B are distinct navigation identities", () => {
  const a = resolveDeepRoute("learner", ["quiz", "quiz-a"]);
  const b = resolveDeepRoute("learner", ["quiz", "quiz-b"]);
  assert.ok(a?.status === "match" && b?.status === "match");
  assert.notEqual(routeIntentKey(a.intent), routeIntentKey(b.intent));
});

test("same record with a different subview/query is a distinct identity", () => {
  const overview = resolveDeepRoute("parent", ["learners", "l-1"]);
  const curriculum = resolveDeepRoute("parent", ["learners", "l-1", "curriculum"]);
  const tabA = resolveDeepRoute("parent", ["settings"], { query: { tab: "billing" } });
  const tabB = resolveDeepRoute("parent", ["settings"], { query: { tab: "team" } });
  assert.ok(overview?.status === "match" && curriculum?.status === "match");
  assert.notEqual(routeIntentKey(overview.intent), routeIntentKey(curriculum.intent));
  assert.ok(tabA?.status === "match" && tabB?.status === "match");
  assert.notEqual(routeIntentKey(tabA.intent), routeIntentKey(tabB.intent));
});

test("cross-role links end in wrong-role recovery, never another role's screen", () => {
  for (const role of MOBILE_PARITY_ROLE_ORDER) {
    for (const other of MOBILE_PARITY_ROLE_ORDER) {
      if (other === role) continue;
      const r = resolveDeepRoute(role, [other, "settings"]);
      assert.ok(r, "cross-role link must not be silently dropped");
      assert.equal(r!.status, "wrong_role", `${role} must not navigate a link addressed to ${other}`);
      assert.equal(r!.intent.screen, "link-recovery");
      assert.equal(r!.intent.role, other);
    }
  }
});

test("unknown first-party paths end in the unsupported (web handoff) recovery", () => {
  const r = resolveDeepRoute("parent", ["definitely", "not", "a", "route"]);
  assert.ok(r);
  assert.equal(r!.status, "unsupported");
  assert.equal(r!.intent.screen, "link-recovery");
  assert.equal(resolveDeepRoute("bogus-role", ["home"]), null);
});

// ---------------------------------------------------------------------------
// Destination consumption (phase 3): a route may not be "covered" by mapping
// to a component that ignores its required parameters.
// ---------------------------------------------------------------------------

test("every declared route's params/query/subview are consumed by its destination contract", () => {
  const allEntries: { where: string; pattern: string; entry: (typeof WEB_TO_MOBILE_ROUTE_PARITY)["learner"][string] }[] = [];
  for (const role of MOBILE_PARITY_ROLE_ORDER) {
    for (const [pattern, entry] of Object.entries(WEB_TO_MOBILE_ROUTE_PARITY[role])) {
      allEntries.push({ where: `${role}/${pattern}`, pattern, entry });
    }
  }
  for (const [pattern, roleMap] of Object.entries(GLOBAL_ROUTE_PARITY)) {
    for (const [role, entry] of Object.entries(roleMap)) {
      allEntries.push({ where: `global(${role})/${pattern}`, pattern, entry: entry! });
    }
  }
  for (const { where, pattern, entry } of allEntries) {
    const params = paramNames(pattern);
    const needsContract = params.length > 0 || (entry.queryKeys?.length ?? 0) > 0 || entry.subview || entry.mode;
    if (!needsContract) continue;
    const contract = destinationContract(entry.component);
    assert.ok(contract, `${where} declares context but "${entry.component}" has no destination contract`);
    for (const p of params) {
      assert.ok(contract!.consumes.includes(p), `${where}: [${p}] is not consumed by ${entry.component}`);
    }
    for (const q of entry.queryKeys ?? []) {
      assert.ok(contract!.optionalQuery.includes(q), `${where}: ?${q} is not consumed by ${entry.component}`);
    }
    if (entry.subview) {
      assert.ok(contract!.subviews.includes(entry.subview), `${where}: subview "${entry.subview}" not honored by ${entry.component}`);
    }
    for (const f of entry.fragments ?? []) {
      assert.ok(contract!.fragments.includes(f), `${where}: fragment "#${f}" not declared by ${entry.component}`);
    }
  }
});

test("destination contracts' consumption evidence appears in the component source", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const { join, dirname } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const here = dirname(fileURLToPath(import.meta.url));
  const screensDir = join(here, "..", "screens");
  const componentsDir = join(here, "..", "components");
  const files = new Map<string, string>();
  for (const dir of [screensDir, componentsDir]) {
    for (const f of readdirSync(dir)) {
      if (f.endsWith(".tsx") || f.endsWith(".ts")) files.set(f.replace(/\.(tsx|ts)$/, ""), readFileSync(join(dir, f), "utf8"));
    }
  }
  for (const contract of DESTINATION_CONTRACTS) {
    const src = files.get(contract.component);
    if (!src) continue; // shared/aliased components are audited by the strict script
    for (const evidence of contract.evidence) {
      assert.ok(
        src.includes(evidence),
        `${contract.component}: expected consumption evidence "${evidence}" in its source`,
      );
    }
  }
});
