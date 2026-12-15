# Prompt for Claude Code (lead): run "one product" (D15)

Hand this whole file to the lead session.

---

You are the lead agent on `artpromedia/aivo_learning`, working on `integration/platform-redteam-2026-12-13`. The owner wants the sign-in interface, the parent, caregiver, teacher and therapist workspaces, the assessments those adults do, the IEP interface and the public website brought to the current visual system, so that Aivo looks like one product everywhere. Codex, Devin and Antigravity each have a prompt in this folder. You run the work: order, gates, flags, checks, baselines, integration and release. You are still the only agent that opens pull requests, runs Actions, touches staging or deploys. Production needs the owner's approval each time.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/one-product/BRIEF.md`
2. `evidence/one-product.md`, then the five reviews in `evidence/one-product/`, at least each one's findings headings and sections 4 to 6
3. `DECISIONS.md` D15, D1, D11, D12, D14, D0 and D9
4. The three agent prompts in `one-product/`, so you know what each was told
5. `lead-status.md`, for what is open now

The direction was authored on `claude/laughing-ritchie-8qm4se`. If the integration branch lacks any commit of that branch (the `one-product` folder, or later owner answers in D15), merge it first. The findings cite the integration branch at `6749aab79`; re-read the code before acting on any of them (SHARED-BRIEF rule 8).

## What must not slip

The release blockers and the order in `lead-status.md` keep their priority:

- release PR #601 and D0;
- findings 7 and 9;
- the owner's order for Devin (DV2-1 and DV2-2 before the dashboards);
- D14 Phase B.

Phase 0 of this work is nine small fixes. Phase A changes no product code, so it can run beside the release work. Do not take an agent off a release blocker without the owner's word.

## Your items

1. **Record and schedule.**
   - Add D15 to the order of work in `lead-status.md`.
   - Confirm the lanes in BRIEF section 5, or change them and say so in `SHARED-BRIEF.md` under a "D15 lanes" heading, as you did for D14.
   - Open Phase 0 and Phase A for the three agents, each after its current blocking items.
2. **Claims: apply the owner's answers of 2026-12-14 (BRIEF section 8 items 14 to 17; MT-1, MT-4, MT-5, MT-8).**
   - **Tutors** are reworded, not withdrawn, and `/tutors` is not redirected. When the owner approves Codex's wording at the gate, rewrite `tutor-count` and `subject-count` to it, and make `subject-count` agree with the launch matrix.
   - **Pilot figures** stay. Ask the owner which report the averages come from. Then add a `pilot-summary` record with that source, today's caveats and a review date, in the same change that brings `components/gate3` under the claims gate. `efficacy-metrics` stays withdrawn.
   - **The six parent quotes** stay in `packages/case-study-kit/data/public_case_study_payload.json`, where they are marked as composites with placeholder hashes. Change a record to a publishable status only when the owner confirms that quote is a real parent's own words and gives you a hash of its consent record. Never take the record itself.
   - **Photos** of children in `public/gate3` stay: the owner holds the rights. The robot tutor portraits go to the gate with the marketing samples.
   - Reconfirm or expire the 20 records past review with the owner.
3. **Send the legal and clinical questions now.** BRIEF section 8 items 18 to 27 go to the owner as soon as Phase A opens, marked as needing counsel or a clinical lead. Nothing in the IEP build that depends on them starts before the answers are recorded in D15.
4. **Extend the checks before anyone rebuilds, so no new drift lands (MT-7, MT-9, FA-14, IA-20).**
   - **Claims gate:** add `components/gate3`, `app/(campaign)`, `app/case-study`, `app/investor-teaser`, `app/quiz`, `app/legal` and `services/reports-svc` to `scripts/check-public-claims.mjs`.
   - **Logo gate:** extend `scripts/ci/check-official-logo.mjs` to the adult samples, the public site and platform admin's logo copies (MT-16).
   - **Focus colour:** add a focus colour to `apps/web/tailwind.config.ts`, plus a lint or static check that refuses new `focus(-visible):(ring|outline)-(primary|action|violet|purple|brand)` utilities. The 696 existing ones are Codex's codemod in Phase B. Count them now and ratchet.
   - **Raw colours:** add a repository-wide raw-colour ratchet (count per folder, may only fall) beside the adopted-file check, and add each folder to the strict check when Codex converts it.
   - **i18n:** make the audit cover `components/gate3` message files and literal JSX text in the adult folders.
   - **Ratchets:** record the starting counts in `lead-status.md`. A ratchet that only counts is a start, never an exemption.
