# Reconciliation ledger summary

Repository artpromedia/AIVO-LEARNING-ENTERPRISE-READY. Audit pin: main dda9a65be8272056d264552b81fb0a70b50d6080 (2026-11-13). Main now: 0005a08a7ab0d0cc53a6159f9cd0e527ee0edc13, 341 commits past the pin. The full ledger is `ledger.csv` in this folder: one row per remote ref in the audit snapshot `refs.csv` (600 refs).

Ancestry is measured against the audit pin, as recorded in `refs.csv`. Disposition is the final outcome after this session landed work on main. Where several lanes analysed a ref, the ledger takes the strongest outcome actually achieved and names every lane in the `lane` column.

## How the work reached main

- PR #444 (merge f5ea5b252, marked merged on GitHub): the finished integration lanes from claude/new-session-bghnlv, merged with the mobile fixes branch claude/mobile-fixes-bghnlv. Most ported residuals below land here.
- 3b9a8837c and cfc6056d4: the mobile session-row fixture fix and its doc, pushed directly after f5ea5b252.
- faf39bcf1: one merge commit that brings in the Claude PreK-12 adaptive stack (c5287fc3) and the Devin classroom-alignment stack (0fa74f16, with its nine sca-* satellite heads as ancestors), through the local branch int/stacks. 853810dda and e56a656f6 follow it.
- Later direct pushes, in order on main: b8696e0c7 through 135c5222f (session paging backend and web), e376f75eb and 0e0cd885c (kindergarten K12-6 owner attestation, then the regenerated coverage report and depth ledger), 7e89d066a (older-sessions error state), the owner's af06f92e6 / 67fe03be7 / 24ad140ca, the final push ending at 40fe46cdb (it brings main in through merge 4a28ec8cf), and 0005a08a7.
- Migrations on main: 0395-0401 (Claude stack, renumbered, SQL byte-identical to c5287fc3), 0402-0406 (Devin stack), 0407_math_surface_erasure_fence, 0408_shadowed_constraint_reassert, 0409_hot_table_learner_indexes. Staging records all of them (418 rows, head created_at 1794672007000) through GitHub runs 43643906657 (dry-run, plan mismatch, nothing applied), 43645781157 (dry-run), 43647408815 (backfill-journal-heal), 43648934402 (migrate), 43650459636 (dry-run) and 43651807518 (backfill-journal-heal). Production: nothing applied by this session.

## Counts

By ancestry against the audit pin:

| Ancestry | Refs |
|---|---|
| ancestor | 520 |
| divergent | 78 |
| ahead | 1 |
| same | 1 |
| total | 600 |

By final disposition:

| Disposition | All refs | Non-ancestor refs |
|---|---|---|
| integrated | 568 | 48 |
| equivalent | 6 | 6 |
| superseded | 20 | 20 |
| duplicate | 1 | 1 |
| evidence-only | 3 | 3 |
| blocked | 2 | 2 |
| deferred | 0 | 0 |
| total | 600 | 80 |

The 520 ancestor refs are all integrated: their tips were already on main at the audit pin. Of the 80 others, 48 are integrated: 31 through work this session landed on main, 16 whose content was already on main at the pin by squash, cherry-pick or merge, and origin/main itself. Thirteen of the 31 tips are now ancestors of main: the two Claude stack refs, the Devin stack tip and its nine satellites, and #443. No ref is deferred as a whole; every held part is named in the `notes` column of an integrated row.

## Non-ancestor refs

"Tip" is the short SHA from the audit snapshot. A destination of "PR #444" means the commits are in the history merged by f5ea5b252.

### Release prerequisites (#443, #305, #304) (3)

| Ref | Tip | Disposition | Destination | Reason |
|---|---|---|---|---|
| fix/p11-restore-chain-deploy-es-workflow-ids, #443 | d048fe169 | integrated | PR #444; 0218d81a5, d048fe169, 263efda35 and 7 more | Hash-chain restore check, ExternalSecret fail-fast diagnostics and pinned P11 workflow ids are on main, plus the review fix that recomputes each audit_events row hash. |
| fix/staging-fixture-readiness, #305 | 7323bff71 | integrated | PR #444; 3b2e32997, 9150143d3, aef155959 and 1 more | The manual fixture workflow forwards MAESTRO_CARE_TEAM_INVITE_EMAIL; destination_rows and entry_check no longer write on verify or without their lease; verify makes zero fixture writes. |
| fix/staging-learner-district-compatibility, #304 | 02a39622a | superseded | none; superseding commit 9eaafaf67 already on main at the audit pin | Nothing ported: migration 0349_bx10_district_id_aliases on main (9eaafaf67) preserves legacy UUID district affiliations inside the migration itself. |

