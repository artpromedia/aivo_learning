---
name: Imported platform boundaries
description: Migration decisions and upstream-service constraints that should guide future AIVO work.
---

Preserve AIVO's existing legacy identity authority and development PGlite behavior unless the user explicitly requests a migration. Unconfigured upstream services must remain visibly unavailable; do not substitute a role picker or fabricate an authenticated session.

The user chose to restore the original platform services in Replit rather than connect external running services. Preserve the separation between original canonical service data and the imported customer/BFF data; restoring a service is not permission to merge their incompatible schemas.

**Why:** The imported web and canonical service schemas reuse table names with different identity and data contracts. The user authorized service restoration, not replacing customer storage or identity authority.

**How to apply:** Restore the owning service and its real policies. Keep service restoration distinct from production readiness, and retain the full uploaded acceptance denominator when only subsets have been repaired or tested.

**Why:** This is an import of a real platform, not a new app. Its separate identity and domain services enforce security and data ownership. Replacing them to make the preview look functional would change product behavior and weaken protection.

**How to apply:** Before extending auth or persistent data, identify which original service owns it. Keep server-held credentials out of browser loaders, derive user and tenant scope from verified sessions, and require the real authority for authenticated acceptance testing.

The browser testing subagent was unavailable in this environment despite its installed skill. Use the workspace Playwright smoke script and installed Chromium when that callback still reports an unknown testing kind.

**Why:** A successful production bundle did not catch a CommonJS export-star failure in Vite development; actual browser checks are necessary for this port.

**How to apply:** Verify changes in the running managed preview, not only the bundler. Do not bypass sign-in to test authenticated pages.

Former async loading components must not inherit their own pending fallback.

**Why:** During the staff port, this produced unbounded React rendering before auth redirects or errors could appear. Build checks did not detect it; browser inspection of a private route did.

**How to apply:** Isolate loading UI from the fallback it supplies, and exercise signed-out private deep links as well as public sign-in when checking a port.
