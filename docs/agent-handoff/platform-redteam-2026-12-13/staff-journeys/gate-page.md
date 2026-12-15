# D18 gate page: what the owner approves before Phase B

**Answered on 2026-12-14: the owner approved the samples, accepted the lead's recommendation on every proposal, and accepted all four recommendations in section 4.** See `../DECISIONS.md`, D18 "Answers". Phase B is open.

Written by the lead on 2026-12-14, on integration head `d78af7fc` and later. The fourteen choices are already answered (`../DECISIONS.md`, D18 "Answers"). This page covers what is left for the gate: the samples, the twelve Gate B proposals, and the plans. Nothing here is built.

## 1. The samples (Codex)

**Recommendation: approve as the design for Phase B.**

- Where: `design/samples/2026-12-staff/`. Open `sizes.html` from a local checkout; no build or server. The README lists a path to try for each team.
- 24 views, English and Arabic, with Ready, Loading, Empty, Partial, Failed, Denied and Read-only states.
- **What the lead checked:** all 24 views loaded at 1440 and 390 pixels wide, in English and Arabic (96 loads): no script error, no sideways scroll, the official logo present, no red band, Arabic right-to-left. The lead looked at the support case, the finance approval and the sales lead at 1440. Codex's inventory check passes.
- **What the lead did not check:** every state of every view, tablet widths, a screen reader, contrast, or the samples against `BRIEF.md` 3.4 line by line. Codex reports 1,344 layouts passing its own script; the lead has not re-run that.
- The samples show the adopted answers: one sign-in behind Cloudflare, the content seat, maker-checker with the USD 500 line, hand-offs, Care without a support view.

## 2. The twelve proposals (Devin)

Each is one page in this folder, `proposal-d18-<topic>.md`. Every one adds database columns or tables, so every approval below is also an approval of that migration under rule 9. The lead checks migration numbers against the branch when each is built.

| # | Proposal | Lead's recommendation | Condition or open point |
| --- | --- | --- | --- |
| 1 | Support intake | **Approve, first** | (a) The proposal makes the help center report unhealthy when it has no database. Production has none today, so this part ships only after the help-center settings are deployed, or the site goes down. (b) It names settings (`HELP_CENTER_DB_URL`, `ADMIN_SVC_URL`) that differ from the ones the help center reads (`DATABASE_URL`, `SUPPORT_SVC_URL`); use the existing names. (c) It states a 24-month retention for support cases, which the owner has not decided; see section 4 |
| 2 | Support reply, fixes and hand-offs | **Approve** | MFA reset needs step-up and never targets a staff account, as written. A failed email shows as failed |
| 3 | Case basics and counts | **Approve** | The migration numbers existing cases in creation order; the lead checks the backfill on a copy first |
| 12 | Account lookup and support view | **Approve** | Care gets masked results and no support view, as written. The parent's consent decision is a new customer-facing screen on web and mobile: Codex samples it before it is built |
| 4 | Sales lead and outreach core | **Approve with one change** | The proposal lets Finance read a lead's email and message. Finance needs the deal, not the enquiry. Recommended: Finance reads deals; lead contact details stay with Sales and super. Folding three lead tables into one moves existing rows: dry run on a copy first |
| 5 | Outbound sales email and quote delivery | **Approve with one change** | The quote goes as an HTML email. A PDF generator would be a new runtime dependency and is not approved here |
| 6 | Pilot lifecycle | **Approve with one change** | The new "pilot or paid" column defaults to "paid". Existing real pilots must be marked "pilot" in the same migration, or conversion figures are wrong from day one |
| 7 | Lead privacy, retention, erasure | **Approve to build; purge stays off** | The purge job refuses to run until counsel confirms the period, as written |
| 8 | One activity log | **Approve option A, narrowed** | A read model over the six stores, nothing rewritten. The proposal also lets each team read its own slice. That is new access to audit data. Recommended: oversight roles only (super, Security, and Engineering as today) in the first build; team slices come back as a separate question |
| 11 | Security registers, DevOps, identity | **Approve with three conditions** | (a) Passkey step-up is enforced only after every staff member who needs it has enrolled a passkey; until then the current MFA stays. (b) The break-glass alert goes by email through comms-svc; a paging service would be a new dependency. (c) The 15-second session check fails closed, so an identity-svc outage signs staff out; the lead recommends accepting that. The Okta routes go only after the workforce areas have replacements |
| 9 | Coupons, maker-checker, refunds | **Approve** | Its note that choice 13 is on hold is out of date; that is built (`bd129860`). A refund above USD 500 waits for a second approver and does not reach Stripe before |
| 10 | Attribution and audiences | **Approve in part** | Approve: campaign registry, attribution kept through sign-up, the funnel as counts only. **Hold: the audience export.** It gives Marketing a file of parent contacts, and D18 does not approve widening any role's access to family data. It needs its own decision, with counsel, on consent wording and where the file may go |

**Recommended build order**, matching `BRIEF.md` 6.3: 1, 2, 3, 12 (support); 4, 5, 6, 7 (sales and pilots); 8, 11 (oversight); 9, 10 (marketing and finance).

## 3. The plans

- **Interaction specification and test plan (Antigravity)**, `interaction-spec.md` and `test-plan.md`. Ten patterns and a journey per role, updated for the adopted answers. The lead has read their structure and not every line. **Recommendation: accept as the working documents;** the lead checks each pattern against the sample when its Phase B step starts.
- **Fixture plan and lookup reads (Devin)**, `fixture-plan.md` and `lookup-reads.md`. Not reviewed yet. Staging fixtures are created only by the lead, with the owner's word.
- **One-console plan (lead)**, `one-console-plan.md`. Section 10 holds since Okta was dropped.
- **Settings list (lead)**, `production-settings.md`. Open lines: the help center (waits for the database and secret), the Okta removal, the household coupons (written, policy off).
- **Browser lane (lead).** Runs the console's suite on pull requests; 42 passed locally with retries off. It has not run on GitHub yet.

## 4. New questions the proposals raise

1. **How long are support cases kept?** Proposal 1 assumes 24 months after closure. Recommended: 24 months after closure, the same as leads, confirmed by counsel in the same conversation.
2. **Should each team read its own activity?** Recommended: not in the first build (proposal 8).
3. **May Marketing export an audience of opted-in parents?** Recommended: hold (proposal 10).
4. **Passkeys for staff.** Recommended: require enrolment for super, Finance and Security first, then enforce (proposal 11).

## 5. What the owner is asked to say

- Samples: approve, or name what to change.
- Proposals: approve the lead's recommendation for each, or name the ones to change. Approving a proposal approves its migration.
- The four questions in section 4.

After the answer, Phase B starts with support (proposals 1, 2, 3 and 12). The lead tells the owner after each step.

## Not checked

No proposal was tested, because none is built. The lead did not read pull requests #578 to #590 on GitHub, on which proposals 6 and 12 build. Nothing was run on staging.
