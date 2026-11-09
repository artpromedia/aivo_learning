---
name: Imported platform boundaries
description: Migration decisions and upstream-service constraints that should guide future AIVO work.
---

Preserve AIVO's existing legacy identity authority and development PGlite behavior unless the user explicitly requests a migration. Unconfigured upstream services must remain visibly unavailable; do not substitute a role picker or fabricate an authenticated session.

**Why:** This is an import of a real platform, not a new app. Its separate identity and domain services enforce security and data ownership. Replacing them to make the preview look functional would change product behavior and weaken protection.

**How to apply:** Before extending auth or persistent data, identify which original service owns it. Keep server-held credentials out of browser loaders, derive user and tenant scope from verified sessions, and require the real authority for authenticated acceptance testing.

The browser testing subagent was unavailable in this environment despite its installed skill. Use the workspace Playwright smoke script and installed Chromium when that callback still reports an unknown testing kind.

**Why:** A successful production bundle did not catch a CommonJS export-star failure in Vite development; actual browser checks are necessary for this port.

**How to apply:** Verify changes in the running managed preview, not only the bundler. Do not bypass sign-in to test authenticated pages.
