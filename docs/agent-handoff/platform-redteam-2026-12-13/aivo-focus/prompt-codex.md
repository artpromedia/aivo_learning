# Prompt for Codex: the design of Aivo Focus (D17)

Hand this whole file to Codex.

---

You are Codex, design lead on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`.

**What the owner wants.** The owner said Aivo Focus, the lesson lock, has been one of the key failures when pushing code. They want it fixed in design, in function and end to end on web, iOS and Android.

**Your part.** You own the design and the visual layer of every Focus surface, learner and adult, and their catalogue copy. Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md`, including the D15 lanes and, once the lead adds them, the D17 lanes
2. `aivo-focus/BRIEF.md` in the same folder
3. `evidence/aivo-focus.md`, then `evidence/aivo-focus/design.md` in full (the screen map in section 1 and the sample list in section 2a), and in `function.md` the findings that name you: FF-03, FF-04, FF-08, FF-09, FF-14 and FF-15
4. `DECISIONS.md` D1, D10 to D13 and D15. In `one-product/BRIEF.md`, the family shell in section 3: four destinations and an account menu
5. The approved samples in `design/samples/2026-12-clean/`, above all `lesson.html` (its help row and state cards), `ADULTS.md`, `parent*.html` and `email.html`; and the D14 admin samples in `design/samples/2026-12-admin/`
6. `lead-status.md`, for your order

## What you will find

- **No sample.** No Focus screen has a D1 sample. The only drawings predate D1 (FD-06).
- **Learner cards.**
  - They break the learner rules: 48 px targets, 12 to 16 px text, violet focus rings, and a minutes countdown on the chip that is also read aloud (FD-07, FD-08).
  - The leave card hides the Calm corner and Get my adult behind an extra tap, has no talk board, and tells the learner to "use emergency help" with no such button (FD-09).
  - The wording uses system words ("Quarantined", "Adult release"), mixes "adult" and "grown-up", and has emoji the screen reader reads aloud (FD-10).
  - There is no waiting, refused, timed out or ended state (FD-11), and no symbol-first variant (FD-12).
- **Adult screens.** They carry raw palette classes, hex values, violet selected chips and violet rings (FD-19). The parent row says "asked to unlock 0 ago" whatever happened (FD-01). Device release is one tap (FD-14).
- **Other surfaces.** The iOS shield, the Focus emails, Focus Ops and the district console diverge too (FD-20 to FD-22).

## Phase 0: stop the harm (existing tokens, no gate)

Each item needs a test that fails on the base.

- **F4 (FF-03, FD-01).** Split the parent's browser row. The "asked to unlock" clause appears only when `releaseRequestedAt` is set, as its own line with a plural minute unit, in ten locales. Antigravity checks the logic test.
- **F5, screen half (FF-04).** The policy card offers only the release roles that have a route and a screen today (parent). Teacher and school or district admin leave the choices until the owner answers choice 4. Devin changes the contract default.
- **F6, copy half (FF-02, FD-02).** Until alerts are delivered, three strings say what is true, in ten locales:
  - the strict option, for example "Leaving through the lesson needs a grown-up. If the tab is closed, you see it in your Focus Center";
  - the learner's strict body, calmer and without explaining how to escape;
  - "We let your grown-up know", which becomes "Your grown-up will see your ask in Aivo".
- **F9 (FF-14, FD-09).** Get help now (to the Calm corner) and Get my adult go inside the guard card and the Focus state card, as in `lesson.html`'s help row, using existing tokens. The `unlockFailed` copy points to the button that is now there.
- **F13, copy half (FD-05, FD-04, FF-09, FD-17).** With the lead, who owns the claims registry, reword what is false today, in ten locales:
  - **The FAQ's emergency exit:** until it exists, say that emergency help is always one tap away and reaches an adult.
  - **"No shared master passcode":** true only after the owner answers choice 9.
  - **The two pinning sentences:** make them one true sentence. Pinning can be left with the device's unpin gesture.
- **F15, web (FD-14).** Releasing a device session uses the same confirmation dialog as the browser unlock, naming the learner and the device. Antigravity does mobile.