### Parent and authority residuals (#435, DOB follow-up, #428-#434, hand-off receipt, admin authority preview, #374) (12)

| Ref | Tip | Disposition | Destination | Reason |
|---|---|---|---|---|
| claude/quirky-euler-p3slxb | 27a0b4cc0 | integrated | PR #444; 7c4e2a5cb, 95a3ca444, 092f02ead and 9 more | Child settings grade follows a new date-of-birth suggestion unless it is the parent's override, on web and mobile; the parent roster reads canonical grade, age and name back from identity-svc. |
| claude/serene-ptolemy-02srkv, #374 (draft) | 7f166d80a | integrated | PR #444; 2e8887008, 2b86f1238, fbdcef9e7 and 21 more | Web BFF header allowlist, read-only time-boxed View As, same-origin gates, spoof-proof edge identity, shared CORS allowlist, tutor-svc docs off in production, no safety@aivo.local fallback and constant-time secret compares are on main. |
| devin/1793645056-handoff-release-gate | 1017060c8 | integrated | PR #444; 6a0f6fe8b, bd21ec4b5, 968a7791f | Hand-off issue and complete each commit the receipt and its audit event in one transaction, proven on real Postgres. |
| devin/1794171994-security-model, #428 | 20ac2b48f | integrated | PR #444; 9a2143b08, 67f8ad6c6 | SECURITY_MODEL.md threat model is at the repository root with its counts checked against the tree. |
| devin/1794172079-comms-user-tenant-scope, #430 | 5c91caa4e | integrated | PR #444; b8152f42a, 30e93210b, 51f3a233a and 1 more | Notification preference and inbox routes in comms-svc enforce tenant scope through one shared helper; push answers unchanged. |
| devin/1794172088-billing-district-admin-tenant-scope, #431 | b655bd9b1 | integrated | PR #444; 102c361c8, 2056f65a5 | DISTRICT_ADMIN is admitted on billing plans and Apple/Google store routes only for its own tenant; PLATFORM_ADMIN stays global. |
| devin/1794172094-baseline-learner-access, #433 | 0e192c3d5 | integrated | PR #444; 083474999, e6711eec2, 61de7db24 | learner-baseline routes in assessment-svc authorize through canAccessLearner. |
| devin/1794172099-homework-parent-admin-fence, #429 | 1119f377c | integrated | PR #444; 5c71ea817, 8632f2167, 00063e5bb and 1 more | Admin reads on GET /api/tutors/homework/parent/:parentId are tenant-fenced and audited, and fail closed when the audit append fails. |
| devin/1794172100-quiz-submit-learner-idor, #434 | 08fdd205e | integrated | PR #444; 0c7c3a7b2, e5feb03f8, 341c308a6 and 1 more | A LEARNER token can submit a quiz only for its own learner id. |
| devin/1794172165-family-consent-ownership, #432 | f0ced76c0 | integrated | PR #444; 873b5b90e, c3ec8250f, 73447bc13 | POST /api/family/consent requires the parent of record, an allowlisted consent type and a UUID learner; admin-svc counts only the parent of record's consent rows. |
| devin/1794228384-parent-journey-fixes, #435 | af342de99 | integrated | PR #444; d4a2d0060, ed831e16a, 746adb270 and 3 more | Guardian scope refresh is keyed by parent and learner with a 5s per-parent floor and no 60s lockout after a failed read; bare grade codes render as a localized 'Grade N'. |
| fix/admin-saas-authority-repairs | 56949f94d | integrated | PR #444; 74db22160, a3c175cb7, 727f2491a and 14 more | Identity-svc alias, SCIM, roster, grant and role repairs, the per-request access-token authority recheck, support PATCH validation, invoice outcome from the invoice and the fail-closed Stripe plan change are on main. |

### Claude PreK-12 adaptive stack (2)

| Ref | Tip | Disposition | Destination | Reason |
|---|---|---|---|---|
| claude/new-session-twf6vb | c5287fc3d | integrated | faf39bcf1 (via int/stacks merge 066a7298e) | PreK-12 adaptive backend B01-B16, kindergarten K1-K6 backend, BFF and clients and the K12-6 packs are on main; its migrations are 0395-0401 with SQL byte-identical to the branch. |
| twf6vb-integration | c5287fc3d | integrated | faf39bcf1 (via int/stacks merge 066a7298e) | PreK-12 adaptive backend B01-B16, kindergarten K1-K6 backend, BFF and clients and the K12-6 packs are on main; its migrations are 0395-0401 with SQL byte-identical to the branch. |

