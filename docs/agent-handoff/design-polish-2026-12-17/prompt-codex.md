# Codex: the shared kit, families, educators and the public site

From the lead. Read `SHARED-BRIEF.md`, `README.md` (the contract in section 4 and the journeys in section 5), `roles/system.md`, `roles/family.md` and `roles/educator.md` first; every rule there holds. Push to `integration/design-polish-2026-12-17` only. Report in `report-codex.md`. Revised 2026-12-18: your lane now covers every parent, caregiver and educator journey on the web, not only buttons.

## Your lane (paths you may change)

- `design/samples/2026-12-polish/**` (new)
- `packages/design-tokens/tokens.json` (regenerate `src/generated/*` with its script; never hand-edit the output) and the font files in `packages/design-tokens/src/fonts/` (P8)
- `packages/ui/**`, only if the owner answers P9 "yes" and the lead has added it to the workspace
- `apps/web/src/components/{primitives,states,shell,brand,family,family-iep,parent,parent-adaptive,caregiver,care-team,care-workspace,consent,onboarding,invite,account,home,progress,journey,adult-workspace,teacher,teacher-adaptive,therapist,staff-iep,iep,iep-canonical,facilitator,team,planning-assistant,measurement,corrections,curriculum-truth,public-site,marketing,gate3,auth}/**`, the teacher-facing parts of `components/classroom-sync/**` and `components/oversight/**`, and `components/prelearner/PreparationInvites.tsx`
- `apps/web/src/app/{parent,caregiver,family,onboarding,welcome,invite,accept-invite,account,redeem,teacher,therapist,(staff),(iep-workspace),facilitator,lti,adult-workspace,(auth),(marketing),(approved-marketing),(campaign),design-system}/**`, `app/error.tsx`, `app/globals.css`, `app/account-access.css`
- `apps/help-center/**`, `apps/shop/**`

Not yours: learner screens, the learner PIN pad and profile tiles, the phone app and `packages/nav-registry` (Antigravity); admin consoles, `packages/admin-ui`, the platform-admin app, scripts and fixtures (Devin); switches, workflows, baselines and access rules (lead). Devin builds `DataTable`, `KpiCard` and the charts into the shared kit; you build everything else in it and own its API.

## C0. Now, no gate

