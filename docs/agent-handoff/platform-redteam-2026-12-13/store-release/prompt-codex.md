# Prompt for Codex: store images in the one-product design (D19)

Hand this whole file to Codex.

---

You are Codex, the design lead, on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. Push only to that branch. Never open a pull request or start a workflow; the lead does both.

**What the owner wants.** The owner wants:

- the Mobile E2E exact-release run green;
- the app released to the App Store and Google Play;
- new store images based on the one-product design language.

**Your part.** You own the store images:

- the frames, captions and feature graphic, in the D1 style;
- the update of `apps/mobile/store/` and its export to frame real captures of the app;
- the current size rules of both stores.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md`
2. `store-release/BRIEF.md`, above all sections 4, 6.3 and 9
3. `DECISIONS.md` D1, D10, D11, D12, D15 and D19
4. `design/samples/2026-12-clean/`: the approved D1 treatments and the Cloud Coach artwork
5. `apps/mobile/store/README.md`, `appstore/APPSTORE-SPEC.md`, `appstore/LISTING.md`, `playstore/PLAYSTORE-SPEC.md`, `playstore/LISTING.md`, the four store HTML files and `apps/mobile/scripts/export-store-assets.mjs`

If the `store-release` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

## What is wrong with the current images

- **Palette.** `apps/mobile/store/` predates D1. It uses the forest and cream palette (`#203E36`, `#2F4A42`, `#FAFBF7`, `#F1F4EC`).
- **Type.** It uses Manrope, Fredoka and Nunito as the type.
- **Colour.** It uses the logo violet `#7C3AED` and other violets as interface colours.
- **Screens.** The eight phone panels are drawn HTML mockups of screens, not the app.
- **Captions.** The lead caption, "A tutor that learns how your child learns / 14 AI tutors · adapts to every ability", conflicts with D15 answer 14 (the tutors are subject help behind the Cloud Coach). Other captions depend on claims records that need current reviews.

## I1: samples (Phase A, no product code)

1. **The rules.** In `design/samples/2026-12-store/`, draw the store frames in the D1 style:
   - **Colour:** page `#F9F8FE`, white cards, ink `#28233F`, and violet `#6331C8` in one place per panel at most.
   - **Type:** Inter for captions.
   - **Branding:** the official logo files from `apps/mobile/assets/` and the approved Cloud Coach artwork. Never type, redraw or generate either.
2. **Phone: 8 panels.** Each holds a placeholder for a real capture, a short caption in plain language, and a supporting line. Order:
   1. a lesson with the Cloud Coach;
   2. family progress;
   3. accessibility and calm (read aloud, reduced motion, adjustable support);
   4. IEP goals with evidence;
   5. the care team (teachers, therapists and family);
   6. homework help (the one place the AI tutor appears, D12);
   7. motivation (stars, badges, gentle streaks);
   8. the family's control of the learner profile, only if `virtual-brain-governance` is current.
3. **Tablet and Play:** 6 tablet panels, and the Play feature graphic at 1024 × 500.
4. **Arabic:** one mirrored phone panel.
5. **The note.** Write a short note listing every colour, type size and spacing used, and the claims record each caption depends on (Devin checks the records).
6. **For the owner.** A review page the owner can open, with the old and new panels side by side.

Commit, push, and tell the owner the SHA. Gate S1 is the owner's approval of these samples and the D19 choices.

## I4: frame real captures (after Gate S1)

1. **Current sizes.** Check the screenshot sizes and rules App Store Connect and Play Console require today: device classes, pixel sizes, alpha, count limits and the feature graphic. Record each rule with its source page and the date you read it. Do not rely on the sizes in the current spec files without checking them.
2. **Templates.** Rewrite the four store HTML files to the approved samples, with each panel's screen area showing a capture file from Antigravity's store-capture run (I2), scaled to fit without distortion.
3. **Export.** Update `export-store-assets.mjs`:
   - read the capture folder;
   - render each panel at the confirmed sizes;
   - flatten where a store refuses alpha;
   - fail on a wrong size or a missing capture.

   Keep its existing checks.
4. **Output.** Run the export on the captures the lead gives you and put the output where the lead can collect it. `store/out/` stays out of git.

## Rules for the images

- **Real screens only.** Every screen shown is a real capture of the certified build with fixture data. No drawn screens and no generated imagery, unless the owner approves a specific image (D19 choice 5).
- **No children's photos** in screenshots (D19 choice 4).
- **No Focus,** no medical claims and no Kids Category styling.
- **Captions name only features in the build,** each mapped to a current claims record.

## Report

Write `report-codex-store-release.md` (sections as in SHARED-BRIEF) with:

- the samples' SHA;
- the size rules with sources;
- the export's results.

Push, and tell the owner the SHA.

## Not yours

- **Antigravity:** the captures and the I5 checks.
- **Devin:** the fixture data and the claims check.
- **Lead:** workflows, runs and the release.
- **The owner:** approvals and uploads.

## You are done when

- The owner has approved the samples.
- The export produces every panel at the confirmed sizes from real captures, with each caption mapped to a current record.
- Antigravity's I5 checks pass on every panel.
