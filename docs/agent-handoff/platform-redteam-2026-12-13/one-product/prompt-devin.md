# Prompt for Devin: the rules and data behind one product (D15)

Hand this whole file to Devin.

---

You are Devin on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. The owner wants the sign-in interface, the parent, caregiver, teacher and therapist workspaces, the assessments those adults do, the IEP interface and the public website brought to the current visual system, so that Aivo looks like one product everywhere. Codex designs it. You own who gets in, what each screen is told, and the documents the services render. Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` (hard rules)
2. `one-product/BRIEF.md` in the same folder (the target, the rules, who owns what, Phase 0)
3. `evidence/one-product.md`, then in `evidence/one-product/`:
   - `iep-assessment.md` and `educators.md`, in full;
   - the findings in `family.md` and `auth.md` that name you: FA-5, FA-6, FA-24, AU-2, AU-3, AU-9, AU-10, AU-14, AU-29;
   - MT-13 and MT-15 in `marketing-theme.md`.
4. `DECISIONS.md` D11 (adults confirm access needs; exploration is never evidence), D14 (the sponsor and district questions still with the owner) and D15
5. The code you will change: `apps/web/src/lib/auth/` (`identity.ts`, `roles.ts`, `session.ts`), `apps/web/src/lib/api/index.ts` (`degradeSetupToEmpty`), `apps/web/src/lib/time.ts`, `apps/web/src/server/services/iep/`, `services/identity-svc`, `services/iep-svc`, `services/assessment-svc`, `services/comms-svc/src/lib/email-layout.ts` and `templates.ts`, `services/reports-svc/src/runners/pdf.ts`

If the `one-product` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

Your order in `lead-status.md` comes first: anything that returns from the release, your open finding, then DV2-1 and DV2-2 (lesson results to IEP goals; IEP accommodation changes to lessons). Two Phase 0 items here (S4 and S5) exist because DV2-1 and DV2-2 are not done yet. Start this work when the lead opens it in that file.

## Why the design depends on you

Several screens today tell adults things the data does not support:

- a failed read shows as "no goals" or zero;
- a "With support" figure includes independent work;
- an IEP claims to update itself in real time;
- a staff IEP screen says a support is "Applied in lessons" when nothing reads that confirmation.

Some staff cannot get in at all. Families get an English report that cannot print their language. No look fixes any of that. If the data and the rules are not right, the design is decoration.

## Phase 0: stop the harm (no gate needed; each item needs a test that fails on the base)

- **S1 (ED-1, ED-2).**
  - Today `roleHome` sends paraprofessionals to `/teacher`, and counselors and case managers to `/therapist`. Those layouts admit only `teacher` and only `therapist`. The refusal's button points back to the page that refused them (`lib/auth/roles.ts:25-31`, `app/teacher/layout.tsx:8`, `components/shell/RoleDenied.tsx:17-20`).
  - Interveners and school nurses can be provisioned (`services/identity-svc/src/routes/district.ts:1314-1315`) but are missing from the web role map, so sign-in throws an English message (`lib/auth/identity.ts:12-39`).
  - Make the refusal page never link into the area that refused the person. It names the area, says in catalogue words that the workspace is not set up for their role, and offers sign out and a help contact. Give interveners and nurses the same translated page.
  - Do not change who is admitted anywhere. That waits for the owner's answer to BRIEF section 8 item 7. For this item your lane includes the behaviour of `components/shell/RoleDenied.tsx`.
  - Test: one sign-in per provisionable role, asserting a page they may use or the translated not-set-up page, never a loop.
- **S3 (FA-5, ED-19).** Make the read hooks and the API client used by family and educator screens report failure separately from empty. Today:
  - `degradeSetupToEmpty` turns `SERVICE_UNREACHABLE` into a successful empty list (`lib/api/index.ts:957-967`);
  - `/parent/progress` falls from a failed roster read into "add a learner";
  - the learner overview shows `?? 0` for failed counts.

  List every family and educator read you changed, so Codex can render the unavailable state on each.
- **S5 (IA-2).** Switching off an accommodation in the plan in force (`apps/web/src/server/services/iep/service.ts:250-264`) requires a reason, and records who and when in the plan's existing history or audit record. If that needs a migration, stop and propose it (SHARED-BRIEF rule 9): Codex's confirmation ships regardless. Do not decide whether an amendment or notice is also required; that is BRIEF section 8 item 19.
- **S7 (AU-2, AU-9).**
  - A failed district sign-in (`lib/auth/actions.ts:161-166`) must keep its error and never be redirected to the learner picker (`(auth)/signin/page.tsx:44-50`).
  - The parent Security tab must use the Clerk security panel for Clerk accounts, as mobile already does (`components/parent/views/SettingsView.tsx:1338-1345`, mobile `apps/mobile/src/screens/Settings.tsx:387,395`).

## Phase A: maps and proposals (no product code)

1. **Role and route map.** Write `one-product/role-map.md`. Cover every identity-svc role, sponsor roles included, and for each:
   - the web home route and the layouts that admit it;
   - its destinations on web and mobile;
   - which IEP, assessment and learner-record screens it reaches, and with what powers (read, propose, edit, approve, sign);
   - how that compares with V2's `design_handoff_aivo_studio_v15/Prototype/adult/permissions.csv`.

   Mark every contradiction (IA-14, IA-15) and every orphan route (ED-3). Then give one proposal per support role for BRIEF section 8 item 7, and say what changing it would expose.
2. **Data inventory.** Write `one-product/data-inventory.md`. Give one row for every figure and list on the family homes, the educator homes and the learner record, with:
   - the source (`file:line`), unit and freshness, and what "as of" means for it;
   - its failure behaviour today (zero, empty, error);
   - whether the support levels (did it alone, with a prompt, shown how, not yet observed) and the observer are available;
   - privacy limits.

   Mark any figure Codex's samples show that has no source; it leaves the samples. Say what "Lessons (30d)" counts and whether the server filters by 30 days (FA-5).
3. **IEP plane map.** Write `one-product/iep-planes.md`. For each IEP screen and role, give:
   - the legacy and canonical routes, and what the cutover flag changes;
   - which screens mobile can use on each plane (IA-10);
   - every claim the UI makes and the data path that would prove it ("Live", automatic updates, "Applied in lessons"), linked to DV2-1 and DV2-2;
   - the version check on section edits (IA-13);
   - where AI origin is kept and where it is dropped (IA-12);
   - the consent, signature and prior written notice flows and their languages (IA-4, IA-24);
   - what moving production tenants to the canonical plane requires.

   This answers BRIEF section 8 item 27 with facts.
4. **Documents proposal.** Write `one-product/documents.md`, covering:
   - how emails and PDFs are rendered today (`email-layout.ts`, `templates.ts`, `reports-svc/src/runners/pdf.ts`, the browser-built family report in `apps/web/src/lib/download.ts`, the family IEP export);
   - a constants module generated from `packages/design-tokens` that the services can read;
   - server-side PDFs for the family report and the family's IEP copy, with Unicode fonts shipped as assets (the font choice is item 28);
   - localised auth and invitation emails;
   - copy that addresses each recipient by role, not "your child" for a teacher (AU-14).

   Say which parts Clerk renders and Aivo cannot change.
5. **Gate B proposals.** For anything that needs a migration, a new table or a changed contract, write `proposal-d15-<topic>.md`, smallest option first, with what the screen shows without it. Expected topics:
   - a version check on IEP sections (IA-13);
   - AI origin kept on IEP items (IA-12, item 24);
   - one support-level vocabulary across evidence, goal forms and assessments (IA-11, item 25);
   - a stored learner picture instead of list position (AU-10);
   - one therapy session record (ED-4, item 12);
   - role admission changes after the owner's answer to item 7.

   Nothing in them is built before the owner approves (SHARED-BRIEF rules 9 and 11).
6. **Fixture plan.** Say how deterministic, fictional data reaches the hermetic browser lanes for the family, educator, IEP and assessment screens, in each state (populated, empty, partial, failed, not measured, not enabled). Use the smallest mechanism that a production build refuses and that needs no test to create its own data (SHARED-BRIEF rule 5).

Commit, write the Phase A section of `report-devin-one-product.md` (sections as in SHARED-BRIEF), push and stop. Tell the owner the SHA.

## Phase B: build (only after `lead-status.md` says the gate passed, and behind the area flags)

Land your part of each BRIEF step before Codex starts it:

1. **Access.**
   - Role homes and admission as the owner decided, with a sign-in test per role.
   - One recovery path per credential for whatever district door the owner keeps (AU-3).
   - A session-ended message that returns the person to the page they were on (AU-21).
2. **Family.**
   - Real support-level counts and source times for the home and progress, with no single overall level if the owner agreed to item 11.
   - Failure states on every read.
3. **Educator and the learner record.**
   - One learner record read model.
   - Dates and times in the user's locale and time zone, with the zone named (ED-10, `lib/time.ts`).
   - The review queue's items as typed fields, not JSON (ED-11).
   - The one session system the owner chose.
4. **IEP and assessments.**
   - The approved Gate B items.
   - Role gates made consistent across the IEP interfaces (IA-14).
   - Readiness on the canonical plane (IA-16).
   - The same instrument for invited assessors on web and mobile (IA-23).
   - Notice language from a list, not free text (IA-24).
   - Plain errors instead of raw codes for parents (IA-25).
   - No learner name in URLs or file names (IA-28).
5. **Documents.**
   - Render the email and PDF layouts from Codex's approved designs.
   - Server-side, localised, with the official logo and the brand name the owner chose.
   - Test that an Arabic and a Hindi report render real glyphs, not `\uXXXX` text (FA-6).
6. **Authorisation.** Every new or changed read enforces the tenant, school, class and role scope the route has today. Add tests: an adult cannot read a learner outside their scope, and a caregiver sees only what the owner's answer to item 22 allows.
7. **Fixtures**, as in your Phase A plan, loaded by the fixture controller or the mechanism the lead approves, never created by a test.

Every item needs a hermetic test that fails on the base and passes with your commits. Run the checks under "Verification" in `handoff-devin.md`, add the Phase B section to your report with exact pass and fail counts, push and stop.

## Not yours in this work

Components, CSS and page composition (Codex), apart from the behaviour of `RoleDenied` in S1. Shell behaviour, mobile and input tests (Antigravity). Flags, manifests, workflows, baselines, the claims registry and Clerk configuration (lead). You add a message key only for a string your code owns, in all ten locale files, without reordering the file.

## You are done when

Every provisionable role lands somewhere it may work. Every figure on a family or educator screen can be traced to a source, with an honest failure state. Nothing on an IEP screen claims what the data cannot show. A family can get its report and its IEP in its own language.
