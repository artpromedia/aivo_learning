# Devin: data, proof sources, fixtures and guards

From the lead. Read `SHARED-BRIEF.md` and `README.md` first; every rule there holds. Push to `integration/design-polish-2026-12-17` only. Report in `report-devin.md`.

## Your lane (paths you may change)

- `services/**` read paths and the identity discovery route, without schema changes
- `apps/web/src/lib/auth/**` and wherever `POST /api/auth/discover` is served (the web BFF or identity-svc; find it first), for D1 only
- `packages/public-claims-registry/**` (records and tests; no claim without a source)
- Fixture definitions under `scripts/ops/staging-fixture-controller*` and the fixture route's seed data, for D3 only
- `scripts/ci/check-design-system.mjs` and new scripts beside it, with their tests in `scripts/ci/__tests__/`

Not yours: the look of any screen (Codex), the phone app and browser checks (Antigravity), workflows, flags and baselines (lead). You do not call staging; the lead runs anything against it.

## D1. School sign-in without guesswork (now)

The school sign-in button sends the typed email to `POST /api/auth/discover` and redirects to `/api/sso/saml/:tenant/login` (`components/auth/SigninForm.tsx:57-62`), so it is disabled until an email is typed (DP-07). A separate link goes to `/signin/district`.

1. Read both paths and write down, in your report, what each does, what it needs, and what a school user sees when discovery finds nothing.
2. Tell Codex, in your report, which of these is true: (a) `/signin/district` already finds a school or district without an email, so the button can go there when the email box is empty; (b) it does not, and discovery needs the email.
3. If (b), and a lookup by school or district name can be served from data that already exists without a migration, propose it under "Requests for the lead" with the endpoint, the fields it returns, its rate limit and what it reveals to an anonymous visitor. Build nothing that lists organisations to anonymous visitors until the lead records the owner's answer.

## D2. Proof the public site may show (now)

The home page needs proof (DP-09): pilot results, quotes, trust marks, numbers. Codex needs to know which exist.

1. List every record in `packages/public-claims-registry/src/records.json` that the home, families and schools pages could use, with its source and expiry.
2. List what the pilot and trust pages already say that is sourced, and where the source lives.
3. For each slot Codex marks in the hero and proof samples (C1 item 4), say "sourced: record X" or "no source". Add a registry record only when you can cite the source file or document in the repository; otherwise leave the slot empty and say so.

## D3. Accounts for signed-in captures (now)

The lead must capture every switched-on signed-in screen on staging: parent, caregiver, teacher, therapist, case manager, school admin, district admin, sponsor, and a learner at each grade band. Using the fixture register route (B6.5) and the staging fixture controller:

1. Write the fixture plan: one fictional account per role, attached to a fictional tenant with the new-design switches on, with enough fictional learner data that no home shows only empty states (and one deliberately empty account per role for the empty states).
2. Add the definitions to the controller's fixture set, with tests. Use fictional names only.
3. The lead runs them; you do not.

## D4. A ratchet so the drift stops (now)

Extend `scripts/ci/check-design-system.mjs`, or add `scripts/ci/check-ui-drift.mjs` beside it, to count per area under `apps/web/src/components/*` and `apps/mobile/src/**`:

- raw `<button` elements that are not the primitive,
- hex colour literals in `.tsx` and `.module.css`,
- `min-h` and `min-height` values under 44 px outside learner code,
- distinct `border-radius` values.

Write the current counts to a checked-in baseline JSON. The check fails when any count rises above its baseline and prints how to lower the baseline when a count falls. Add a self-test in `scripts/ci/__tests__/`. Add the root script to `package.json`; the lead wires it into the workflow.

## D5. Report

For each item: what you found, commits, test results, and what the lead or owner must decide.
