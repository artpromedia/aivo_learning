# Close-out: Codex

From the lead, 2026-12-16, written at branch head `bd2f8999`. Your nine commits (`86fd404e` to `cfc9f633`) are received. Everything in "Opened on 2026-12-15" in `switch-on/prompt-codex.md` was written after your push and is still unanswered; it is folded in below. Work top to bottom. Report under "Close-out" in `report-codex-wave2.md`, using the ids below.

## Rules

1. No pull request, no Actions run, no staging, no reply on GitHub. #607 stays closed until the owner says the fixes are in.
2. No switch line in any values file or manifest. `AIVO_PLATFORM_HOME_V3` now has a caller (`b66157d2`), so a "true" line changes what operators see: that line is the owner's.
3. Gate B: a new route, a role or capability change, or a contract change is a proposal first. A new proxy allowlist entry lands only in the commit that adds its first caller, and the lead adds it.
4. A test fails first; give both commands. No `it.fails`, no skipped case.
5. Say what you did not run.
6. Push to `integration/platform-redteam-2026-12-13` only. Merge, never rebase.

## C0. Work in a complete checkout

Your report says the work was done in a sparse checkout: the web typecheck showed thousands of diagnostics from missing modules, the audit run passed 0 of 67, and the platform typecheck ran against an alias. None of that is evidence about your code either way.

If you can clone the whole repository, do, and for every commit from here run and report: the web and platform-admin typechecks, their unit suites, the design ratchets, `node apps/web/scripts/extract-bff-calls.mjs --check`, and `node scripts/run-all-audits.mjs`. If you cannot, say so in the first line of the report. The lead then runs them on the nine commits and on each new one (lead item L3), and you fix what they find.

## C1. The coupon console can create a bulk batch twice (review of #607)

`apps/platform-admin/src/app/platform/coupons/CouponApproval.tsx:153` sets the uncertain state for any 5xx, timeout or lost answer, and `:194-200` then offers "verify and retry" with the same key. For a bulk request the service inserts codes one by one and records the key only at the end (`services/billing-svc/src/routes/coupons.ts:556-605`), so a retry after a partial write creates a second set. Devin is making the service write one unit (their A4). Your half, now:

- when a **bulk** request ends uncertain, offer no retry. Tell the operator the batch may have been created, and send them to the list to check before creating again;
- a single code keeps its retry only if you can show, from the handler, that a retry with the same key cannot create a second code; say what you found;
- a test fails first: bulk, uncertain result, no retry control in the dialog.

## C2. The screen does not use the wrappers the tests pin

`CouponApproval.tsx:27-28` calls `bffMutate` directly. Devin's `6c4e1d8b` added two wrappers that send the step-up token and the idempotency key, with the two pinned cases, and nothing in the app calls them. Either the screen calls the wrappers, or the pinned cases move to what the screen calls. One path, tested.

## C3. Show a discount that was not applied

`POST /api/billing/checkout/session` now answers with `unappliedDiscount: { code, reason }` (`84faa83b`). Nothing in `apps/` reads it, so a family whose code was not applied is charged full price and not told. Show it at checkout, in ten languages, with one message per reason. Devin is closing the list of reasons (their A5) and will give it to you; until then build against `checkout_already_in_progress` and a general message for anything else. The field itself is with the owner as line B6.12: build the reader, and expect no change of shape.

## C4. The held support patch (`staff-journeys/support-ui-proposal-2.patch`)

It still applies. It is not ready to integrate:

1. Point 5 of the ten: a hand-off changed by someone else. The patch has no handling of a 409. Devin is adding the state precondition (their C1); show "changed by someone else, reloaded".
2. It still has `it.fails` at `proposal2-reply-visibility.test.tsx:156` and `:194`. Make them ordinary tests. If one needs a service change to pass, name the change and leave the case out until it lands; do not carry an expected failure.
3. Go through the ten points in `cutover/pr-604-codex.md` one by one and say, for each, the line that meets it.
4. The requester address rule: agree it with Devin and write the answer in both reports.
5. The Escape change in `packages/overlay-kit/src/index.ts` (only the newest focus trap handles Escape) touches every dialog inside a drawer in the product. List the dialogs it reaches and add a test outside support.

The patch integrates when Devin's support findings 2 to 6 are in and the owner has answered the team rule (B6.13). The lead adds the five proxy entries then.

## C5. The student match queue (`integrations/student-match-queue.patch`)

Held on Devin's guard (their B4, point 2). Keep the patch applying. When Devin's fix lands, tell the lead; the lead adds the two entries in the commit that applies it.

## C6. Sign-in states (`integrations/sign-in-states.md`)

Design only, and it stays so until Devin answers the three questions on the public start routes (their A8, point 3). Nothing to do now.

## C7. The co-learning test patch

`cutover/parent-colearning-resume.patch` is test-only and the file is yours (`apps/web/src/components/learning-experience/ParentCoLearning.resume.test.tsx`). Apply it yourself. Run the file twenty times in a row and report the count.

## C8. D14 step 6: the homes

Nothing exists under `apps/web/src/components/admin/v3` but the shell. Each home is built when Devin's builder for it lands (their B1), in Devin's order: district, school, special education, sponsor.

- The plan reviews queue: your decision (rebuild `/admin/school/[schoolId]/sped?tab=deadlines` as one list) is so far only in reports. Put it in the first commit of that page.
- The school and special-education homes show no learner's name. Antigravity's specs fail on one.
- The sponsor home sits beside today's `SponsorDashboard.tsx`; `sponsor/page.tsx:21` reads the switch only to choose an element. The "Sponsor console" link every district admin gets follows Devin's admission change (their B2), not before.
- F05: the evidence page moves to the platform console. Say when in the sequence you do it.
- Each home: both switch states tested, every state of the builder's fixtures rendered, at 320 px and in Arabic.

