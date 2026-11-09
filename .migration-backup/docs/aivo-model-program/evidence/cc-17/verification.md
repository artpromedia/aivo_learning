# CC-17 — Discover and classify GCC (UAE, Saudi Arabia, Qatar), India, Singapore and Philippines sources — verification

- **Base SHA (audited origin/main):** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Working-tree HEAD when this mission ran:** `dea2686d825fa158ffa97c2ecfaf0fc336b97196` (branch `claude/implement-prompts-2uba3c`; other missions' commits sit on top of the base SHA)
- **UTC start (program):** 2026-09-01T19:55:22Z · **UTC end (this bundle):** 2026-09-02T00:49:20Z
- **Toolchain:** python 3.11.15 (pypdf 6.16.2 for PDF notice extraction), node v22.22.2, curl through the session HTTPS proxy (CA bundle `/root/.ccr/ca-bundle.crt`; TLS verification never disabled); no GPU, no object store, no RunPod.
- **Areas written:** `docs/aivo-model-program/evidence/cc-17/**` only. No code, schema, CLI, authority-graph or orchestrator-owned file was modified. No `git commit`.

## Overall status: HOLD

Discovery and rights classification are complete and validated (44 cards, CLI 0 errors, strict mode 0 suggestion/issue disagreements), but (a) the raw-evidence object store is BLOCKED_REAL_ENV, (b) fourteen authority hosts — including the P0 Qatar MoEHE and Saudi ETEC/iEN — could not be retrieved from this network (TLS chain verification failures, connection resets, proxy 502, WAF 403, geo-block 403), and (c) every classification is an automation suggestion awaiting two-person human decisions (CC-11 §4). **No card is TRAINING_CANDIDATE**; nothing here approves anything.

## Deliverables (all under `docs/aivo-model-program/evidence/cc-17/`)

| File | Purpose |
|---|---|
| `source-cards/<source_id>.json` (44 cards) | One card per (authority, source, exact edition/version, language); validated against `packages/curriculum-source-contract/schemas/TrainingSourceCard.schema.json` through `ml/scripts/source_cards.py` |
| `gcc-in-sg-ph-authority-coverage.csv` (+ `.legend.json`) | 60 rows: authority_id, jurisdiction_path, framework, version, effective dates, subjects, grades/stages, languages, coverage_state, rights_blocker, source cards, suggested classification, licence identifier + snapshot digest, retrieval status, access method, quote key — 44 card rows + 16 rows for uncarded/delegated/not-attempted authorities |
| `rights-blockers.json` | source_id → suggestion, issues, blocker, exact grant needed, authority contact channel TYPE; plus 12 uncarded sources with the reason no card exists |
| `recommended-acquisition-plan.json` | wave 0 = outreach only (0 bytes); conditional waves with ESTIMATES and their basis, measured sizes, grade-band/domain/language balance, rate limits, stop conditions; `status: "NOT_APPROVED — requires CC-23 human approval"` |
| `eval-leads.json` | 7 evaluation-only probe FAMILIES (GCC routing, India board-vs-state routing, standards-code hallucination, grade/stage appropriateness, language routing, version grounding, rights awareness) — templates only, no answers; HOLD for educator-authored private holdouts |
| `authority-outreach/<authority_id>.md` (11 packets) | sa-moe, sa-etec, qa-moehe (P0 first), ae-moe, ae-du-khda (+ADEK/SPEA), in-ncert, in-cbse, in-cisce, in-mh-balbharati, sg-moe (+SEAB), ph-deped (+LRMDS) |
| `authority-graph-gaps.json` | proposed authorities sa-etec, in-dl-doe (+ subdivision IN-DL), in-mh-balbharati, sg-seab, in-kl-kite; proposed editions; grade-scheme evidence for SA-GRADES / SG-PRIMARY / PH-K12 (none for QA-GRADES); two schema findings for CC-11 |
| `retrieval-log.json` | every fetch (180): requested/final URL, HTTP status, retrieved_at_utc, ETag/Last-Modified, sha256, byte length, curl exit/error, User-Agent, outcome, ≤ 400-char verbatim operative quote, `evidence_object_ref: null`, `evidenceStoreStatus: "BLOCKED_REAL_ENV"`; plus HEAD-only size measurements |
| `cli-validate-strict.json` | machine-readable output of `source_cards.py --json validate --strict` |
| `verification.md`, `artifact-digests.json` | this file; sha256 of every file in the bundle |

## Commands run (exact) and results

| command | result |
|---|---|
| `python ml/scripts/source_cards.py validate ml/tests/fixtures/source-cards/` (CLI smoke test before use) | 12 ok, 1 failed (the intentionally invalid fixture) — CLI healthy |
| `python ml/scripts/source_cards.py validate docs/aivo-model-program/evidence/cc-17/source-cards/` | **44 ok, 0 failed** — exit 0 (PASS) |
| `python ml/scripts/source_cards.py --json validate --strict docs/aivo-model-program/evidence/cc-17/source-cards/ > docs/aivo-model-program/evidence/cc-17/cli-validate-strict.json` | **44 ok, 0 failed, 0 suggestion/issue disagreements** — exit 0 (PASS). `--json` is a global flag and must precede the sub-command (same finding as CC-14) |
| `node scripts/ci/check-no-large-weights.mjs` | `self-test passed`, `PASS: total=0` — exit 0 (PASS) |
| `find docs/aivo-model-program/evidence/cc-17 -type f -size +200k` | no files (largest: retrieval-log.json 148,954 bytes) (PASS) |
| `find … \( -name "*.body" -o -name "*.headers" -o -name "*.pdf" -o -name "*.html" -o -name "*.htm" \)` under the evidence dir | 0 — no fetched bytes committed (PASS) |
| e-mail-address scan (`[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}`) and known phone-number / `[at]`/`[dot]` fragments from the RBSE footer and NCERT press release | 0 hits (PASS); remaining 10+-digit sequences are sha256 digests, timestamps and the Saudi DGA portal registration number 20260518160 (organisational, quoted from the page) |
| `git status --short` | only `?? docs/aivo-model-program/evidence/cc-17/` attributable to this mission (PASS) |
| Fetch policy (every fetch) | `curl -sSL --max-time 30 --max-filesize 5000000 -D <headers> -o <body> <url>` through the proxy; bodies in the session scratchpad only; 18,977,708 bytes total in the scratchpad, none committed; one retry per failed host with curl's default User-Agent; bot challenges / WAF blocks / geo-blocks not circumvented |

Fetch outcomes (180): RETRIEVED 88 · UNRETRIEVED (connection reset) 32 · HTTP 404 19 · HTTP 403 15 · TLS chain verification failure 14 · proxy CONNECT 502 6 · server legacy TLS renegotiation 4 · timeout 1 · TRUNCATED at the 5 MB cap (NCF-SE 2023, 47,030,865 bytes by HEAD) 1.

Validation samples (terms-bearing documents, not corpus): NCERT Class 10 Mathematics prelims 1,969,484 bytes (en) + 2,444,868 bytes (hi) — **together 4.4 MB, above the ~1 MB-per-source guidance; the Hindi prelims were fetched to record the Hindi edition's ISBN/notice and no further NCERT bytes were fetched**; CBSE CT&AI curriculum 1,852,288 bytes (HEAD-measured first); Saudi 1442H study plan 413,997 bytes; MOE Singapore Primary Science Syllabus 2023 1,006,566 bytes; UP Board syllabus PDF 152,102 bytes; NCERT press release 200,404 bytes. All other fetches were landing/terms/robots pages.

## Classification outcome (suggestions only)

{REJECTED: 25, HOLD_RIGHTS_UNCLEAR: 19, TRAINING_CANDIDATE: 0} across 44 cards · by jurisdiction {AE: 5, SA: 3, QA: 1, IN: 23, SG: 8, PH: 4} (India: national 10, Maharashtra 3, Kerala 3, Uttar Pradesh 3, Rajasthan 2, Gujarat 1, Delhi 1) · card languages: ar-AE, ar-SA, en-AE, en-IN, en-PH, en-QA, en-SA, en-SG, gu-IN, hi-IN, ml-IN, mr-IN, zh-SG (+ additionalLanguages ar-AE, ar-QA, en-IN, fil, hi-IN, ms-SG, ta-SG, ur-IN, zh-SG).

Rule applied consistently (recorded in rights-blockers.json): an explicit reservation with no permission path, or an explicit noncommercial / no-modification restriction, or a robots `Content-Signal: ai-train=no` → prohibited facts → **REJECTED** (reversed only by a new evidence revision carrying a written grant); no statement located (footer copyright line, JavaScript shell, HTTP 403) → `rights-not-established` → **HOLD_RIGHTS_UNCLEAR**.

- **REJECTED (25):** Saudi MoE portal (ar/en) and study plan ('educational purposes … not for profit'; 'does not guarantee the user any rights, licenses'); NCERT portal/textbooks/Class 10 Mathematics en+hi (ALL RIGHTS RESERVED, prior permission; 2024 press release); CISCE (geo-block + Content-Signal ai-train=no); UP Board portal/syllabus/PDF (Content-Signal ai-train=no); GSHSEB ('All rights reserved'); Balbharati licensing policy (licence required for any reproduction); MOE Singapore portal + four level pages + Primary Science syllabus ('non-commercial educational use only … All other rights reserved'); SEAB; DepEd portal/MATATAG/K to 12 (RA 8293 §176.1 prior-approval-for-profit + HTTP 403) and LRMDS (CC BY-NC-SA wording); u.ae/TDRA (context).
- **HOLD_RIGHTS_UNCLEAR (19):** UAE MoE en/ar (no terms located), ADEK (TAMM terms JS-rendered), SPEA (all IP reserved, no reuse clause); Qatar open-data licence (CC BY 4.0-based national licence, PDF unretrieved; datasets only); CBSE portal + 2025-26 + 2026-27 + CT&AI (no terms located); DIKSHA (terms JS-rendered; item licences vary); Maharashtra board (JS shell); Balbharati portal policy (free reproduction with acknowledgement, silent on commercial use/derivatives); Kerala SCERT portal/textbooks/Samagra; Rajasthan portal/syllabus; Delhi DoE; Singapore Open Data Licence v1.0 (datasets only; model training not named).

## Readiness per acceptance criterion

| criterion (verbatim) | status | proof |
|---|---|---|
| UAE emirate/framework, Saudi, Qatari, Indian board/state, and language variants are representable. | PASS (representation) / HOLD (Qatar evidence) | Distinct jurisdictionPaths on cards: AE, AE/AE-AZ, AE/AE-SH (KHDA AE/AE-DU in CSV/blockers), SA, QA, IN, IN/IN-MH, IN/IN-KL, IN/IN-UP, IN/IN-GJ, IN/IN-RJ, IN/IN-DL, SG, PH; UAE school-framework delegation rows (ae-sf-british/american/indian-cbse) in the coverage CSV; separate Arabic and English cards for Saudi (Arabic authoritative) and separate en/hi NCERT edition cards; Qatar MoEHE could not be carded (TLS) — represented in the CSV, blockers and the P0 packet |
| No UAE, Saudi, Qatari, NCERT, CBSE, Singapore MOE, or DepEd content is marked training-eligible without explicit evidence. | PASS | `cli-validate-strict.json`: 0 × TRAINING_CANDIDATE; every card has `review: {}`, `decisions: []`; the CLI's own `evidenceSuggestion` equals the recorded suggestion for all 44 cards |
| Rights blockers and acquisition priorities are machine-readable. | PASS | `rights-blockers.json` (44 cards + 12 uncarded), `recommended-acquisition-plan.json` (priorities P0/P1/P2, waves, stop conditions), `gcc-in-sg-ph-authority-coverage.csv` |

## BLOCKED_REAL_ENV / HOLD items

1. **Evidence object store — BLOCKED_REAL_ENV.** No object-store credentials exist here. The card schema requires a non-null `evidenceObjectRef`, so every card carries a deterministic PENDING reference `aivo-evidence://blocked-real-env/cc-17/<fetch-key>` whose sha256 is the real digest of the retrieved bytes; `retrieval-log.json` records `evidence_object_ref: null` + `evidenceStoreStatus: "BLOCKED_REAL_ENV"`. Operator runbook: re-fetch each URL in `retrieval-log.json`, verify the sha256, store the bytes, replace the pending URI (a changed digest = new evidence revision, review re-opens).
2. **Qatar MoEHE — HOLD (P0).** `www.edu.gov.qa` and `edu.gov.qa` fail TLS chain verification from this network (curl exit 60; verification not disabled); no card can be written without an HTTP response. Retry from a permitted network; send `authority-outreach/qa-moehe.md`.
3. **Saudi ETEC / iEN / open data — HOLD (P0).** Connection reset / proxy 502 on both attempts (proxy relay reports the upstream tunnel closing after ~12 s). Retry; send `sa-moe.md` and `sa-etec.md`.
4. **KHDA (Dubai) — HOLD.** TLS chain verification failure on `web.khda.gov.ae`.
5. **India state hosts — HOLD.** Tamil Nadu DGE (TLS chain), TN Textbook Corp / Karnataka KSEAB + KTBS / AP BSE + SCERT / Telangana BSE + SCERT / Gujarat GCERT / ePathshala (connection reset or proxy 502), West Bengal WBBSE/WBCHSE (server requires legacy TLS renegotiation). Madhya Pradesh was not attempted (outside the prompt's priority list). CISCE is geo-blocked (HTTP 403) and reserves AI training in robots.txt.
6. **DepEd — HOLD.** Every `deped.gov.ph` page answers HTTP 403 (WAF image page); DepEd Commons proxy 502; the official gazette copy of RA 8293 is behind a Cloudflare challenge (the statute text was quoted from the lawphil.net mirror and labelled as such). MATATAG version identifiers on the card are labelled UNVERIFIED and the issuing DepEd Order number is deliberately not asserted.
7. **JavaScript-rendered terms — HOLD.** TAMM (ADEK), DIKSHA, Maharashtra board, Samagra (KITE), Qatar open-data terms page: HTTP 200 but no legible operative text; recorded as `rights-not-established`.
8. **Oversized documents — HOLD.** NCF-SE 2023 (47,030,865 bytes) and CBSE Secondary Part-1 2026-27 (22,529,690 bytes) exceed the 5 MB single-page cap; HEAD-measured and listed, in-document notices unverified.
9. **Human decisions — HOLD.** All `review` blocks are `{}` and `decisions` are `[]`; signed decisions require `AIVO_TRAINING_RECEIPT_KEY_V<N>` and two authorised reviewers.
10. **Registry import — BLOCKED_REAL_ENV.** `POST /internal/model-program/source-cards/import` needs a running model-serving-svc and a `program.govern` credential; until then the graph's `sourceCardIds` stay empty and coverage stays `registered`.

## Findings for other owners (not patched here)

- **CC-11:** (a) `authority.kind` has no `regulator` value — KHDA/ADEK/SPEA are carded as `state_education_agency`; (b) transport-level failures (no HTTP status) cannot be represented (`httpStatus` minimum 100) — such sources are recorded only in the CSV/blockers; (c) `--json`/`--now`/`--schema` are global flags that must precede the sub-command (doc §8 lists them after the path).
- **CC-12:** proposed authorities `sa-etec`, `in-dl-doe` (+ subdivision `IN-DL`, missing although the prompt names Delhi), `in-mh-balbharati`, `sg-seab`, `in-kl-kite`; proposed editions; SA-GRADES / SG-PRIMARY / PH-K12 stage evidence — `authority-graph-gaps.json`.
- **Proxy/network:** 14 government hosts fail TLS chain verification through the egress proxy and 36 connections were reset upstream — rights-evidence retrieval for GCC and Indian state authorities needs a network path an operator can validate (recorded, not worked around).

## Rollback

Delete `docs/aivo-model-program/evidence/cc-17/` (the mission's only footprint). No migrations, code, config or shared files were touched.

## Operator actions

1. Provision the rights-evidence object store; run the re-fetch/verify/store runbook from `retrieval-log.json`.
2. Send the eleven outreach packets — Saudi (sa-moe, sa-etec) and Qatar (qa-moehe) first — through the authorities' organisational channels; record replies as new evidence revisions (`commercial-grant` + `agreementReference`).
3. Retry the fourteen unretrieved hosts from a permitted network; card them with new fetch keys (never fabricate an HTTP status).
4. Queue the 44 cards for two-person review in `/platform/intel/licenses` once imported; nothing may be granted while every card carries `rights-not-established` / prohibited facts.
5. Do not fetch any corpus bytes before the CC-11 raw-zone gate and a signed decision exist; wave 0 of `recommended-acquisition-plan.json` acquires 0 bytes and every later wave is NOT approved.
