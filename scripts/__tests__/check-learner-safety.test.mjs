/**
 * check-learner-safety: the --repo option.
 *
 * The auditor's detection power is proven in auditor-mutation.test.mjs, which
 * relies on --repo to keep its probes out of the checkout. These tests pin the
 * option itself: the default root is unchanged, --repo moves the whole audit
 * (scan, default catalog, reported paths, .sweep/ report), and a bad value is
 * a usage error.
 *
 * Run: node --test scripts/__tests__/check-learner-safety.test.mjs
 * (also run by release:gate:meta)
 */
import { testRepoOption } from "./auditor-harness.mjs";

testRepoOption({
  script: "check-learner-safety.mjs",
  // The auditor reports an unreadable catalog, so every root carries one. It
  // is read from the audited root: a root without it could not pass.
  seed: { "apps/web/messages/en.json": JSON.stringify({ learner: { home: { title: "Welcome back" } } }) },
  violation: {
    rel: "apps/web/src/components/learner/SupportTray.tsx",
    contents: `export const level = (read: { functioningLevel?: number }) => read.functioningLevel ?? 1;\n`,
    message: /level-1 fallback reintroduced/,
  },
});
