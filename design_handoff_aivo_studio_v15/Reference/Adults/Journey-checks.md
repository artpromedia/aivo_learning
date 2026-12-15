# Journey checks

## [J1 · Set up a learner](https://aivo-studio-design-review.iamofem1.chatgpt.site/family/#j1)

1. Open the sample email link. Confirm the example learner’s details, then choose Aivo Free, Aivo Pro or Aivo Premium. To see the teacher and therapist invitation examples later, choose Aivo Premium.
2. Select **Start parent assessment**. Complete education context, strengths, communication and access, regulation, family priorities, primary communication, device use and response method. Choose an AAC device and switch access to reveal follow-up questions. You can also use **Review a filled example**. This prepopulates fictional answers. It never submits or attests for you.
3. Switch to Learner while the assessment is still a draft. Discovery must remain closed. Return to Parent, edit any answer, attest and submit. Under **Preview submission conditions**, try a failed sync or a pending sync.
4. Pick optional contributors or continue with your assessment alone. A requested guardian response defaults to required. Try a parent or teacher IEP upload and review each statement, or skip the record.
5. Review the separate guardian disclosure. **Not now** pauses Discovery. If you agree in the example, check the readiness result. A response marked required must arrive before an invitation can open. Use the labeled sample controls to simulate a response and recheck readiness.
6. For the proposed math observation, compare the reports you entered on the parent review and the teacher and caregiver examples. Check readiness again after each response. Compare the first activity with one based on the parent report alone. Optional responses can stay pending.
7. Review the invitation and open the learner view. The learner can ask for more information, decline or choose a response method, read-aloud and an interest world. Voice capture has a fallback in this preview.
8. Complete the adaptive scenes. Compare an unequal share with an equal share. The next activity should change. Hand back to Maya. The profile appears automatically. Review reported observations, independent and supported evidence, the suggested starting activity, and unmeasured subjects. The direct [profile link](https://aivo-studio-design-review.iamofem1.chatgpt.site/family/#profile) shows a labeled fictional example in a fresh tab.
9. Correct a family observation or request a revision. Confirm the current profile and approve the learning setup separately. Enter only the displayed practice PIN twice. Invite the team or reopen the same profile from Home.

### [Existing IEP or 504](https://aivo-studio-design-review.iamofem1.chatgpt.site/family/#iep)

Try the parent or assigned teacher route using the built-in fictional plan. Check that the teacher cannot approve it. Leave one statement undecided, correct another and include the two-choice accommodation. Confirm only after every statement has a decision. Check readiness and the profile. A family-only learner has no assigned district teacher. A selected local file never produces a real extraction.

### [Family invitations](https://aivo-studio-design-review.iamofem1.chatgpt.site/family/#invitations) and [district invitations](https://aivo-studio-design-review.iamofem1.chatgpt.site/family/#district)

Verify the co-parent in a separate step after acceptance. Check Aivo Free, Aivo Pro and Aivo Premium limits. In the district example, invite Maya and confirm her roster match. Grant her permission to invite a caregiver, then open her view. Try an assigned support teacher and compare a different school. Broader co-teaching and delegated caregiver invitations remain proposed permissions.

**Prototype verification.** The 390 px test went from teacher submission through parent review to a live sequence of four example actions, an automatically generated profile, two approvals, practice PIN and Home. Reopening the profile retained those actions in the same tab. Separate tests covered family and school invitation permissions, assessment readiness, file metadata validation, supported attempts and review errors. These are browser and local prototype checks only.

### Repository cross-check

Reviewed main at [968c6514](https://github.com/artpromedia/aivo_learning/commit/968c65146efb15f83afe0ce67d05d1ebb1875392). The preview uses the parent instrument from that revision. The separate math observation and the combined opening rule are design proposals. It contains no live account or payment connection, legacy draft migration, document upload or service writes. The learner and district are fixed examples. An in-tab draft and simulated service outcomes let you inspect ordering without entering real family details.

- [Plan catalog](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/packages/billing-entitlements/src/plans.ts#L150-L222) and [mobile onboarding](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/apps/mobile/src/screens/Onboarding.tsx#L65-L82).
- [Parent questions and required answer rules](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/packages/prelearner/src/constructs.ts#L685-L746) and [submission gate](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/apps/web/src/app/onboarding/assessment/submit-gate.ts).
- [Contributor policy](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/apps/web/src/lib/onboarding/contributor-step.ts), [record review](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/apps/web/src/lib/onboarding/official-record-station.ts) and [Discovery consent and access](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/apps/web/src/app/onboarding/baseline-adaptive/AdaptiveBaselineRunner.tsx#L322-L389).

## [J2 · Decide on a proposal](https://aivo-studio-design-review.iamofem1.chatgpt.site/family/#j2)

Compare the two evidence sources. Try editing the proposal, then review and confirm a one-lesson trial. Switch to the learner and start the lesson preview. Return to each authorized adult to compare what changed. For Jordan, try the reduced-choice math example.

**Observed in the prototype.** Maya could approve the reading trial at 0.8×. The change took effect when Sage’s lesson opened. A separate completion check returned the trial to the usual speed. The integrated test browser displayed the text fallback when voice output was unavailable. Audio quality and timing remain unverified. Withdrawing consent for Jordan blocked both proposal routes while Alex retained access.

## [J4 · Get my adult](https://aivo-studio-design-review.iamofem1.chatgpt.site/family/#j4)

Start in a lesson and use **Get my adult**. Simulate an offline request and inspect the learner message before retrying. Compare the inbox and learner views after delivery. Respond, record a check-in, then confirm closure. Repeat in the [family-only example](https://aivo-studio-design-review.iamofem1.chatgpt.site/family/?mode=family#j4).

**Observed in the prototype.** Queued and delivered had different messages. An answer kept the request open until a check-in was recorded. The sample follows the active relationship. A linked class can have a school recipient during home learning. The unlinked household shows only the parent. Production routing still needs verification.

## Additional checks and limits

In the earlier review, all 28 original screen-map entries opened in the 390 px preview. At 820 px, pausing the caregiver blocked the conversation and removed that role from the change preview. Focused checks covered draft corrections, holiday date validation, hand-back with a practice code, Spanish plan examples, consent, sample export and narrow layouts.

These checks cover browser interactions and individual examples. They do not establish conformance with WCAG 2.2 AA, complete translations, assistive technology support, native mobile behavior, real authorization or production journey success. The shared state selector demonstrates generic recovery screens. It does not simulate every service failure separately.
