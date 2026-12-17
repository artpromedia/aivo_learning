# Devin: finish D7, then the locale redirects and the company and partner pages

Read `design-sweep/RULES.md` first; every rule there holds.

## 1. D7, first (branch `devin/611-switch-on-d7`)

The owner approved D7 on 17 Dec: "Approve D7 lines" (DECISIONS.md, D7). B1 to B7 as proposed, with
two differences:

- **B2:** approved on the condition that new apps drop the two new capability keys once when an older
  server rejects them. The lead adds that client fallback.
- **B6:** the alternative. Muse's `s7` stays `unscored` with `masteryDelta` 0, and there is no
  `keyed_no_mastery`.

Do every item in `learner-switch-on/review-devin-d7.md`, "Changes needed before the lead integrates
it", 1 to 6:

- B6 as the alternative;
- wire B3, B4, B5 and B7 at prepare and in ai-svc;
- B2 needs both client keys, uses the shared kill-switch reader, and pins the version at both web
  answer sites;
- a Postgres integration test through the real prepare route;
- correct your report;
- start the branch from `claude/611-switch-on` and cherry-pick `390972322`.

Push when D7 is done, before starting section 2.

## 2. Public pages (branch `devin/611-sweep-public-company`)

From `design-sweep/public-site-brand.md`, follow its "Shared rules for every prompt" section:

1. **Prompt 7**: legacy pages live under locale prefixes (`/es/careers` and 31 more). This is a route
   change; the owner's go-ahead is recorded in `RULES.md`. Change only how the existing redirects
   apply under a locale prefix, and add a test per redirect for `/<locale>/<path>`.
2. **Prompt 4**: company, blog, contact and Aivo Pad pages. Keep device-finish colours, use ink
   buttons, and do not change pricing, the reserve flow or Stripe calls.
3. **Prompt 5**: partners and the institutions discovery and enquiry pages.

**Your files:** `next.config.mjs` redirects and `apps/web/src/middleware.ts` (prompt 7 only), the
route files prompts 4 and 5 name, and new `public-site/` components prefixed `Company`, `Blog`,
`Contact`, `Pad`, `Partners` or `Institutions`. Not the trust, legal or family-entry pages (Codex's),
and not `PublicSite.module.css` or the language switcher (the lead's).
