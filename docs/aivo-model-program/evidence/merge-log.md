# Merge log — AIVO model-program red-team missions (CC-00 orchestrator record)

Branch `claude/implement-prompts-2uba3c`, starting commit `1118c73`, generated 2026-09-03T07:33:26Z at HEAD `7287482`.
Statuses are the mission reports' own (PASS / FAIL / HOLD / BLOCKED_REAL_ENV / NOT_APPLICABLE); a HOLD mission is merged machinery whose real-environment path stays stopped.
Every commit carries the session trailer; each mission's evidence directory is digested in `index.json`.

## Missions

| Mission | First commit | Final commit | Merged (UTC) | Subject |
|---|---|---|---|---|
| CC-00 () | `61bb4bf` | `feca6ca` | 2026-09-03T06:13:48Z | docs(model-program): CC-00 orchestrator records at wave-B end — evidence index, dependency status, open blocke |
| CC-01 (PASS) | `e6bb5c7` | `618a6ec` | 2026-09-02T01:16:11Z | docs(cc-01): fresh-main evidence audit and truth reconciliation at 1118c73 |
| CC-02 () | `815a91f` | `05a7ed4` | 2026-09-02T01:08:33Z | feat(runpod): executable, fail-closed Pod qualification bundle and digest-pinned training/runtime templates wi |
| CC-03 () | `815a91f` | `815a91f` | 2026-09-01T23:05:07Z | feat(runpod): executable, fail-closed Pod qualification bundle and digest-pinned training/runtime templates wi |
| CC-04 (PASS) | `b605d84` | `b605d84` | 2026-09-01T21:04:05Z | fix(ml/evals): repair the void evaluation runner with a typed forward-output adapter and real 14-category asse |
| CC-05 (PASS) | `f7cabaf` | `e247351` | 2026-09-02T13:42:10Z | feat(model-serving): production workload identity with per-operation scopes, replay/rotation/revocation and st |
| CC-06 (PASS) | `98bc018` | `0617b0d` | 2026-09-01T23:01:23Z | fix(web-brain): cc-06 review-fix pass 2 — tenant authorization on both sides of the governed path and self-hos |
| CC-07 (HOLD) | `dad4885` | `483d4d9` | 2026-09-02T04:39:09Z | feat(brain-svc): consolidate Brain generation behind the governed ai-svc plane; remove the litellm gateway pat |
| CC-07-FOLLOWUP () | `483d4d9` | `483d4d9` | 2026-09-02T04:39:09Z | feat(governance): close the five open ai-svc/tutor/speech-eval gaps — tenant-attributed budgets on every gatew |
| CC-08 (HOLD) | `890ab2c` | `890ab2c` | 2026-09-02T00:04:09Z | fix(mastery): cc-08 review-fix pass 2 — wire-body/stage-plan completion proofs, subject alias projections, SAV |
| CC-09 () | `8f4625b` | `dea2686` | 2026-09-02T00:34:33Z | feat(infra): apply model-serving network policy via kustomize + Helm, encode binding invariants in JSON Schema |
| CC-10 () | `f8569aa` | `bb9a584` | 2026-09-02T01:08:09Z | feat(model-serving): one scorecard promotion authority with pinned, verified results; provable gateway admissi |
| CC-10-GATEWAY (PASS) | `f8569aa` | `f8569aa` | 2026-09-02T00:32:35Z | feat(model-serving): one scorecard promotion authority with pinned, verified results; provable gateway admissi |
| CC-10-PRIVACY () | `70d233b` | `70d233b` | 2026-09-02T00:04:10Z | feat(privacy,supply-chain): tenant-derived media authorization, tenant-scoped media cache, log redaction, stre |
| CC-11 (PASS) | `9360c24` | `9360c24` | 2026-09-01T22:22:17Z | feat(governance): training source-card, rights-evidence and signed approval registry over the existing trainin |
| CC-12 (PASS) | `8583a03` | `8583a03` | 2026-09-01T22:22:17Z | feat(curriculum): replace country-level framework placeholders with a versioned curriculum authority graph and |
| CC-13 (HOLD) | `3f4b868` | `e8df12b` | 2026-09-02T02:07:49Z | feat(discovery): US curriculum and open instructional source cards — 130 CLI-validated cards, rights classifie |
| CC-14 (HOLD) | `35c7966` | `8a02d96` | 2026-09-02T02:07:50Z | feat(discovery): England, Scotland, Wales, Northern Ireland and Ireland source cards — OGL/rights evidence, re |
| CC-15 (HOLD) | `0de5565` | `0de5565` | 2026-09-02T01:09:16Z | feat(discovery): Canada, Australia and New Zealand source cards — 58 CLI-validated cards, observed terms evide |
| CC-16 (HOLD) | `14c02e7` | `14c02e7` | 2026-09-02T01:09:18Z | feat(discovery): Nigeria, South Africa and Kenya source cards — 57 cards, 0 training candidates pending rights |
| CC-17 (HOLD) | `ce82582` | `ce82582` | 2026-09-02T01:09:19Z | feat(discovery): GCC, India, Singapore and Philippines source cards — 44 cards; unreachable ministries recorde |
| CC-18 (HOLD) | `cba9a0b` | `120a134` | 2026-09-02T04:37:28Z | feat(discovery): Japan, South Korea, Germany and France source cards — 52 cards, unretrieved documents recorde |
| CC-19 (HOLD) | `b4cee10` | `92682a8` | 2026-09-02T04:37:28Z | feat(discovery): Brazil and Mexico source cards — 33 cards, revision 2 after independent review (cc-19) |
| CC-20 (HOLD) | `fbc2804` | `0fb9132` | 2026-09-02T04:37:29Z | feat(discovery): global OER, public-domain and open-web corpora source cards — stratum cards, review-fix revis |
| CC-21 (HOLD) | `403fa43` | `403fa43` | 2026-09-02T01:09:23Z | feat(discovery): knowledge-tracing and adaptive-policy research data source cards + KT policy data contract (c |
| CC-22 (HOLD) | `dbe4b56` | `494d2bc` | 2026-09-02T02:29:18Z | feat(evals): evaluation-only registry, private holdouts, suite signing and contamination firewall with planted |
| CC-23 (HOLD) | `1cb9a9d` | `1cb9a9d` | 2026-09-02T07:18:32Z | feat(decision-ledger): consolidate discovery into a chain-bound source decision ledger and a human-approved ac |
| CC-24 (HOLD) | `9e1e8d4` | `9e1e8d4` | 2026-09-02T06:19:21Z | feat(acquisition): immutable rights-gated downloader and raw landing zone — signed-plan verification, budgets  |
| CC-25 (PASS) | `b20763b` | `2360f69` | 2026-09-02T07:10:05Z | fix(normalize): strict one-to-one descendant scope links with a linker-independent invariant guard, receipt-ve |
| CC-26 (HOLD) | `936b984` | `936b984` | 2026-09-02T01:09:28Z | feat(curriculum): reviewed crosswalks (migration 0254) with confidence, provenance, reviewer seats and no fals |
| CC-27 (HOLD) | `85067c5` | `c7d382c` | 2026-09-02T02:12:57Z | feat(corpus): AIVO-owned pedagogy/SFT corpus builder with review queue, rights attestation gate and release ma |
| CC-28 (HOLD) | `3156ef2` | `3156ef2` | 2026-09-02T04:54:22Z | feat(data-release): family-separated dataset release path — quality gates, versioned release families, two-per |
| CC-29 (HOLD) | `cf27b34` | `bf04955` | 2026-09-02T16:55:46Z | feat(bakeoff): base-model candidate registry with signed snapshots, upstream re-check, legal review and traini |
| CC-30 (BLOCKED_REAL_ENV) | `ea59623` | `ea59623` | 2026-09-02T15:58:04Z | feat(training): EduCore adapter training path — signed run envelopes, approved-base preflight, digest-verified |
| CC-31 (HOLD) | `17e858d` | `17e858d` | 2026-09-02T12:53:27Z | feat(embed): aivo-embed training path — rights-bound pair construction, leakage-proof learner/authority-disjoi |
| CC-32 (HOLD) | `110db93` | `110db93` | 2026-09-02T13:39:26Z | feat(shadow-models): aivo-kt and aivo-policy training paths with shadow-only seams — leakage-proof learner-dis |
| CC-33 (HOLD) | `110db93` | `110db93` | 2026-09-02T13:39:29Z | feat(shadow-models): aivo-kt and aivo-policy training paths with shadow-only seams — leakage-proof learner-dis |
| CC-34 (BLOCKED_REAL_ENV) | `e0803bb` | `e0803bb` | 2026-09-02T20:23:47Z | feat(evals): full qualification evaluation for EduCore candidates — signed run manifests, pack/probe-set integ |
| CC-35 (BLOCKED_REAL_ENV) | `5fd4d01` | `5182c2c` | 2026-09-03T05:23:18Z | feat(serving): governed model export and shadow plane — reproducible signed serving bundles (weights-only, SBO |
| CC-36 (BLOCKED_REAL_ENV) | `f96b74c` | `f96b74c` | 2026-09-03T06:13:26Z | feat(serving): inference topology qualification and governed canary — capacity/cost matrix over fake clusters  |
| CC-37 (None) | `7287482` | `7287482` | 2026-09-03T07:33:25Z | docs(certification): CC-37 independent final certification — per-family/per-stage decisions, truth files recon |

## All commits (chronological)

| Commit | When (UTC) | Mission | Subject |
|---|---|---|---|
| `e6bb5c7` | 2026-09-01T21:04:05 | CC-01 | docs(cc-01): fresh-main evidence audit and truth reconciliation at 1118c73 |
| `b605d84` | 2026-09-01T21:04:05 | CC-04 | fix(ml/evals): repair the void evaluation runner with a typed forward-output adapter and real 14-category assets (cc-04) |
| `a8fbdfb` | 2026-09-01T21:46:13 | CC-06 | feat(web-brain): route all web Brain generation through ai-svc governed plane; retire direct Anthropic SDK and per-stude |
| `a1eb19f` | 2026-09-01T21:49:08 | CC-06 | fix(web/iep): pass tenant, learner and closed purpose on IEP governed-path calls; record the governed model family (cc-0 |
| `9360c24` | 2026-09-01T22:22:17 | CC-11 | feat(governance): training source-card, rights-evidence and signed approval registry over the existing training-source d |
| `8583a03` | 2026-09-01T22:22:17 | CC-12 | feat(curriculum): replace country-level framework placeholders with a versioned curriculum authority graph and explicit  |
| `f7cabaf` | 2026-09-01T22:22:18 | CC-05 | feat(model-serving): production workload identity with per-operation scopes, replay/rotation/revocation and static-token |
| `dad4885` | 2026-09-01T22:34:02 | CC-07 | feat(brain-svc): consolidate Brain generation behind the governed ai-svc plane; remove the litellm gateway path; failure |
| `ef165c1` | 2026-09-01T22:34:03 | CC-08 | feat(mastery): canonical Brain/mastery write authority via owner inbox/outbox commands; reject client-supplied mastery;  |
| `98bc018` | 2026-09-01T22:34:03 | CC-06 | fix(web-brain): cc-06 review-fix pass 2 — tenant authorization on both sides of the governed path and self-hosted system |
| `0b4d036` | 2026-09-01T22:38:29 | CC-07 | fix(brain-svc): govern the curriculum and pacing engine calls and admit the brain-svc surface in ai-svc (cc-07 review fo |
| `0617b0d` | 2026-09-01T23:01:23 | CC-06 | chore(gates): wire the cc-06 no-hosted-sdk and cc-08 mastery write-authority gates into the release gate; drop client ma |
| `815a91f` | 2026-09-01T23:05:06 | CC-02 | feat(runpod): executable, fail-closed Pod qualification bundle and digest-pinned training/runtime templates with separat |
| `30075d3` | 2026-09-01T23:15:26 | CC-02 | ci(runpod): pinned SBOM/scan/provenance lanes for the training image and Pod qualification artifacts (cc-02/cc-03 workfl |
| `dc68930` | 2026-09-01T23:17:18 | CC-05 | docs(truth): record wave-A closures in the red-team gap ledger and truth file (cc-05, cc-06, cc-07, cc-08, cc-11, cc-12) |
| `d368e8d` | 2026-09-01T23:52:13 | orchestrator | fix(contracts,db): commit a consistent snapshot of the shared contract and db packages so pnpm install (prepare/tsc) suc |
| `7aa3cf5` | 2026-09-01T23:52:49 | CC-05 | feat(platform-admin,ai-svc): console proxy workload identity for model-serving; curriculum grounding forwards district/s |
| `890ab2c` | 2026-09-02T00:04:09 | CC-08 | fix(mastery): cc-08 review-fix pass 2 — wire-body/stage-plan completion proofs, subject alias projections, SAVEPOINT can |
| `8f4625b` | 2026-09-02T00:04:10 | CC-09 | feat(infra): apply model-serving network policy via kustomize + Helm, encode binding invariants in JSON Schema and Postg |
| `70d233b` | 2026-09-02T00:04:10 | CC-10-PRIVACY | feat(privacy,supply-chain): tenant-derived media authorization, tenant-scoped media cache, log redaction, streaming weig |
| `debeb0e` | 2026-09-02T00:04:43 | CC-09 | chore(gates): register the cc-09 network-policy render gate and the cc-10 no-large-weights gate in package scripts and t |
| `901c65d` | 2026-09-02T00:26:54 | CC-05 | feat(infra): workload-identity token mounts for ai-svc/training runner, gateway auth-mode values, brain-svc ai-svc URL,  |
| `53c6177` | 2026-09-02T00:28:19 | CC-10 | chore(lint): enable ruff G004 (logging-f-string) for service code; brain-svc curriculum/pacing errors log exception type |
| `f8569aa` | 2026-09-02T00:32:35 | CC-10-GATEWAY | feat(model-serving): one scorecard promotion authority with pinned, verified results; provable gateway admission bounds  |
| `dea2686` | 2026-09-02T00:34:33 | CC-09 | docs(truth): record cc-09/cc-10 closures; make 0248 fully reversible (export-then-drop the invariant-exceptions ledger) |
| `bb9a584` | 2026-09-02T01:08:09 | CC-10 | feat(scorecard): legacy readers refuse unverified/synthetic scorecards; Drizzle 0249 columns; two-person rule on evaluat |
| `05a7ed4` | 2026-09-02T01:08:33 | CC-02 | fix(runpod): add the podsecurity and costevidence modules the qualification steps import, plus the private-receipts giti |
| `1ece9af` | 2026-09-02T01:08:33 | orchestrator | fix(ci): green the release gate and python validate lanes |
| `3f4b868` | 2026-09-02T01:09:14 | CC-13 | feat(discovery): US curriculum and open instructional source cards — 130 CLI-validated cards, rights classified, all dec |
| `35c7966` | 2026-09-02T01:09:15 | CC-14 | feat(discovery): England, Scotland, Wales, Northern Ireland and Ireland source cards — OGL/rights evidence, review round |
| `0de5565` | 2026-09-02T01:09:16 | CC-15 | feat(discovery): Canada, Australia and New Zealand source cards — 58 CLI-validated cards, observed terms evidence (cc-15 |
| `14c02e7` | 2026-09-02T01:09:18 | CC-16 | feat(discovery): Nigeria, South Africa and Kenya source cards — 57 cards, 0 training candidates pending rights review (c |
| `ce82582` | 2026-09-02T01:09:19 | CC-17 | feat(discovery): GCC, India, Singapore and Philippines source cards — 44 cards; unreachable ministries recorded as gaps, |
| `cba9a0b` | 2026-09-02T01:09:20 | CC-18 | feat(discovery): Japan, South Korea, Germany and France source cards — 52 cards, unretrieved documents recorded as gap r |
| `b4cee10` | 2026-09-02T01:09:20 | CC-19 | feat(discovery): Brazil and Mexico source cards — 33 cards, revision 2 after independent review (cc-19) |
| `fbc2804` | 2026-09-02T01:09:22 | CC-20 | feat(discovery): global OER, public-domain and open-web corpora source cards — stratum cards, review-fix revision (cc-20 |
| `403fa43` | 2026-09-02T01:09:23 | CC-21 | feat(discovery): knowledge-tracing and adaptive-policy research data source cards + KT policy data contract (cc-21) |
| `dbe4b56` | 2026-09-02T01:09:26 | CC-22 | feat(evals): evaluation-only registry, private holdouts, suite signing and contamination firewall with planted-leak proo |
| `2cc8681` | 2026-09-02T01:09:27 | CC-25 | feat(corpus): deterministic extraction, normalization and third-party exclusion package with golden fixtures and OCR hoo |
| `936b984` | 2026-09-02T01:09:28 | CC-26 | feat(curriculum): reviewed crosswalks (migration 0254) with confidence, provenance, reviewer seats and no false-equivale |
| `85067c5` | 2026-09-02T01:09:29 | CC-27 | feat(corpus): AIVO-owned pedagogy/SFT corpus builder with review queue, rights attestation gate and release manifest (cc |
| `618a6ec` | 2026-09-02T01:16:11 | CC-01 | docs(truth): fold the CC-01 audit's ten new gaps into the red-team ledger with re-checked statuses; reconcile the legacy |
| `f462c3c` | 2026-09-02T01:31:21 | CC-27 | fix(gates): tutor-agent gate — admit the CC-27 SFT seed bank, close the paid-down provider baseline, scope client-bypass |
| `e9adb6e` | 2026-09-02T01:31:21 | orchestrator | ci: wire the wave-A/B mission gates into CI |
| `6fcc37b` | 2026-09-02T01:47:49 | CC-25 | fix(ml): pin pypdf==6.16.2 in requirements-dev so the CC-25 normalize acceptance tests run in ml-validate |
| `e8df12b` | 2026-09-02T02:07:49 | CC-13 | fix(discovery): US source cards — review round 2 fixes (rights classification, outreach packets, acquisition-plan estima |
| `8a02d96` | 2026-09-02T02:07:50 | CC-14 | fix(discovery): UK and Ireland source cards — review fixes (cc-14) |
| `c7d382c` | 2026-09-02T02:12:57 | CC-27 | fix(corpus): SFT corpus review-fix round 2 — release gate requires the build manifest's releaseBlockers, not-releasable  |
| `494d2bc` | 2026-09-02T02:29:18 | CC-22 | fix(evals): evaluation registry review-fix round 2 — keyed fingerprints, store separation, holdout spec/authorship, fire |
| `d86b189` | 2026-09-02T02:40:07 | CC-18 | fix(discovery): Japan, South Korea, Germany and France source cards — review round 2 fixes (cc-18) |
| `94c6a89` | 2026-09-02T02:40:08 | CC-19 | fix(discovery): Brazil and Mexico source cards — review round 1 fixes; round 2 pending (cc-19) |
| `67434d7` | 2026-09-02T02:40:09 | CC-20 | fix(discovery): global OER, public-domain and open-web corpora source cards — review round 2 fixes (cc-20) |
| `407f9fb` | 2026-09-02T02:53:14 | orchestrator | fix(corpus): land the rights-policy companion (RightsPolicy, TRAINING_RIGHTS_POLICY, purpose_blockers) that release_gate |
| `120a134` | 2026-09-02T04:37:28 | CC-18 | fix(discovery): Japan, South Korea, Germany and France source cards — final review-round fixes (cc-18) |
| `92682a8` | 2026-09-02T04:37:28 | CC-19 | fix(discovery): Brazil and Mexico source cards — review round 2 fixes (cc-19) |
| `0fb9132` | 2026-09-02T04:37:29 | CC-20 | fix(discovery): global OER, public-domain and open-web corpora cards — final review-round fixes (cc-20) |
| `483d4d9` | 2026-09-02T04:39:09 | CC-07 | feat(governance): close the five open ai-svc/tutor/speech-eval gaps — tenant-attributed budgets on every gateway call, n |
| `3156ef2` | 2026-09-02T04:54:22 | CC-28 | feat(data-release): family-separated dataset release path — quality gates, versioned release families, two-person approv |
| `9d9bd4b` | 2026-09-02T05:03:14 | orchestrator | fix(speech-eval): bind the native fetch fallback in the ai-svc ASR provider (unbound-fetch gate) |
| `8a2ee98` | 2026-09-02T05:26:20 | orchestrator | fix(db): journal migration 0255 (acquisition ledger) ahead of 0256 — the Drizzle schema already declared its tables |
| `9e1e8d4` | 2026-09-02T06:19:21 | CC-24 | feat(acquisition): immutable rights-gated downloader and raw landing zone — signed-plan verification, budgets and stop c |
| `aac92cf` | 2026-09-02T06:33:09 | CC-05 | docs(model-program): runbook section 3 describes the workload-identity production auth actually wired (CC-05 follow-up) |
| `b20763b` | 2026-09-02T06:35:45 | CC-25 | fix(normalize): strict one-to-one descendant scope links with a linker-independent invariant guard, receipt-verified der |
| `61bb4bf` | 2026-09-02T06:38:35 | CC-00 | docs(model-program): CC-00 orchestrator records at wave-B end — evidence index, dependency status, open blockers and mer |
| `9ec3b26` | 2026-09-02T07:07:09 | orchestrator | chore(governance): cross-mission follow-ups — contract sourceId for third-party exclusions, fifth (interaction-research) |
| `2360f69` | 2026-09-02T07:10:05 | CC-25 | docs(cc-25): add the seven review-round-2 evidence transcripts referenced by artifact-digests.json |
| `1cb9a9d` | 2026-09-02T07:18:32 | CC-23 | feat(decision-ledger): consolidate discovery into a chain-bound source decision ledger and a human-approved acquisition  |
| `cf27b34` | 2026-09-02T12:30:28 | CC-29 | feat(bakeoff): base-model candidate registry with signed snapshots, upstream re-check, legal review and training admissi |
| `17e858d` | 2026-09-02T12:53:27 | CC-31 | feat(embed): aivo-embed training path — rights-bound pair construction, leakage-proof learner/authority-disjoint splits  |
| `110db93` | 2026-09-02T13:39:26 | CC-32 | feat(shadow-models): aivo-kt and aivo-policy training paths with shadow-only seams — leakage-proof learner-disjoint/temp |
| `e247351` | 2026-09-02T13:42:10 | CC-05 | feat(db): migration 0258 model_serving_shared_state — cluster-wide replay tracking and runtime kill switch tables for th |
| `3325328` | 2026-09-02T13:42:40 | orchestrator | docs(ledger): P0-AUTH-STATIC-TOKEN — migration 0258 is filed; only the live cutover remains BLOCKED_REAL_ENV |
| `6613b66` | 2026-09-02T13:49:05 | orchestrator | fix(ci): embed artifact names its model-serving family route, not the OpenAI-compatible path; pin tokenizers for the bak |
| `ecfe214` | 2026-09-02T14:17:15 | orchestrator | fix(ci): ml-validate — lift raw-zone immutability before the bakeoff test deletes its cache; pin sqlalchemy for the KT s |
| `d290967` | 2026-09-02T14:44:13 | orchestrator | fix(ci): ml-validate — pydantic and httpx for the KT shadow-loop tests that import the mastery-svc owner (same pins as s |
| `ea59623` | 2026-09-02T15:58:04 | CC-30 | feat(training): EduCore adapter training path — signed run envelopes, approved-base preflight, digest-verified weights-o |
| `ebc16a6` | 2026-09-02T15:58:04 | orchestrator | fix(mastery-svc): DKT checkpoint loads weights-only after digesting the served bytes — closes NEW-TORCH-LOAD-PICKLE |
| `bf04955` | 2026-09-02T16:55:46 | CC-29 | feat(training): run_qlora refuses any candidate the registry has not admitted — training_admission on the run inputs bef |
| `e0803bb` | 2026-09-02T20:23:47 | CC-34 | feat(evals): full qualification evaluation for EduCore candidates — signed run manifests, pack/probe-set integrity, priv |
| `5fd4d01` | 2026-09-03T01:28:50 | CC-35 | feat(serving): governed model export and shadow plane — reproducible signed serving bundles (weights-only, SBOM, registr |
| `5182c2c` | 2026-09-03T05:23:18 | CC-35 | fix(serving): shadow-evaluation stop path writes its ledger record atomically and never refuses a long operator reason ( |
| `f96b74c` | 2026-09-03T06:13:26 | CC-36 | feat(serving): inference topology qualification and governed canary — capacity/cost matrix over fake clusters with pinne |
| `feca6ca` | 2026-09-03T06:13:48 | CC-00 | docs(model-program): CC-00 orchestrator records at wave-C end — evidence index, dependency status, open blockers and mer |
| `7287482` | 2026-09-03T07:33:25 | CC-37 | docs(certification): CC-37 independent final certification — per-family/per-stage decisions, truth files reconciled to t |
