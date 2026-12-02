/**
 * check-source-hygiene: the --repo option.
 *
 * The auditor's detection power is proven in auditor-mutation.test.mjs, which
 * relies on --repo to keep its probes out of the checkout. These tests pin the
 * option itself: the default root is unchanged, --repo moves the whole audit
 * (scan, reported paths, .sweep/ report), and a bad value is a usage error.
 *
 * Run: node --test scripts/__tests__/check-source-hygiene.test.mjs
 * (also run by release:gate:meta)
 */
import { testRepoOption } from "./auditor-harness.mjs";

testRepoOption({
  script: "check-source-hygiene.mjs",
  violation: {
    rel: "services/tutor-svc/src/routes/chat.ts.orig",
    contents: "export const stale = true;\n",
    message: /editor backup\/merge residue "chat\.ts\.orig"/,
  },
});