1. **First-version fixes.** DP-02: the loading icon turns, loading no longer turns the border dashed, and `loading` on a link button sets `aria-busy` and blocks a second activation. DP-07: the school sign-in button must not look dead (Devin's D0.8 tells you whether a school can be found without an email); one route for school staff. DP-08: on phones the sign-in fields and button come before the role list, or the list collapses to the last-used role. DP-12: cookie banner text at least 14 px. DP-14: fix `SessionExpired` (`components/states/Banners.tsx:84-99`), remove the developer note, relabel the type card.
2. **Home anatomy (XR-02).** On the parent, caregiver, teacher and therapist homes nothing renders above the `h1`: move `PreparationInvites` into the home's attention area below the header and give it a quiet empty and failure state; remove the `AdultWorkspaceEntry` links for families when the family switch is on (FAM-02, D15 choice 9) and for educators (EDU-17); give the parent home an `h1`; move the third-party AI consent card below the page header (FAM-08, `parent-messages-1440.png`).
3. **Failures keep the frame (XR-03).** Add `error.tsx` and `loading.tsx` to the layouts of `parent`, `caregiver`, `family`, `teacher`, `therapist`, `(staff)`, `(iep-workspace)`, `facilitator`, `onboarding` and `account`, each rendering inside the area's frame with today's `ErrorState`. Stop the parent home showing an error and skeletons for the same panel together. Replace "Unavailable" as the only body of a failure card with a sentence that says what failed.
4. **Adult figures (FAM-05, D15 choice 11).** Remove the streak, "Overall mastery" and the hard-coded "Active learning" badge from adult web screens. Antigravity does the phone.
5. **Destructive actions (XR-11, EDU-09).** Confirm deleting an assignment, removing an accommodation from an IEP draft, deleting a live-class group and ending a live session with today's `ConfirmDialog` or `DestructiveDialog`; add an undo toast where the action can be reversed.
6. **Approved values in your areas (rule 6).** Focus `#1649AD` everywhere in your paths, including the ink resets in `ParentPageSurface`, `CarePage`, `StaffPage`, `TeacherSurface` and the LTI picker's removed outlines (FAM-07, EDU-07); ink for adult actions where `bg-primary` draws violet in workspace screens (FAM-06); the old forest, cream and warm violet out of `iep-canonical/tokens.ts`, the consent and signature screens, `gate3` and marketing (EDU-08 colours, FAM-16, DP-13); the help centre's and shop's focus ring blue and their actions ink (HLP-02, SHP-01 colour, SHP-03 focus). Shapes wait for Gate P.
7. **Words and small defects.** The greeting rule (XR-05: display name, no first-word split, no emoji); labels for `case_manager` and `counselor` in `auth.roles`; the Accessibility menu link (FAM-15); designer notes off parent screens (FAM-10); English in code into the catalogues (FAM-11, EDU-19).
8. **Inviting a co-parent or caregiver (FAM-01).** Build the team and invite panel inside the family frame from the existing contributors form, and point `/parent/team`, the learner Team page and the first-run "Invite" link at it. No access change: parents can already invite.

## C1. Samples for Gate P (first, alongside C0)

Static samples in `design/samples/2026-12-polish/`, in the style of `design/samples/2026-12-clean/`, at 390, 834 and 1440 px, in English and Arabic:

1. **The button family** (P1, P2): primary, secondary, tertiary (true ghost), danger and link-style, at rest, hover, pressed, focus, disabled and loading; three sizes that differ in height with a 48 px hit area; icon-only; full-width; on ink and violet, in both shapes. Hover may shift tone, never layout; pressed darkens; disabled lowers contrast without a dashed border; loading keeps the width, shows a turning spinner (still under reduced motion) and sets `aria-busy`. Every state passes 4.5:1 for text and 3:1 for the control edge and works under `forced-colors`.
2. **The selection language** (UC-4): segmented control, single and multi choice chips, tabs, toggle, current nav item.
3. **The two frames** (P5, UC-1): the workspace top bar for a learner, a parent and a teacher, and the console sidebar for a district and the platform (Devin supplies the console content), with one account menu, bell, language picker, avatar and learner switcher, at the three widths.
4. **The page kit**: `PageHeader`, `Card` and `Section`, the field kit, `Notice`, `Toast`, `Modal`, `ConfirmDialog` with type-to-confirm, `Badge` tones, `Stepper`, and the state kit with the copy rules of UC-5.
5. **Type and shape** (P8, UC-11): the type scale with Inter 400, 600 and 700, the four radii, the shadows and spacing.
6. **Two journeys drawn end to end** to show uniformity across steps: a parent's daily check (home → progress → a plan change → message the teacher) and a teacher's IEP progress note (Today → my class → one learner's record → IEP → note saved).
7. **The public pieces**: sign-in, the public home (header with a sign-up action, hero, proof band, how it works, grouped footer), the cookie banner, and three hero and proof options for P4 using only registry claims (Devin's D0.9 marks what is sourced).
8. **The glossary draft** (P10): one word per concept across roles, with the two candidate names for the partner area.

Send the lead one page that links every sample and lists questions P1 to P11. C2 to C4 wait until the lead records the answers in `LEAD.md`.

## C2. The kit (after Gate P)

Build the parts of UC-2 to UC-12 in their agreed home (`packages/ui` if P9 is "yes", otherwise `components/primitives`): `Button`, `IconButton`, `ButtonLink`, `SegmentedControl`, `ChoiceChip`, `Tabs`, `PageHeader`, `Card`, `Section`, the field kit (input, select, textarea, checkbox, radio, switch, date), `Notice`, `Toast`, `Modal`, `ConfirmDialog`, `Drawer`, `Menu`, `Badge`, `Avatar`, `LearnerSwitcher`, `Stepper`, `Icon`, and the state kit (merge the parallel kits listed in `roles/system.md` into `components/states`). Keep the props today's 130 `Button` callers use; retire `outline` and `dark` as aliases. Put colours, radii, heights, weights and durations in `tokens.json`. The gallery then shows exactly this kit and nothing else.

## C3. The workspace frame (after C2)

One `WorkspaceFrame` from `EducatorShell` and `FamilyWorkspace` (UC-1), used by families, educators and facilitators, with the destinations Antigravity sets in the registry. Render it in `(staff)` and `(iep-workspace)` for teachers, therapists and paraprofessionals so the frame no longer changes when an IEP opens (EDU-01, EDU-12, FAM-04), and for case managers and counselors (EDU-02; their access to the IEP record waits for the owner's P11 answer). Give Antigravity the parts the learner variant needs. Delete `TeacherSurface.module.css`'s repainting once nothing depends on it (EDU-06).

## C4. Journeys (Phase 2)

Move each journey in `README.md` section 5 onto the kit and frame, one journey per series of commits, each with before and after captures of every step at 390, 834 and 1440 px, switch on and off. Order: parent, caregiver, teacher, therapist, case manager and counselor, paraprofessional, facilitator, then sign-in, the public site, the help centre and the shop. The items to close on the way are in the role files: FAM-03, FAM-04, FAM-06, FAM-08, FAM-09 (web stepper; Antigravity matches the phone), FAM-12 to FAM-14, FAM-16 to FAM-19; EDU-03 (one learner record page), EDU-04 (with Antigravity's registry), EDU-05, EDU-06, EDU-10, EDU-11, EDU-13, EDU-14, EDU-16 (a "Show to class" view with no names), EDU-18, EDU-20, EDU-21; DP-04, DP-06, DP-09 to DP-12; HLP-01 to HLP-05; SHP-01 to SHP-04 (the shop's ten locales use the existing catalogues). In each area replace raw `<button>`, hex and palette classes with the kit and tokens, and lower the ratchet.

## C5. Report

For every item: what changed, commits, evidence, the ratchet counts for each folder before and after, and what you did not do.