### Devin classroom-alignment stack and its nine satellites (10)

| Ref | Tip | Disposition | Destination | Reason |
|---|---|---|---|---|
| devin/1794335004-sca-be-authoring | 4d24a6150 | integrated | faf39bcf1 (ancestor of 0fa74f168, merged into it as f1807ff8d) | Exact-revision draft save, validate and publish compare-and-set and the objective source read (migration 0402). |
| devin/1794335004-sca-be-ingestion | 0e555fcb9 | integrated | faf39bcf1 (ancestor of 0fa74f168, merged into it as a22689fdc) | Extraction fidelity, parse-job lease, atomic draft tree and ai-svc source-fidelity output (migration 0403). |
| devin/1794335004-sca-be-parent-sources | bb8b6ec40 | integrated | faf39bcf1 (ancestor of 0fa74f168, merged into it as 64cf6d04a) | Atomic syllabus link with upload intent and the parent effective-sources route (migration 0404). |
| devin/1794335004-sca-be-serving | d98c23760 | integrated | faf39bcf1 (ancestor of 0fa74f168, merged into it as 911344c53) | Grounding gates, pacing receipts and the application-status route (migration 0406). |
| devin/1794335004-sca-be-weekly | 75911a07c | integrated | faf39bcf1 (ancestor of 0fa74f168, merged into it as c1ec76878) | Stable weekly-plan objective ids, revision-bound writes, retry and two-plan conflict resolution (migration 0405). |
| devin/1794335004-sca-native-parent | b00c84ce5 | integrated | faf39bcf1 (ancestor of 0fa74f168, merged into it as 41be718c8) | Native parent this-week source cards and weekly-plan recovery in CurriculumTab. |
| devin/1794335004-sca-native-teacher | e51b7be28 | integrated | faf39bcf1 (ancestor of 0fa74f168, merged into it as c2174492c) | Native revision-safe teacher curriculum review, source view, web handoff and three Maestro flows. |
| devin/1794335004-sca-web-parent | ba626acdf | integrated | faf39bcf1 (ancestor of 0fa74f168, merged into it as 5291b5a65) | Web parent week-source components and the effective-sources client replacing CurriculumSourcesPanel. |
| devin/1794335004-sca-web-teacher | f6504138c | integrated | faf39bcf1 (ancestor of 0fa74f168, merged into it as c4553359c) | Web teacher review editor and publish sheet with expectedRevision, source review and published detail. |
| devin/1794335004-syllabus-classroom-alignment | 0fa74f168 | integrated | faf39bcf1 (via int/stacks merge 0286fe35c) | Classroom-alignment backend (authoring, ingestion, atomic link, effective sources, serving, weekly plans, pacing receipts), web and native clients are on main; migrations are 0402-0406. |

### Store, l10n and curriculum refs (6)

| Ref | Tip | Disposition | Destination | Reason |
|---|---|---|---|---|
| curriculum/k12-2-wave2-20261105, #385 (draft) | ffeb96e61 | superseded | b16677e48 in PR #444 (merge f5ea5b252) (CI parity steps only); seed superseded by 6902bc04c already on main at the audit pin | Main's K-12 Wave 2 seed (6902bc04c, on main at the audit pin) covers every universe ref; only the two ZIP resolver parity CI steps were ported. |
| devin/1794058126-tx1-listing-copy, #423 (closed unmerged) | ea979ac1a | integrated | already on main at the audit pin (squash 96d2170af) | 8 of 9 files are blob-identical on main via squash 96d2170af; playstore/LISTING.md differs only by a trailing newline. |
| devin/1794058143-sa3-ipad-panels, #424 (closed unmerged) | 9dd506312 | superseded | none; superseding commit 96d2170af already on main at the audit pin | Main's AppStore-Tablet.html (from squash 96d2170af) is a later version of the same redraw; it differs by four CSS rules. |
| devin/1794058155-sa1-app-icons, #422 (closed unmerged) | fce486b38 | integrated | already on main at the audit pin (squash 96d2170af) | Its only file, apps/mobile/scripts/export-store-assets.mjs, is blob-identical on main via squash 96d2170af. |
| devin/1794058420-sa2-iphone-panels, #425 (closed unmerged) | 9d83e9711 | superseded | none; superseding commit 96d2170af already on main at the audit pin | Main's AppStore-Phone.html (from squash 96d2170af) holds the same redrawn panels plus frame CSS and App Store-only copy. |
| l10n/machine-translation, #441 | 4c9e18ffc | equivalent | already on main at the audit pin (52c8039d0) | Its only change, docs/i18n/platform-i18n-matrix.json, was blob-identical to main at the audit pin (regenerated there by 52c8039d0). |

