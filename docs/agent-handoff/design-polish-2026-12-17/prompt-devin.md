# Devin: consoles, figures, fixtures and guards

From the lead. Read `SHARED-BRIEF.md`, `README.md` (the contract in section 4 and the journeys in section 5), `roles/organisation.md`, `roles/platform-admin.md` and `roles/system.md` first; every rule there holds. Push to `integration/design-polish-2026-12-17` only. Report in `report-devin.md`. Revised 2026-12-18: your lane now covers the district, school, special-education and partner consoles and the platform-admin app, as well as the data, fixtures and guards.

## Your lane (paths you may change)

- `apps/web/src/components/{admin,district-launch,provision}/**`, the admin parts of `components/classroom-sync/**` and `components/oversight/**`, `apps/web/src/app/{admin,district-access,platform-handoff}/**`, `apps/web/src/lib/admin-dashboard/**`
- `packages/admin-ui/**`, `packages/admin-contracts/**` (view-model types only; no contract change beyond the approved D14 Option 1)
- `apps/platform-admin/**`
- `DataTable`, `KpiCard` and the charts in the shared kit after Gate P (Codex owns the kit's API; you build these three in it)
- `services/**` read paths and the identity discovery route, without schema changes; `apps/web/src/lib/auth/**` for D0.8 only
- `packages/public-claims-registry/**` (records and tests; no claim without a source)
- Fixture definitions under `scripts/ops/staging-fixture-controller*` and the fixture route's seed data
- `scripts/ci/check-design-*.mjs`, their tests in `scripts/ci/__tests__/` and the per-folder counts in `scripts/ci/design-ratchets.json` (never the `strict` lists; only the lead edits those)

Not yours: families, educators, the public site and the kit's other parts (Codex); learners and the phone app (Antigravity); switches, workflows, baselines and access rules (lead). You do not call staging; the lead runs anything against it.

## D0. Now, no gate

1. **Console colours (ORG-03).** Map the 21 `--org-*` variables in `admin/v2/home/Home.module.css` and the 11 in `learning.module.css` to the `--access-*` tokens, so the v2 home keeps its borders and tints inside the v3 frame.
2. **Platform safety (OPS-03, OPS-05, OPS-07).** Make step-up a real dialog (`role="dialog"`, `aria-modal`, a label, focus trap, Escape, focus return) on `@aivo/overlay-kit` as `ConfirmDialog` does; show "Not recorded" instead of "Enterprise" for a missing plan; show the person, organisation, local end time and a countdown in the support band instead of raw IDs.
3. **The partner home, honest and translated (ORG-04, ORG-05).** Translate `SponsorDashboard`; format money in the record's currency; show the term status as words; let voucher codes be copied and downloaded; confirm "Request renewal"; on Facilitators, remove "(Email-First V2)", the second logo and chip, and confirm "Revoke Scope" at a 44 px target.
4. **Links and frames that mislead (ORG-06, ORG-07, OPS-06).** Always render `ConsoleFrame`, showing a failed read inside it instead of falling back to the old console; take the partner's organisation name from the billing read; show "Sponsor console" only to organisations with a sponsor programme (hiding a link is not an access change); hide platform destinations that are not configured, or say how to get access.
5. **Failures keep the frame (XR-03).** `error.tsx` and `loading.tsx` in the admin area and the platform-admin app that render inside the console frame; the partner home's red "(503)" replaced by the state kit's error.
6. **Figures and times (XR-09, ORG-10, OPS-09).** Make a source and a time required on `AdminStatStrip` and the platform `StatStrip`; print times in the organisation's time zone with its label, on the v3 home and queue as on the v2 home; remove the always-"Unavailable" measure rows from the district and school home (ORG-02, interim).
7. **Approved values (rule 6).** Status colours through `StatusPill` and the status tokens instead of Tailwind emerald, amber and red (OPS-10); defined font variables at 12 px minimum in the platform shell (OPS-11); the old and unofficial colours in ORG-16 to tokens; admin and platform controls to 44 px of hit area (OPS-12).
8. **School sign-in without guesswork (first-version D1).** Read both school paths (`POST /api/auth/discover` from `components/auth/SigninForm.tsx:57-62`, and `/signin/district`), write what each needs and what a school user sees when discovery finds nothing, and tell Codex whether a school can be found without an email. If it cannot, and a lookup by school name can be served from existing data without a migration, propose it under "Requests for the lead" with the endpoint, fields, rate limit and what it reveals to an anonymous visitor. Build nothing that lists organisations to anonymous visitors until the lead records the owner's answer.
9. **Proof the public site may show (first-version D2).** List the registry records the home, families and schools pages could use, with source and expiry; what the pilot and trust pages already say that is sourced; and, for each slot in Codex's hero samples, "sourced: record X" or "no source".
10. **Accounts for every journey (first-version D3, widened).** A fixture plan with one fictional account per role in `README.md` section 5 (learner at each grade band, parent, co-parent, caregiver, teacher, therapist, case manager, counselor, paraprofessional, facilitator, school admin, district admin, special-education lead, partner admin), attached to a fictional organisation with the design switches on, with enough fictional data that each journey has something to show, and one deliberately empty account per role for the empty and first-run states. Add the definitions to the controller's fixture set with tests. Fictional names only. The lead runs them.
11. **The ratchet, widened (first-version D4).** A ratchet already exists: `scripts/ci/check-design-ratchets.mjs` counts focus utilities and raw colours per folder (`design-ratchets.json`). Extend it, with the same per-folder "may only fall" rule and `--lower`, across `apps/web`, `apps/platform-admin`, `apps/mobile`, `apps/help-center` and `apps/shop`, to count: Tailwind palette colour classes (the 5,519 and 2,101 in `roles/system.md`), raw `<button>` and `<table>` elements, `font-semibold` and `font-extrabold` until P8 is answered, hard-coded Manrope, DM Sans, Fredoka and Nunito outside the files allowed to name them, `min-h`/`min-height` under 44 px outside learner code, and distinct `border-radius` values. Self-test in `scripts/ci/__tests__/`. The lead wires it into the workflow.

## D1. The console frame and data parts (after Gate P)

1. One `ConsoleFrame` in the shared kit, used by the web consoles and by platform-admin in place of `PlatformShell`, `PlaneFrame` and the workforce console (OPS-02, OPS-15): one nav structure per console, a bell with a count, help in the top bar, the platform-aware shortcut label (OPS-17). With P6 "yes", the D1 palette replaces the black-and-grey `admin.control` palette (OPS-01).
2. `DataTable` from platform-admin's `AdminDataGrid`, moved into the kit, with sorting, filter chips, search, pagination, a sticky first column on phones, a row-action menu and bulk selection; both `AdminDataGrid` copies then draw through it (XR-12, ORG-17).
3. `KpiCard` and the charts from `@aivo/admin-ui` (change against the previous period, source and time), and one period control in the page header carried in the URL (ORG-11).

## D2. Console journeys (Phase 2)

Walk the district, school, special-education, partner and platform journeys in section 5 and close on the way: every organisation home on the rebuilt anatomy through `renderHome` and `Overview`, retiring `OrgHome`, `AdminDashboardShell` and `/district/overview` (ORG-01, ORG-02); the partner console's Seats and vouchers, Impact, Term and billing, and Settings pages as views on data that already exists (ORG-04, `admin-dashboards/BRIEF.md` section 11); a Reports group with the board report and print styles, and Evidence out of customer navigation (ORG-08); guided launch as stepper pages inside the frame (ORG-09); one setup checklist as the first attention item for an empty organisation (ORG-12); no second scope bar (ORG-13); the button family, one header, one dialog and toast, the glossary's names, the shared breakpoints (ORG-14, ORG-15, ORG-18 to ORG-20); on the platform, one danger zone with type-to-confirm for organisation-wide actions (OPS-04), an Activity section linking to the filtered audit page (OPS-08), `KpiCard` on the home (OPS-09), one `PageHeader` (OPS-13), one list per directory and the old homes removed after one release without rollback (OPS-14), one density control (OPS-16).

## D3. Report

For each item: what you found, commits, test results, the ratchet counts before and after, and what the lead or owner must decide.
