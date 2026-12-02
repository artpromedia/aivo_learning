/**
 * check-prod-no-demo: the --repo option.
 *
 * The auditor's detection power is proven in auditor-mutation.test.mjs, which
 * relies on --repo to keep its probes out of the checkout. These tests pin the
 * option itself: the default root is unchanged, --repo moves the whole audit
 * (scan, reported paths, .sweep/ report), and a bad value is a usage error.
 *
 * Run: node --test scripts/__tests__/check-prod-no-demo.test.mjs
 * (also run by release:gate:meta)
 */
import { testRepoOption } from "./auditor-harness.mjs";

testRepoOption({
  script: "check-prod-no-demo.mjs",
  violation: {
    rel: "apps/web/src/app/api/session/route.ts",
    contents: `export async function GET() {\n  return Response.json({ user: { name: "John Doe" } });\n}\n`,
    message: /placeholder identity "John Doe"/,
  },
});
