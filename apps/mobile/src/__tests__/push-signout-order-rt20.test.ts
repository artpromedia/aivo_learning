// RT-20 (lead). push-signout-rt20.test.tsx proves resetPushRegistration()
// reads the bearer header synchronously, but push.ts already did that on
// base. The defect was the call order in AppContext's sign-out: authSignOut()
// cleared the token before resetPushRegistration() sent the DELETE. This pins
// the order: de-register first, sign out only after it settles.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ctx = readFileSync(new URL("../AppContext.tsx", import.meta.url), "utf8");
const start = ctx.indexOf("const doLogout = React.useCallback(");
const logout = ctx.slice(start, ctx.indexOf("const logout = React.useCallback(", start));

test("RT-20: sign-out de-registers push before it clears the token", () => {
  assert.ok(start > 0, "doLogout not found");
  assert.match(logout, /resetPushRegistration\(\)\.then\(\(\) => authSignOut\(\)\)/);
});

test("RT-20: sign-out never calls authSignOut ahead of the push DELETE", () => {
  const signOutAt = logout.search(/authSignOut\(\)/);
  const resetAt = logout.search(/resetPushRegistration\(\)/);
  assert.ok(resetAt >= 0 && signOutAt > resetAt);
  assert.doesNotMatch(logout, /void authSignOut\(\)/);
});