## Phase A: samples (no product code)

Put the samples in `design/samples/2026-12-focus/**`, following the D15 sample rules: embed the official logo, and run `node scripts/ci/check-official-logo.mjs` before pushing. Draw at 390, 834, 1112 and 1440 px and in Arabic, with phone and tablet frames for iOS and Android.

**Learner.** For each, draw the four grade registers, low stimulation, a symbol and AAC variant, a switch scan order and the pre-symbolic variant:

1. Focus starts, including how the Android pin dialog and the iOS shield setup are framed.
2. A calm header indicator with no countdown, and the details sheet.
3. The leave card, ordinary and strict. It carries Get my adult, the Calm corner, the talk board and Break, and a Cloud Coach pose for "getting your adult".
4. Asked, waiting, no adult on file, could not send, already asked.
5. The adult's answer: yes, not yet (pending choice 7), no answer yet.
6. Session ended: time up, lesson done, an adult ended it.
7. Offline, reconnecting, could not check.
8. The iOS shield, with the logo asset, and an ask that works or no ask button.
9. Native: a degraded lock, recovery, and a device that cannot run Focus.
10. The emergency exit on a device, pending choice 10.
11. The Pad lock indicator showing its real mode.

**Adult.** Draw web and mobile:

1. Focus placed in the D15 family shell as choice 15 recommends:
   - settings, devices and pairing in the account menu;
   - a live session or an open request on Home, under things to decide;
   - alerts in Messages.

   For each platform, show what it blocks and what it does not.
2. The policy, including strict and the release roles that exist.
3. Pairing and learner-device setup, with every failure.
4. Live status with a last-confirmed time; "Last seen" for a stale heartbeat; a loading state.
5. A request inbox and alerts (in-app, push, email), with approve (with a confirmation), not yet and timed out.
6. Device release with a confirmation, its failure and the recovery code.
7. History.
8. A teacher class view, pending choice 4.
9. The caregiver view, pending choice 8.
10. Billing: the add-on, purchase, store purchase, pending, failure, cancel. Focus emails on the `email.html` pattern, with no learner name in the subject.
11. District fleet and policy, and platform Focus Ops with browser sessions, on the D14 admin parts.
12. The public `/focus` page in both states (available, unavailable), the pricing card and help articles.

Add an `index.html` and a `README.md` naming the finding and BRIEF section each page answers, and the owner choice it waits for.

**Design rules.**

- **Visual system:** D1, with ink adult actions, violet only in the learner Start and at most one other place, the blue focus ring and Inter.
- **Learners:** 64 px targets and 18 px text; no countdown or timer; one adult word ("grown-up" for young registers, "adult" for teen); no emoji the screen reader reads.
- **Honesty:** every status is true. A sample that shows "alerted", "locked" or "asked" shows the state where it is not true beside it.
- **Not in the samples:** a streak, a learner name in a subject line or URL, a tutor as a character (D12), template assets.

## Phase B: build (after the gate)

Build in the order BRIEF section 6 gives. Build new files beside the current ones, behind the existing Focus flags.

1. **Learner surfaces** on web, and their mobile look with Antigravity:
   - the chip without minutes;
   - the leave card and details sheet with the help row;
   - every state from the samples;
   - the symbol-first variant;
   - the iOS shield's strings and look.
2. **The parent Focus Center** in the D15 shell, on web, with Antigravity on mobile:
   - placement per choice 15;
   - the request inbox;
   - live rows with last-confirmed times;
   - the token pass on every Focus component (FD-19), and lower the ratchet counts in the same commit.
3. **Platform admin Focus Ops and the district console** on the D14 parts, with browser sessions once Devin's read lands (FD-21).
4. **The public page, pricing card, help articles and Focus emails** (FD-18, FD-22). All strings go into the catalogues in ten locales. The nine machine-translated strict and presence strings are retranslated and reviewed (FD-10).

## Reports

Append to `report-codex-aivo-focus.md` at the end of each phase, with the SHARED-BRIEF headings. Include screenshots of every sample state, and the commands with their counts.
