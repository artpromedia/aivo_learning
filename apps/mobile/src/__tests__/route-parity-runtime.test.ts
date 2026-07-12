import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MOBILE_PARITY_ROLE_ORDER,
  WEB_TO_MOBILE_ROUTE_PARITY,
  resolveDeepRoute,
} from "../routeParity.ts";

/**
 * Runtime route-parity: every route DECLARED in the parity table must actually
 * resolve through the deep-link router the app ships — for both the bare form
 * ("learners/abc") and the role-prefixed web form ("/parent/learners/abc").
 * This closes the audit's PAR-07 gap ("routeParity.ts is not implemented at
 * runtime"): a parity row that stops resolving now fails CI instead of being
 * a static, audit-only claim.
 */
function substituteParams(pattern: string): string[] {
  if (pattern === "") return [];
  return pattern.split("/").map((part) =>
    part.startsWith("[") && part.endsWith("]") ? `test-${part.slice(1, -1)}` : part,
  );
}

for (const role of MOBILE_PARITY_ROLE_ORDER) {
  const table = WEB_TO_MOBILE_ROUTE_PARITY[role];
  for (const [pattern, entry] of Object.entries(table)) {
    test(`[${role}] "${pattern || "(root)"}" resolves to screen "${entry.mobileScreen}" at runtime`, () => {
      const segments = substituteParams(pattern);

      // Bare path (as carried in push payloads and same-role links).
      const bare = resolveDeepRoute(role, segments);
      assert.ok(bare, `bare path ${JSON.stringify(segments)} did not resolve for ${role}`);
      assert.equal(bare.screen, entry.mobileScreen);

      // Role-prefixed web form (as produced by web URLs / emails).
      const prefixed = resolveDeepRoute(role, [role, ...segments]);
      assert.ok(prefixed, `role-prefixed path did not resolve for ${role}/${pattern}`);
      assert.equal(prefixed.screen, entry.mobileScreen);

      // Param capture: a [learnerId] pattern must surface the learner id so
      // the shell can open the right detail record, and stage/[tutorId] must
      // surface the tutor slug.
      if (pattern.includes("[learnerId]")) {
        assert.equal(prefixed.learnerId, "test-learnerId");
      }
      if (pattern.includes("[tutorId]")) {
        assert.equal(prefixed.stageTutor, "test-tutorId");
      }
    });
  }
}

test("cross-role links never resolve (wrong-account handling)", () => {
  for (const role of MOBILE_PARITY_ROLE_ORDER) {
    for (const other of MOBILE_PARITY_ROLE_ORDER) {
      if (other === role) continue;
      // A link explicitly addressed to `other` must be dropped for `role`,
      // whatever the rest of the path is.
      assert.equal(
        resolveDeepRoute(role, [other, "settings"]),
        null,
        `${role} must not navigate a link addressed to ${other}`,
      );
    }
  }
});
