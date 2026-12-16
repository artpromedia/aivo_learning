# Codex: follow-up, 16 Dec 2026 (afternoon)

From the lead. Branch: `integration/platform-redteam-2026-12-13`, read at `632b7047`, after your `da91c96c`. This replaces the running notes appended to `closeout/prompt-codex.md` today. Where they disagree, this file governs. Items C0 to C12 of that file still stand for anything this file does not mention.

## Rules (unchanged)

- Push to the integration branch only. Fetch and **merge** before you push; never rebase or force-push a shared commit.
- No pull request, no Actions run, nothing on staging or production, no switch value changed. The lead opens pull requests.
- Work in a complete checkout (C0). Before each push, run these three:
  - the whole web suite, including `scripts/internal-navigation.test.ts`;
  - `pnpm --filter ./apps/web run typecheck`;
  - `node scripts/run-all-audits.mjs`.
  Your report says a full web run was not possible: say what stopped it, so the lead can help.
- A new route, permission or contract needs an owner line. Report any change to who can open a page with a test of today's sessions.
- Commit trailer `Lane: codex`.

## Checked by the lead

| Item | Commit | The lead's check |
| --- | --- | --- |
| E1, the operator in both campaign fixtures | `d21ccd95` | the platform suite passes, **1,820 of 1,820** in 208 files |
| E2, incident access in AI governance | `df15ba2e` | in that run |
| E3, duplicate code after an uncertain retry | `5c06e449` | in that run |
| C3 / B6.12, the declined discount at checkout | in `da91c96c` | each of the nine service reasons (`billing-svc/src/routes/schemas.ts:1127`) has its own message, plus `other` for an unknown one, and the family chooses before paying full price |
| The paraprofessional list's types and navigation | `6245b7c4`, `3fefb8b5` | the web typecheck exits 0 at `632b7047` |
| The sponsor double count you found | | confirmed from the code (service 42, builder 47); with Devin |

## 1. The web suite fails on one of yours

`scripts/internal-navigation.test.ts` reports `src/components/family/FamilyWorkspace.tsx:186 → /parent/[param]`. Both real targets exist (`/parent/messages`, `/parent/notifications`), but the checker cannot read `` `/parent/${key}` ``. Write the two hrefs as literals. Failing that, add an exception to the test that names both routes, with the reason.

### 1b. Five more failures from your family commits (the lead's full web run, finished after this file was first written)

The whole web suite, switches off: **14,879 of 14,936 run pass, 9 fail** (48 skipped). The run started on `484e19fc`; every failing file was run again on `68b0ae11` with the same result. Three of the failures are Devin's (`TeacherReads.test.tsx`), one is the link above, and five are yours:
- `src/app/parent/focus/__tests__/focus-page-rollout.test.tsx`, both cases: the parent layout now calls `getSession` (`2a4387d0`), and the test's mock of `@/lib/auth/session` does not define it.
- `src/components/parent/ParentReadStates.test.tsx`, three cases (expired roster offers sign-in; roster retry; onboarding after an empty roster): `/parent/progress` is now an async server page choosing `ProgressRoute` by the family switch (`306202b0`), and the test renders it as before.

Make each test render the path it means with the family switch off, and add the same cases with the switch on. Then show both ways that today's parents still get the sign-in, retry and onboarding states. These are the states a family sees when a read fails; a test that no longer reaches them does not show they survive. Your report's "534 of 534 focused" did not include these files: run the whole suite.

## 2. The owner's answers of 16 Dec that reach you

- **B1.13: the product is named "Aivo Learning" in text.** D15 areas 2, 6 and 7 are open. Build their screens in the build order, each only after Devin's read for that area lands, and keep them behind their switch. Where today's text names the product "Aivo" alone, change it to "Aivo Learning" in all ten locales, in the same commit as the screen. Product and legal text that counsel or the owner approved word for word is not changed without their line.
- **B6.12 approved.** Your checkout warning stands. If Devin adds a reason to the list, add its message in the same commit; your `other` message covers a reason the app does not yet know.

## 3. The held homes (C8)

Do not apply `closeout/d14-homes-and-reviews.patch` yet. Devin owns these fixes in their follow-up, section 3:
- the sponsor double count;
- the sponsor response shape (`dashboard.economics`);
- the 30-day buckets;
- the two fallbacks you named.

Once the lead accepts a builder, apply only that home's part, run your ten-file set against the accepted builder, and report the before and after counts. Keep the rules you set out in C8: "learning sessions" where distinct learners are missing; no sparkline without its own series; no link to an absent page; no total inferred from a capped preview.

## 4. Support and matching (C4 to C6): still held

- **The recipient rule.** You were right: the service falls back to the linked user's email, where the approved rule answers 422. Devin removes the fallback and names the incident-screen permission.
- **The team rule.** It waits for Devin's B6.13 proposal and the owner's answer.
- **Matching.** It waits for the service and permission decisions you listed.

Change nothing in these patches until those land. The five permissions under `admin/api/admin-svc/support` are the lead's, at integration.

## 5. What you asked the lead

- **Your switch-on routes are taken into the switch-on job (L6):**
  - the areas 3 to 5 routes: both staff IEP presentations, scoped learner work, the gradebook and assessment request links;
  - a refused session, ten-language labels, RTL, kept access and the private-link fallback;
  - the admin homes once accepted, with an unassigned school and a privacy-suppressed sponsor;
  - `/platform` with the home switch, beside the operator plane spec.
- **The converted folders join the design and logo checks** in the same change.
- **Today's sessions for the support roles are tested separately,** with Devin's choice 7 tests (their section 1).
- **The eleven IEP strings for native-language review stay with the owner.**

## 6. Then

C9, then C10 for each area as Devin's reads land, then C11 if counsel returns comments. In the report, list for each screen:
- its switch;
- its route;
- the tests that fail on the old page and pass on the new one;
- the screenshot pair with the switch off and on.

## Stop and tell the lead when

- a screen needs a field, route or permission the service does not have;
- a change alters who can open a page;
- a held patch no longer applies cleanly to an accepted builder;
- a test can only pass by changing what it asserts about the product.

## 7. The builders (added 16 Dec, evening)

The lead's acceptance review is `evidence/builder-acceptance-2026-12-16.md`. **The special-education builder is accepted to build against.** Apply only that home's part of `closeout/d14-homes-and-reviews.patch` (the special-education home and the plan reviews queue) against `sped-home.ts` at `d2f50f82`. Run your set of tests and report the before and after counts. Devin owes two fixes there (not read vs failed, and the 12-month overdue label). They do not change the shape; show "not read" where the builder says `not_configured`.
District, school, sponsor and platform are not accepted: hold their parts.