### Older divergent refs (46)

| Ref | Tip | Disposition | Destination | Reason |
|---|---|---|---|---|
| agent/production-readiness-e2e, #6 (draft) | 43ace299e | superseded | none; superseded by 3aea89c1e, a7b96082a, ceb453ecf, a1cf35a4b, f7bde09ba (on main at the audit pin) | Release-gate fail-closed, live-model eval with image-sealed scorecard and content packs all have stronger implementations on main. |
| chore/session1-serving-evidence, #120 | a66a935e0 | integrated | already on main at the audit pin (squash 95559dec9) | PR #120 was squash-merged; all 18 evidence files and the parity scorecard code are blob-identical on main. |
| chore/staging-gateway-tutor-runtime, #348 | 0c4360c8a | integrated | already on main at the audit pin (squash 5801b0c32) | ExternalSecret extraData and the gateway and balancer timeouts are on main through the squash merge. |
| claude/3pm-enterprise-design-67rhgs | bdb0dc629 | superseded | none; superseded by e84dec059, 1e98bc913, 800df52f8, 0b079e3bf (on main at the audit pin) | Main carries the finished customer-admin dashboard redesign with the AdminReadState contract and honesty gates. |
| claude/affectionate-franklin-lcpkit | 0fe767a31 | integrated | PR #444; d7671e812 | The one assertion with no counterpart on main, the LEARNER_ENROLLED audit row on teacher enroll, is now pinned in family-svc tests. |
| claude/aivo-educore-open-weight-production-6qq6b8 | 70b974a5e | superseded | none; superseded by e817257d1, efd75456a (on main at the audit pin) | Main reconciled this branch file by file (STALE_BRANCH_RECONCILIATION.md) and built its own model program from e817257d1 and efd75456a. |
| claude/aivo-language-preferences-authority-fm39qd | aaecb4a1d | integrated | already on main at the audit pin (merge 4ad9b73ad) | All 8 commits are patch-equivalent on main; migration 0234 landed as 0238 blob-identical. |
| claude/aivo-pad-screen-locking-wtlyov | 4f5142094 | superseded | none; superseded by 01937bd97 (on main at the audit pin) | Docs-only build prompt; both things it asks for (Lesson Lock and the AIVO Pad page) were built on main the same day. |
| claude/aivo-platform-red-team-l7lwfa | 344ed0255 | evidence-only | none | Nothing to port: a point-in-time red-team report with no code; main keeps REDTEAM_GAP_LEDGER.json as the canonical ledger. |
| claude/aivo-privacy-analytics-system-ok561g, #94 (merged at earlier head c14451b19) | 4aee014b4 | integrated | PR #444; 96aa1a43a | docker-compose.e2e.yml probes postgres readiness over TCP instead of the init-phase socket. |
| claude/awesome-fermat-ase720, none for the current tip (PRs #134-#141 merged at earlier heads) | f05867a8f | superseded | none; superseded by 69980a54c, ea8d237a5 (on main at the audit pin) | Main has the same 0303 rollup repair and stronger Maestro waits for both flows. |
| claude/busy-turing-dsfbt1 | b3cb68561 | superseded | none; superseded by 97b6b2689, 876833296 (on main at the audit pin) | Main replaced it the same day with the tutor stage surface protocol and the later lesson-shell runtime. |
| claude/clerk-email-code-unavailable-l18p6c | b5b038171 | equivalent | already on main at the audit pin (eb624662f) | Its only commit is patch-equivalent to main commit eb624662f. |
| claude/elegant-darwin-0nyris, #126 | cf08e14d0 | equivalent | already on main at the audit pin (518aad97e) | Its only commit is patch-equivalent to main commit 518aad97e. |
| claude/failed-deployment-upgrades-8jybav | 90441f24f | superseded | none; superseded by 325de0763, c93e67a84 (on main at the audit pin) | Nothing ported: main solved the handler flip and slow /health problems differently and keeps httpGet probes on purpose. |
| claude/great-bardeen-kqpn14, #359 (merged at earlier head 1ce31d7c4) | 831a9d147 | duplicate | already on main at the audit pin (ed375d78e) | Its single commit is a rebased copy of main commit ed375d78e. |
| claude/jolly-newton-4z013h, #40 | 863c1ded2 | integrated | PR #444; d86a9d9c7 | scripts/deploy/deploy-from-manifest.sh is 100755 again and a test pins it. |
| claude/kt-learning-curve-diagnostics | 4cf0c35e4 | equivalent | already on main at the audit pin (63689f11f) | Its only commit is patch-equivalent to main commit 63689f11f; all three files are blob-identical. |
| claude/lucid-mendel-4wy4tp | 6243ca0d1 | evidence-only | none | Nothing to port: a read-only launch-readiness register audited at e636cec9 with stale file and line evidence. |
| claude/mobile-app-store-remediation-8tko57 | 8a9b61b40 | integrated | already on main at the audit pin (merge 89a176ce5) | All 9 commits are patch-equivalent on main; the web migration landed as 0052_product_analytics blob-identical. |
| claude/nifty-einstein-ux83y8 | d50afecbe | superseded | none; superseded by e9938a6d7, 01c1dc403, b18e79ba1, 937def129 (on main at the audit pin) | Abandoned alternate run of the same build prompts under the pre-monorepo src/ tree; main has parallel implementations of all four surfaces. |
| claude/prompt-design-implementation-0cgeey | 13682aa8a | superseded | none; superseded by 0985d18d8, 3f8653ee8 (on main at the audit pin) | Main routes ai-svc self-hosted first with an Anthropic fallback through a replacement landed the same day. |
| claude/prompt-implementation-testing-8eal4n, #106 | 1703f91ce | integrated | already on main at the audit pin (squash 16f6b079f) | Both commits were squash-merged with an identical patch-id. |
| claude/redteam-feedback-plan-0i83xk, #80 (earlier PRs #60-#78 from the same head also merged) | 7f9002d7f | integrated | already on main at the audit pin (squash 4b0d3d0e4) | Its only commit is patch-equivalent to squash commit 4b0d3d0e4. |
| claude/whole-learner-policy-api | bff6f9f79 | integrated | already on main at the audit pin (0a53b58cf, 30fcfbc40, merge 10d209aca) | All 11 commits are on main through origin/claude/whole-learner-policy-api-on-main; migration 0382 landed as 0384 byte-identical. |
| claude/youthful-hamilton-8iueeu, #121 | b10e3c2e2 | equivalent | already on main at the audit pin (78db02f14 through db398e80c) | All 17 commits are patch-equivalent on main after a rebase merge. |
| copilot/fix-github-actions-job-verify, #17 (draft) | c6f4ca173 | superseded | none; superseded by e6b1cd085 (on main at the audit pin) | Main injects validateFloor into ContentCmsDeps with the same test helper. |
| copilot/fix-publish-scorecard-secret, #20 (draft) | 1d2c25c25 | superseded | none; superseded by 44f787388 (on main at the audit pin) | Main has one canonical kubeconfig writer with the same base64-first-then-raw logic. |
| devin/1793338206-redteam-d01-native-interest | 41abc2fe4 | integrated | already on main at the audit pin (a87827a14, 438a08b25) | Both commits were cherry-picked onto main; every added line is present. |
| devin/1793338223-redteam-d04-reconcile | fab92f5f0 | integrated | already on main at the audit pin (2d05aa803) | Its commit is patch-equivalent to main 2d05aa803; AccessClient.tsx was later reworked on main. |
| devin/1793338244-redteam-d05-followup | cb81902be | integrated | already on main at the audit pin (7790d283c) | Its commit is patch-equivalent to main 7790d283c; two components were later rewritten on main. |
| devin/1793338300-redteam-d02-b05-reconcile | 2f52f73c8 | integrated | already on main at the audit pin (c17f1c303) | Its commit is patch-equivalent to main c17f1c303. |
| devin/1793676243-backend-359-on-main | 3845cf726 | superseded | none; superseded by e885debdf (on main at the audit pin) | A merge of two parents already on main; main merged the same parents itself and built on its own resolution. |
| devin/1793805441-mobile-e2e-staging-handoff | e04fcb9b9 | superseded | none; superseded by 1122949ac (on main at the audit pin) | Main's docs/ci/mobile-e2e-staging-fixture-handoff.md keeps the three findings and adds a dated Resolution section. |
| devin/1793836807-parent-session-review-warm, #377 (closed unmerged) | e14ae0b03 | equivalent | already on main at the audit pin (e050b9f7d) | Main has the same parent session-review warm-up under its own commit. |
| evidence/tutor-edu-eval-serving-0002, #350 (open) | 3235b4d00 | evidence-only | none | Nothing to port: an evaluation scorecard that fails curriculum_grounding, prompt_injection and pii_leakage, so it does not qualify the model. |
| fix/gateway-ships-eval-suite-registry, #349 | f7dd03ea2 | integrated | already on main at the audit pin (482bd273d) | Its commit is patch-equivalent to 482bd273d; both files are identical on main. |
| fix/staging-balancer-egress-allowlist, #339 | 09c41e798 | integrated | already on main at the audit pin (2c740d94e) | Its commit is patch-equivalent to 2c740d94e; the balancer egress rule and allowlist are on main. |
| fix/staging-serverless-balancer-deploy, #346 (open) | c0266988b | blocked | none | Nothing landed: shadow-only staging balancer fronts that also rewrite a production hold-register entry. |
| fix/tutor-acquisition-bound-serving-eval, #347 | fd53d05b0 | integrated | already on main at the audit pin (squash 50c390067) | Both commits were squash-merged; all 7 files are byte-identical on main. |
| worktree-agent-a10ca9603c73b14e6 | 5c543c28a | superseded | none; superseded by 9f6499ffc, ed68bf769 (on main at the audit pin) | Every B11 behaviour (login cooldown, trusted client IP, impersonation consent and revocation, fail-closed rotate) exists on main under another implementation. |
| worktree-agent-a3848fda7fc51b840 | ab70a0f5e | superseded | none; superseded by 244df2b48, 5718f676d, 2fb7e2a9a (on main at the audit pin) | Main took a different, partly opposite B08 design (self-hosted-only generation, transfer-point permission, operator Anthropic fallback). |
| worktree-agent-a80cf7bd8f15240f5 | 3f24cc6f1 | superseded | none; superseded by bf88f80d9, f6307d9c1, b88a75715 (on main at the audit pin) | Main carries the completed B23 honest grade serving under a different implementation. |
| worktree-agent-abdd80e82f67b6554 | acccbb677 | integrated | PR #444; 309909d1f, a62e2728b, 35cf5e412 and 4 more | Tutor add-on grace ends at grace_ends_at at read and write time, and the billing env preflight models what billing-svc requires. |
| worktree-agent-ac964d1d83e4a4ceb | 1f7f5d9f1 | integrated | main commits 2aa145cf3, reverted by 19cdedcdb, restored by 27b9491be | Additive learner and actor indexes on tutor_sessions, lesson_sessions and audit_events are on main as migration 0409_hot_table_learner_indexes. |
| worktree-agent-aededccda8d732227 | f5ebeb22c | blocked | none | Nothing landed: unfinished DSAR fan-out for children's data; main still fails closed for review_required learner-keyed rows. |

### origin/main (1)

| Ref | Tip | Disposition | Destination | Reason |
|---|---|---|---|---|
| main | dda9a65be | integrated | main itself (now 0005a08a7) | The audit pin itself; main has since moved to 0005a08a7, 341 commits past the pin. |

## Refs not in the ledger

Two remote refs appeared after the audit snapshot and are not rows in the ledger: origin/claude/new-session-bghnlv (the integration branch behind PR #444) and origin/claude/mobile-fixes-bghnlv (the mobile fixes branch merged into it).

## Checks

Run on 2026-11-15 against the local checkout at origin/main 0005a08a7.

- `ledger.csv` has 600 data rows plus a header, one per ref in `refs.csv`, with no ref missing or added. Every row has 11 fields.
- All 80 non-ancestor refs have a non-empty disposition and a non-empty destination.
- Every tip SHA (599 distinct; origin/claude/new-session-twf6vb and origin/twf6vb-integration share c5287fc3d) and every one of the 241 distinct SHAs cited in the other ledger columns resolves to a commit with `git cat-file -e <sha>^{commit}`. Every SHA in this summary resolves too. The hex strings inside worktree-agent-* ref names are branch names, not commit ids.
- Commits ported from cherry-picked lanes are cited by their SHA on main, found by commit subject in `git log dda9a65be..origin/main`.