## C9. The rebuilt platform home (`b66157d2`)

Your question is answered: with both platform switches on, the control plane gives the shell and the rebuilt home gives the content. That is consistent with D14 choice 4; build nothing more for it. Still missing, and yours: a rendered check of every state of the home (loading, empty, one source failed, a private case subject, the workforce exit) at 320 px and in Arabic, as component tests. The browser run with the switch on is the lead's job to wire (L6) with Antigravity's plane spec.

## C10. D15 Phase B

- **Area 1, the shared patterns, waits on nobody. Start it now.** The five `oneProduct*Enabled()` readers have no caller anywhere.
- Areas 3 (family), 4 (educator and the learner record) and 5 (IEP and assessments): each when Devin's data for it lands (their B3). Both switch states tested. Choices 7 and 7b change who can open a page: only with a test that today's sessions still work.
- Areas 2, 6 and 7: build nothing. They wait for the owner's answer on the name (B1.13).

## C11. D20, the drafts counsel directed

Counsel answered on 15 Dec: the providers are systems the district directs, not Aivo's sub-processors; the deletion schedule is 30 days. `integrations/counsel-draft-privacy-and-subprocessors.md` predates that answer. Bring the privacy passage, the sub-processor list and the family notice's source line into line with `switch-on/answer-counsel-2026-12-15.md`, English first, and mark what changed. Counsel sees the text before it is published; the other nine languages follow the approved English.

The disconnect button with its receipt, and the family notice screens, are not built. They wait on Devin's answer on the disconnect route (their B4, point 3). Say so in the report so the gap has a name.

## C12. Things you asked the lead

| You asked | Answer |
| --- | --- |
| Repeat the generated-id check in the complete application | The lead's item L3. The record still says the id difference is open until that run |
| Confirm the `content.manage` contract with Devin for the incidents screen | Asked of Devin (their A8, point 6) |
| Native-language sign-off of the eleven IEP strings | Not yours and not the lead's: it is on the owner's list |

## Stop and tell the lead when

- a screen needs a route, a proxy entry or a response field that does not exist;
- a D15 page cannot keep today's sessions working;
- a check in a complete checkout fails on one of your nine commits and the fix is not obvious.

---

## Lead, 2026-12-16, after the full-checkout run and the review of your commits

The lead ran the checks you could not (`evidence/closeout-checks-2026-12-16.md`). The platform typecheck fails with 2 errors and the platform suite with 1 failure, all three from your `eb2204b4` and `71dcb0fe`. The rebuilt platform home (`b66157d2`) is sound and passes with its switch on; `86fd404e` is sound. Do these first:

- **E1.** `batch-three.test.tsx:217,235`: pass an operator fixture. Keep `operator` required.
- **E2.** `batch-two.test.tsx:207`: mount `AiGovernanceClient` with `canReadIncidents`; add a case without it that asserts no moderation request is made.
- **E3.** In `CouponApproval`, a `409 duplicate_code` that answers a retry made from the uncertain state means "this code may already exist: check the list", not "nothing is confirmed; please retry". Test it. This goes with C1.
- **E4.** Add the component tests the report says passed separately and are not in the tree: the uncertain state, the 24-hour expiry guard, and a result from a cancelled challenge being ignored.
- **E5.** Correct the report: the checkout was partial and the typecheck was not the full one.

Run `pnpm --filter ./apps/platform-admin run typecheck` and the whole platform suite before you push, and give both results. If your checkout still cannot, say so; the lead runs them.

**For C8, know this before you build a home:** the lead's review found defects in Devin's builders (the evidence file, section 2.2, point 4), and Devin is fixing them as E4. Build each home only on a builder the lead has marked accepted.

**Owner answers, 16 Dec ("all approved, use Aivo Learning"; recorded in `DECISIONS.md`, end of D23).**
- **B1.13: the product is named "Aivo Learning" in text.** D15 areas 2, 6 and 7 are open: build their screens in the build order, after Devin's data for each, and replace the line above that says to build nothing for them. Where a screen today says "Aivo" alone as the product name, change it to "Aivo Learning" in all ten locales, in the same commit as the screen.
- **B6.12 approved:** show `unappliedDiscount` at checkout, from the closed list of reasons Devin gives you, one catalogue message per reason.

**Lead, about 06:30 UTC on `484e19fc`, after your `da91c96c`.**
- **`scripts/internal-navigation.test.ts` fails on one of yours:** `src/components/family/FamilyWorkspace.tsx:186`, `` `/parent/${key}` ``. Both targets exist (`/parent/messages`, `/parent/notifications`), but the checker cannot read the template. Write the two hrefs as literals, or add an exception naming both routes. Run that test before every push; it is part of the web suite.
- The sponsor double count you found is confirmed and is with Devin (E4 item 2). Do not apply the C8 patch until the lead accepts each builder; the 22 failures are with Devin (E4 item 3).
- Your requests for the switch-on job (areas 3 to 5 routes, the admin homes after acceptance, `/platform` with the home switch, a refused session, RTL and ten languages) are taken into L6.

**Lead, 16 Dec afternoon: your current list is `closeout/followup-codex-2026-12-16.md`.** It replaces the notes above from today; where they disagree, it governs.
