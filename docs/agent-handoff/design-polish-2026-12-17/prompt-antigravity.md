# Antigravity: learners on web and phone, the phone app for every role, and access QA

From the lead. Read `SHARED-BRIEF.md`, `README.md` (the contract in section 4 and the journeys in section 5), `roles/learner.md` and `roles/system.md` first, and the phone parts of `roles/family.md` and `roles/educator.md`; every rule there holds. Push to `integration/design-polish-2026-12-17` only. Report in `report-antigravity.md`. Revised 2026-12-18: your lane now covers every learner journey on both platforms, and the phone app for every role.

## Your lane (paths you may change)

- `apps/web/src/components/{learner,learning-experience,lesson,discovery}/**`, `components/prelearner/**` except `PreparationInvites.tsx`, the learner-facing parts of `components/brain/**`, and the learner PIN pad and profile tiles (`LearnerProfileForm` and the files only it uses)
- `apps/web/src/app/{learner,student,quiz,discovery,discovery-preparation}/**` and `app/(auth)/signin/learner/**`
- `apps/mobile/**` (every role; Maestro flows run locally only)
- `packages/nav-registry/**` (web and phone destinations for every role), `packages/studio-slices/**` styles, `packages/brand/**` theme sources (regenerate, never hand-edit generated files)
- Focus, keyboard, touch-target and state behaviour anywhere in `apps/web/src/components/**`; touch another lane's CSS only for target size and focus visibility
- New checks: `e2e/tests/ui/design-polish-*.ui.spec.ts` (the `.ui.` is required)

Not yours: the shared kit's API and the workspace frame (Codex; you build the learner variant from its parts and the phone twins of the kit), admin consoles and platform-admin (Devin), switch definitions, manifests, workflows and baselines (lead).

## A0. Now, no gate

1. **No scores on learner screens (LRN-02, D11).** Remove percentages, points, mastery-coloured text and XP from the quiz runner and list (web and phone), the supports page and both finish screens. Say "Done, sent to your teacher" or the equivalent from the catalogue.
2. **Stop the design swapping under the learner (LRN-03).** Decide the learner-stage switch once per session on the server, pass it down, never fall back to the old design on a failed fetch, and apply a change only at the next session (web `useLearnerStageFlag`, `TodayGate`, `LessonShellClient`; phone `LearnerHome`, `TutorStage`). Do not change the switch's definition or any manifest. The lead reviews this commit before it is accepted.
3. **Learner anatomy and failures (XR-02, XR-03).** Nothing above the greeting on Today (the Discovery block and the helps banner go below it); `error.tsx` and `loading.tsx` in the learner area that keep the learner frame; a learner failure card in plain words.
4. **Approved values (rule 6).** Inter instead of the hard-coded Manrope and DM Sans on the phone and in the web stage and preparation CSS (LRN-12); focus `#1649AD` in place of the violet, grey and tutor-coloured rings (LRN-11); no logo violet `#7C3AED` on buttons (LRN-06 colour); kindergarten, Homework, Studio slices and the Discovery player on the D1 tokens instead of cream, forest, Georgia and their own violets (LRN-05, LRN-13 colours); on the phone, ink adult actions through `ACCESS.adultAction` / `WORKSPACE.actionBg` in `MobileButton`, Billing, CareTeam and IepCreate (EDU-15, FAM-06).
5. **Target sizes.** Learner controls at least 64 px (LRN-10); adult controls at least 44 px of hit area across the web (DP-05, EDU-13), enlarging the hit area without changing the drawn size where the look would change.
6. **Phone parity with decisions already made.** Remove the streak chip and the large overall percentage from the parent phone screens (FAM-05, D15 choice 11); send an accepted parent invitation to the family home, not the adult workspace (FAM-02).
7. **Words.** The English in code on learner screens into the catalogues (LRN-14) and the copy in LRN-15 rewritten for a child, with the lead's glossary once P10 is answered.
8. **Checks written now, against today's behaviour.** For each journey in `README.md` section 5 that runs locally, a check in `e2e/tests/ui/design-polish-journeys.ui.spec.ts` that walks it and asserts the contract's testable rules on every step: the title comes first and there is one `h1`; every action has a visible focus ring with 3:1 contrast and is reached by Tab in reading order; hit areas of 44 px (64 for learners); no failure rendered as zero or an empty list; the frame is present on loading and error. Keep the first version's checks: a loading button sets `aria-busy`, keeps its width and ignores a second click; the public menu opens and closes with Enter, Space and Escape and returns focus; the sign-in button is reachable at 390 × 844 without passing the role list. List the expected failures in your report, not with `test.fail`.
9. **Narrow, zoom, right-to-left.** Capture the public home, families page, sign-in, the gallery's button card and each role's home at 320 px, at 1280 px with 200 % zoom, and in Arabic at 390 px. Report every label that breaks mid-word, overflows or clips (DP-15) and propose the CSS fix; the owner of the file applies it.

## A1. The phone kit and the learner theme (after Gate P)

1. Native twins of the kit in `apps/mobile/src/components/mobile-foundation`: an adult and a learner `Button` with the web's variants, sizes and states (pressed on `Pressable`, disabled without a dashed edge, loading with `accessibilityState={{ busy: true }}`), the field kit, `Card`, `Notice`, `Toast`, one state kit (merge `StateKit`, `MobileState`, `ResultState`, `HomeKit`), `Badge`, `Tabs`, `SegmentedControl`, `Stepper`, `PageHeader` and the two frame headers.
2. Move the five `Button`s and the specialised ones (`KitNativeButton`, `GradientButton`, `BandActionButton`, `OutlineButton`) onto it, one screen group per commit, with captures on an iPhone 15, a Pixel 8 and a tablet.
3. If the owner answers P7 "yes", retire the grade-band colour themes and the theme picker in the learner drawer (LRN-01); age changes type size, target size and density only.

## A2. Learner journeys (Phase 2)

Walk the learner journey in section 5 on both platforms and close LRN-04 to LRN-09 and LRN-16 to LRN-17 on the way: subjects, not tutors, with the Cloud Coach as the one character (D12, decided, so the structure can start now); kindergarten through `LearnerStageFrame` with `band="early"`; one learner button; one Help with D12's closed set; one back pattern, the logo in the header, one progress display; the same four destinations plus Calm on web and phone from the registry, leaving through the grown-ups screen on both; a learner frame built from Codex's frame parts that does not stretch a phone tab bar across a desktop screen.

## A3. The phone for every other role (Phase 2)

Bring the parent, caregiver, teacher, therapist and facilitator phone screens onto the native kit, in the order of section 5. Set each role's destinations in `packages/nav-registry` so web and phone match (EDU-04, FAM-03; Codex proposes the educator and family sets, the owner's glossary names them). Give the phone the IEP structure Codex settles on the web (EDU-05) and the onboarding stepper the web uses (FAM-09).

## A4. Selection, focus and the journeys again (after Codex's C2)

Check every segmented control, chip, tab and toggle on web and phone for `aria-pressed`, `aria-selected` or `aria-checked` as fits, arrow keys for tabs and segments, and a selected state that does not rely on colour alone. Re-run the journey checks and turn the expected failures green.

## A5. Report

For each item: commits, the checks added and whether they pass, captures, the ratchet counts in your folders before and after, and anything Codex or Devin must change.