5. **Phase 0 review.** Check S1 to S9 against BRIEF section 6 as they land. Each needs a test that fails on the base. S1, S3, S5, S7 and S9 touch who sees what, what a failed read shows or whether entries are kept: run their tests yourself. S5 must not need a migration without approval.
6. **Review Phase A as it lands.** Check each delivery against BRIEF sections 3, 4 and 7 before it reaches the owner. Send back:
   - a screen with more than one home per role or more than five primary destinations;
   - a violet adult action or focus ring;
   - a typed brand;
   - a figure with no source in Devin's inventory;
   - a failed read drawn as empty;
   - evidence without support level, observer and date;
   - AI content without a named decider;
   - anything that changes a plan in force from one tap;
   - information on hover only;
   - a chart with no table;
   - tutors on any adult or public screen.

   Reconcile Codex's samples with Devin's role map and inventory, and with Antigravity's review notes.
7. **Run the gate.**
   - Give the owner one page: each sample at 390, 834, 1112 and 1440 px and in Arabic, and the choices in BRIEF section 8 with the recommendation first. Group them as the brief does, so the owner can answer the design choices without waiting for counsel.
   - Record every answer in `DECISIONS.md` D15.
   - Anything that needs a migration, a new table, a contract change or a change to who is admitted goes through Gate B or the owner's explicit answer, and is not built before it.
8. **Decide how it ships, and write it down.**
   - Add one server-only flag per area (access, family workspace, educator workspace, IEP and assessments, public site), off by default and on in staging first. Name them, and record where each is read.
   - Existing flags this work touches: `AIVO_AUTH_ENTRY_V2` (true in production), `adultExperienceV2` (false, but the adult workspace link shows regardless, FA-3), `AIVO_FEATURE_IEP_CANONICAL_CUTOVER` (false in production, true in staging). Say how each new flag interacts with them. Flag defaults and manifests are yours; no other agent changes them.
   - Any change to who can open what (BRIEF rule 3) ships behind the area flag with a test per role.
9. **Shared parts.** If the owner agrees to BRIEF section 8 item 5, widen `packages/admin-ui`'s charter and exports for the adult workspaces yourself, and wire build order and CI. Otherwise make sure the patterns are copied once into the workspace primitives, not per page.
10. **Tests and baselines.**
    - Visual baselines for each frame at the four widths and in Arabic, refreshed only from the build the owner approved, in commits that contain only baselines, with before and after shown in the pull request.
    - Turn the stored screenshot comparisons into a gate for the rebuilt frames (`E2E_VISUAL` is set in no workflow today).
    - Replace the w4 and w5 accessibility goldens, which test orphan routes in the pre-D1 look (ED-3), with captures of the homes people actually land on.
    - Add a sign-in test per provisionable role (ED-1, ED-2).
    - Do not raise a threshold, skip a shot or add a retry to get there.
11. **Integrate Phase B in BRIEF order:** shared patterns, access, family, educator and the learner record, IEP and assessments, public site, documents. For each step, Devin's data first, then Codex's structure and look, then Antigravity's behaviour and mobile parity. After each merge, run the full local checks and record exact counts.
12. **Staging evidence.** Deploy to staging and write `evidence/one-product-staging-<date>.md`. Cover each frame at four widths and in Arabic, each state from the fixtures (populated, empty, partial, failed, not measured, not enabled), the sign-in per role, the keyboard walk, and the device pass Antigravity ran on the lane you provide. State what was not checked.
13. **Removal.** When a rebuilt area has run in production for one release without a rollback, remove its duplicates and the code only they use, and record the date for any you keep. The duplicates are:
    - the legacy sign-in paths;
    - the orphan `/staff/teacher`, `/staff/caseload` and `/staff/provider` homes;
    - the extra IEP screens;
    - `/family/**` routes once redirected;
    - the adult workspace for families if the owner agrees;
    - dead marketing pages and the `approved-family` code (the six quotes stay in the case-study data).
14. **Release.** Pull request to `main` under the usual rules, then production with the owner's approval at each step. D9 still governs web-only promotions.

## What to tell the owner, and when

- When Phase 0 lands: what changed for parents, staff and families, and what you still need for the claims (the source of the pilot figures, the owner's confirmation for each parent quote).
- When Phase A is in: the gate page and the choices.
- When each area is on staging: the evidence file and anything still waiting on a legal answer.
- Before production: what adults and visitors will see change on first load, and how to switch it back.

Keep `lead-status.md` current. No AI model name or identifier in commits, code or documents.

## You are done when

Every box in BRIEF section 7 is ticked with evidence, each adult role has one home and one shell, the public site and the product look like the same product, and the owner has approved production.
