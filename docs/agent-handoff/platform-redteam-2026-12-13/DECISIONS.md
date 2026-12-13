# Owner decisions

The lead records each answer here with its date. Agents treat an open decision as a stop: build the parts that do not depend on it and say what waits.

| ID | Decision | Status | Blocks |
| --- | --- | --- | --- |
| D0 | Production release before the hosted-vendor window closes | Decided 2026-12-13 (see D0) | Wave 0 |
| D1 | Visual system | Decided 2026-12-13 at Gate A (see D1) | Codex Wave 2 onward |
| D2 | Serving model and data agreement for 2027 | Open | Devin DV2-6, production AI |
| D3 | AAC symbol licence | Open, needs legal review | Pre-symbolic and AAC work |
| D4 | Crisis resources by locale and clinical sign-off | Open | Devin DV2-5 |
| D5 | Mobile E2E fixture isolation for PR runs | Decided 2026-12-13: split | Lead Wave 1 |
| D6 | Phone lesson layout deviates from V2 | Decided 2026-12-13 at Gate A (see D6) | Codex CX1-2, Antigravity AG3-2 |
| D7 | V2 backend extensions (Gate B) | Open, after Devin's DV2-7 proposal | Devin Wave 3, V2 rollout |
| D8 | Branch and pull-request clean-up policy | Open | Lead Wave 2 |
| D9 | Web-only production promotions while mobile evidence is red | Decided 2026-12-13 (see D9) | Lead Wave 0 and 1 |
| D10 | Cloud Coach character | Decided 2026-12-13 (see D10) | Codex CX2-4 |

## D0 · Release before 2026-12-16

On `main`, `infra/helm/aivo-service/values-production-ai-svc.yaml` sets `AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL: "2026-12-16"`. After that date production ai-svc stops using the hosted model and lessons fall back to authored templates. `claude/busy-goldberg-upcblj` (PR #598) moves the date to 2026-12-27 and carries the production host-routing fixes from #596 and #597. The lead needs the owner's approval to merge PR #598 and run Deploy — Production before 2026-12-16. The 11-day extension only buys time for D2.

**Owner's answer (2026-12-13).** Merge PR #598 after Mobile E2E run 1633 (the only device run on its SHA) finishes, through the owner's admin bypass of the one-review rule (all ten required checks green; the owner's account authored the PR and cannot approve it). Staging redeploys `main`; once staging certifies the merge SHA, the lead runs Deploy — Production and verifies the ai-svc date, `smoke-host-routing` and post-rollout evidence. The owner confirmed both operator steps from PR #598 are done: `CF_ACCESS_AUD` in Vault `aivo-prod/platform-admin`, and the GitHub secrets `CF_ACCESS_AUD`, `PLATFORM_GATE_CF_ACCESS_CLIENT_ID` and `PLATFORM_GATE_CF_ACCESS_CLIENT_SECRET`.

## D1 · Visual system

**Direction given (2026-12-12):** keep Aivo's colours (violet) and make the platform as clean as the reference in `reference/clean-direction/`: neutral canvas, white cards, one accent used sparingly, one restrained type system, generous space. This supersedes the forest-green palette of the Gate 1 proposal (`design/proposal.md`) unless the owner says otherwise.

**What "our colours" covers.** Violet is the action colour in V2 (`#6331C8`), the canonical tokens (`#7C3AED`) and the live warm theme (`#6836AA`). The live warm theme that production web and mobile show today also uses a cream page (`#FFFAF1`) and forest-green ink (`#143F35`) with Manrope and DM Sans (`packages/design-tokens/tokens.json:42-46`). The V2 review recommends V2's action `#6331C8` for interface use, `#7C3AED` for the logo only, V2's blue focus ring (`#1649AD`), and one token source built from the `root.access` group in `tokens.json`, which already matches V2 (`evidence/v2-ux.md` section 3.3).

**Still to choose at Gate A, from Codex's samples:**

- Whether the forest ink and cream page of today's warm theme are part of "our colours" to keep, or give way to V2's violet-tinted ink (`#28233F`) and near-white page (`#F9F8FE`) as in the clean direction.
- Learner type: V2's Fredoka headings and Nunito body, or one neutral sans across the platform. Fredoka and Nunito cover Latin only, so Arabic and other scripts need a paired family either way.
- Adult primary buttons: ink (`#28233F`) with violet kept for brand moments, or violet.
- Whether to license the reference template. Without a licence, agents use it as reference only and copy none of its assets, copy or layouts.

**Owner's answer (2026-12-13, Gate A).** The owner approved Gate A, including D1, in a message to the lead, confirming the approval Codex reported from 2026-12-12. The approved treatments are the ones in `report-codex-wave1.md` ("Owner decisions") and the samples in `design/samples/2026-12-clean/`:

- Palette: cool white page, white cards, violet-tinted ink. Forest ink on cream is not the default.
- Learner type: Inter by default. Fredoka and Nunito stay available as the rounded option for younger readers, and the reading and low-stimulation settings work on their own. Arabic and other non-Latin scripts still need a paired family (CX2-1).
- Adult primary action: ink (`#28233F`). Violet is kept for brand moments and at most one other place per screen, the most important task or the selected item.
- Colours: learner Start `#6331C8`, the mark `#7C3AED`, adult actions `#28233F`, focus `#1649AD`.
- Template: not licensed. The original Aivo treatment is used, and no template assets, layouts, testimonials or logos are imported.

## D2 · Serving model for 2027

Production lesson generation runs on a hosted test bridge with a dated window, no owned or fine-tuned model, and no sealed evaluation scorecard (`evidence/special-ed.md`, SE-02, SE-04). Options: a contracted hosted vendor under a signed data-processing agreement and parental consent covering learner data; a self-hosted model; or authored templates only. Needs the owner and legal counsel. Devin's evaluation harness (DV2-6) measures whichever is chosen.

## D3 · AAC symbol licence

Learners who communicate with symbols get no symbols today (SE-07). Candidate sets: Mulberry Symbols (published under CC BY-SA, which allows commercial use with attribution and share-alike), ARASAAC (CC BY-NC-SA, non-commercial, so legal review is needed before use in a paid product), or a commercial licence such as SymbolStix or PCS. Licence terms must be confirmed by counsel before any symbol ships.

## D4 · Crisis resources

`CRISIS_RESOURCES` is an empty list (SE-15), so a learner who discloses distress gets no locale-appropriate help line. The owner provides an approved list per supported locale (ten in the web catalogue), names the clinician who signs it off, and sets a review date. Devin wires it in DV2-5; no agent invents numbers.

## D5 · Mobile E2E fixture isolation

Three Mobile E2E runs (#1632 PR #598, #1633 integration branch, #1634 scheduled `main`) ran at once and contended for the same fixture leases. Options: set `MOBILE_E2E_FIXTURE_FAMILIES=split` so PR lanes use their own fixture family (more staging capacity), or serialise PR lanes behind the exact-release lane (longer queues). Recommendation: split for PR lanes, and one concurrency group for exact-release and scheduled runs.

**Owner's answer (2026-12-13).** Split: PR lanes use their own fixture family (`MOBILE_E2E_FIXTURE_FAMILIES=split`); exact-release and scheduled runs share one concurrency group (lead L1-2).

## D6 · Phone lesson layout

On a 390 × 844 phone, V2's lesson puts the activity below the fold. Fixing it means collapsing the six-beat path on phones, which changes an approved design. Codex samples the fix (CX1-2 item 2); the owner approves or rejects it at Gate A.

**Owner's answer (2026-12-13, Gate A).** Approved: on phones the lesson shows the current step and collapses the path behind an expandable control, and all six steps remain available. Tablets show all six steps. In Codex's samples the collapsed path gains 32 px in English and 37 px in Arabic.

## D7 · V2 backend extensions (Gate B)

V2 needs server changes before it can be switched on for any learner: an eligibility decision, 18 new template IDs, a cap of two selection-type slots per lesson (32 of 44 stored plans exceed it), the "Spark" band and "Muse" scoring. Devin writes the proposal in DV2-7; the owner approves it before Devin's Wave 3.

## D8 · Branch and pull-request clean-up

The repository has 847 remote branches and 42 open pull requests, the oldest from July. Proposal from the lead in Wave 2: close pull requests with no activity for 60 days after a comment that names the replacement, delete branches whose pull requests merged, and keep one integration branch per handoff. Closing pull requests is visible to everyone, so it waits for the owner's yes.

## D9 · Web-only promotions while mobile evidence is red

Deploy — Production #125 passed `verify-mobile-evidence` through an emergency waiver (`require_mobile=false`, "Web/backend-only promotion approved by @artpromedia; no store release in this candidate"). Decide whether that waiver stays allowed for web and backend releases until Mobile E2E is green, and for how long. No store release ships under the waiver.

**Owner's answer (2026-12-13).** Allowed for web and backend-only promotions until the first green exact-release Mobile E2E run, and never after 2027-01-10. No store release ships under it. Each run that uses it records this decision in `mobile_waiver_reason`.

## D10 · Cloud Coach character

Codex redrew Aivo's Cloud Coach as vector artwork (CX1-2 item 14, which the owner assigned to Codex directly): nine poses, the icon, the teen and low-stimulation treatments, and a mirrored lesson example. The artwork is in `design/samples/2026-12-clean/cloud-coach/` at `61013169`, and the reviewed sheet at `0831ddc6`. The design notes record that the drawing was machine-assisted, with no human illustrator, and ask for counsel to review protection of the character (a human illustration pass, a trademark filing) before launch.

**Owner's answer (2026-12-13).** The owner approved the character sheet and confirmed that Aivo owns the Cloud Coach character and has the right to use it across the platform. Codex may put it into the product (CX2-4) and coordinates the mobile side with Antigravity. The counsel review the design notes ask for is not settled by this answer. It is recorded as open and does not block CX2-4 on the integration branch.
