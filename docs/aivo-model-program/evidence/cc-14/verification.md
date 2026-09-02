# CC-14 — Discover and classify England, Scotland, Wales, Northern Ireland and Ireland sources — verification

- **Base SHA (audited origin/main):** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Working-tree HEAD when this bundle was finalised:** `53c61771c66ba0a4ad4871960231c31f44b15f44` (branch `claude/implement-prompts-2uba3c`; other missions' commits are on top of the base SHA; CC-14 made no commit)
- **UTC start (program):** 2026-09-01T19:55:22Z · **round-1 bundle end:** 2026-09-01T22:54:45Z · **round-2 bundle end (this file):** 2026-09-02T00:30:19Z
- **Toolchain:** python 3.11 (pypdf available for PDF text extraction), node v22.22.2, curl via the session HTTPS proxy (CA bundle `/root/.ccr/ca-bundle.crt`); no GPU, no object store, no RunPod.
- **Areas written:** `docs/aivo-model-program/evidence/cc-14/**` only. No code, schema, CLI, graph or orchestrator-owned file was modified. No `git commit`.

## Overall status: HOLD

Discovery and rights classification are complete and validated (48 cards, CLI 0 errors, strict 0 disagreements), but (a) the raw-evidence object store is BLOCKED_REAL_ENV, (b) four authorities (CCEA, NCCA/curriculumonline, Department of Education IE/gov.ie, and the DfE AI Content Store terms) could not be retrieved, and (c) every classification is a suggestion awaiting two-person human decisions (CC-11 §4). Nothing here approves anything.

## Review round 2 (2026-09-02) — independent reviewer defects and fixes

The independent reviewer returned FIX_REQUIRED with two P1 and five P2 defects. Every one was fixed inside `evidence/cc-14/**`; 40 cards carry `automation.extractor = cc14-discovery-extractor/1.1` and a round-2 `extractedAtUtc`; the other 8 cards are byte-identical to round 1.

| # | severity | defect | fix | proof |
|---|---|---|---|---|
| 1 | P1 | `gb-eng-dfe-nc-2014` (collection) was TRAINING_CANDIDATE while 15 of its 17 known descendants are HOLD (14 of 16 PDF attachments unverified) — §3 descendant rule | added a `thirdPartyExclusions` entry with `status: unresolved` naming all 15 unverified and both verified descendants by id; suggestion recomputed with the CC-11 rules module → HOLD_RIGHTS_UNCLEAR; blocker `DESCENDANTS_UNRESOLVED+HUMAN_APPROVAL_PENDING`; plan `governingGates` + per-item `parentGate` state that the two PDFs cannot enter a manifest until the collection is decided with exclusions by id (or the PDFs are re-carded as roots) | `source-cards/gb-eng-dfe-nc-2014.json` (`thirdPartyExclusions[1]`), `cli-validate-strict.json` (evidenceSuggestion HOLD_RIGHTS_UNCLEAR, 0 notes), `rights-blockers.json`, `recommended-acquisition-plan.json` |
| 2 | P1 | Hwb T&Cs prohibit commercial/business use but the six Hwb cards recorded `commercialUse: unclear` and the log quote omitted it | verbatim T&Cs text captured from the recorded bytes (sha256 `685005…`, re-fetched byte-identical 2026-09-02): 'You must not to use our Website for any commercial or business purposes' [sic], 'provided for educational purposes only', 'interactive educational purposes only'; the T&Cs (which the copyright statement designates as 'the licence set out in the Terms and conditions') are now the licence snapshot on all six cards; `commercialUse: prohibited`, `modelTraining: unclear`; suggestion → REJECTED absent a Welsh Government grant; blocker `WEBSITE_TERMS_PROHIBIT_COMMERCIAL_USE`; outreach packet, coverage CSV, plan wave 3 and eval-leads updated | six `source-cards/gb-wls-hwb-*.json`, `retrieval-log.json` (`hwb-terms`, `hwb-terms-refetch-1`), `rights-blockers.json`, `authority-outreach/gb-wls-hwb.md` |
| 3 | P2 | Oak T&Cs / API T&Cs / GOV.UK pages are dynamic markup — raw digests not reproducible, so `licence.snapshot.sha256` (Oak Collection 1) and the API robots snapshot could never be verified by the runbook | re-fetched Oak T&Cs ×2, API T&Cs ×1, GOV.UK collection ×1 (different raw sha256 at identical lengths); defined `normalised-text-v1` (below), validated identical text digests across every fetch; `oak-national-academy-collection-1-pre-2022.licence.snapshot` and the API/bulk `robotsOrApiTerms.snapshotSha256` now carry the text digest with pending URI `…/<key>-text`; `retrievalEvidence` keeps the raw digest; `volatile: true` + `derivedTextSnapshot` recorded in the log; runbook amended | `retrieval-log.json` (`reviewRound2`, `*-refetch-*`, `derivedTextSnapshot`), the Oak cards |
| 4 | P2 | The two TRAINING_CANDIDATE PDFs assert OGL-UK-3.0 although the 2013 in-document notice is version-unspecified and links the unversioned OGL URL | verbatim notice quoted on both cards; fetched OGL v2.0 (`ogl2`, sha256 `f43b7673…`) and the unversioned URL (`ogl-unversioned` → resolves to `…/version/3/`, bytes identical to `ogl3`); v2/v3 freedoms compared; recorded that neither page prints an issue date so the governing version is NOT established from fetched evidence — legal must confirm; blocker `…+OGL_VERSION_UNCONFIRMED` | the two `*-ks1-2-pdf.json` cards, `rights-blockers.json`, `retrieval-log.json` |
| 5 | P2 | `termsEffectiveFrom` carried fetch/edition dates (DE NI 2026-09-01, EYFS 2026-09-01, Education Scotland 2017-01-01) | uniform basis rule applied to every card (table below): value kept only where a date is printed on the terms text or on the item revision carrying the licence notice; omitted on 18 cards (→ `terms.no_effective_from`, HOLD unchanged); basis sentence added to each affected card's `robotsOrApiTerms.note` | cards listed below, `cli-validate-strict.json` |
| 6 | P2 | `authority_id` column carried annotations that break the join against CC-12 ids | bare graph ids only; new `publisher` (`gb-eng-oak`) and `proposed_authority_id` (`gb-nir-deni`, `ie-doe`) columns inserted after `authority_id`; other columns unchanged (Hwb / England rows' `rights_blocker` updated for fixes 1–2) | `uk-ie-authority-coverage.csv` (25 rows, 18 columns) |
| 7 | P2 | Oak API card attributed "will request access to usage data" to the API T&Cs | sentence attributed to the API overview docs page (`oak-api-overview`, sha256 `66ca74d8…`); the T&Cs' own clause quoted verbatim: 'We may remotely monitor and audit your use of the API and the API Data … you hereby consent to such monitoring and auditing …'; blocker detail/grant updated | `source-cards/oak-curriculum-api.json`, `rights-blockers.json` |

### termsEffectiveFrom basis rule (applied in round 2)

`termsEffectiveFrom` = the date printed on the licence/terms text itself (custom terms: 'Updated …' / 'Last updated …') or on the item revision that carries the licence notice (GOV.UK pages: printed 'Published/Last updated' of the OGL-footered page; PDFs with an in-document notice: HTTP `Last-Modified` of the exact bytes; Oak Collection 2: the T&Cs-defined 1 September 2022 boundary). It is **omitted** when only a year or no date is evidenced (→ `terms.no_effective_from`, an unclear-class issue that keeps the card HOLD).

| cards | old | new | basis |
|---|---|---|---|
| `gb-eng-dfe-nc-2014` | 2014-09-01 | 2014-07-16 | printed 'Last updated 16 July 2014' on the OGL-footered collection page |
| 15 NC PoS/framework page cards | 2014-09-01 | = printed page date (2013-09-11 … 2021-09-28; equals each card's version) | printed 'Published/Last updated' on the OGL-footered publication page |
| `gb-eng-dfe-nc-2014-maths-ks1-2-pdf` / `-science-ks1-2-pdf` | 2014-09-01 | 2014-07-22 / 2015-05-05 | HTTP Last-Modified of the bytes carrying the in-document notice ('© Crown copyright 2013' is year-only and not used) |
| `gb-eng-dfe-eyfs-statutory-framework` | 2026-09-01 | 2026-09-01 (unchanged value) | printed 'Last updated 1 September 2026' on the OGL-footered page — the coinciding statutory date and the fetch date are explicitly NOT the basis |
| `gb-nir-deni-curriculum-pages`, `-2028-consultation` | 2026-09-01 | omitted | DE NI pages carry no OGL footer; Crown copyright page undated |
| `gb-sct-es-cfe-eos`, `-benchmarks`, `-eos-numeracy-maths-en`, `-gd` | 2017-01-01 | omitted | no OGL footer on the pages, no notice in the PDFs; site terms give only '© Crown copyright 2022' |
| `gb-wls-wg-cfw-statements-of-what-matters-code-en/-cy`, `-progression-code-en/-cy` | 2023-06-02 / 2021-11-15 | omitted | gov.wales/llyw.cymru pages carry no OGL footer (copyright statement is a separate undated page); PDF notice year-only |
| six `gb-wls-hwb-*` | 2024-08-31 | 2025-06-30 | printed 'Last updated 30 June 2025' on the Hwb T&Cs (the licence) |
| `oak-national-academy-collection-1-pre-2022` | 2022-09-01 | 2026-08-20 | printed 'Updated 20 August 2026' on the T&Cs revision snapshotted |
| `oak-national-academy-collection-2-post-2022`, `oak-lesson-…`, `oak-curriculum-api`, `…-bulk-download-json` | unchanged | 2022-09-01 / 2026-07-31 | T&Cs-defined OGL boundary; printed 'Updated 31 July 2026' on the API T&Cs |

### Normalised-text digest for dynamic HTML terms pages (`normalised-text-v1`)

Method: Python 3.11 `html.parser` (`convert_charrefs=True`); drop the subtrees of `<script>`, `<style>`, `<noscript>`, `<template>`, `<svg>`; join the remaining text nodes with single spaces; collapse every whitespace run to one space; strip; encode UTF-8; sha256. Validation (all bytes in the session scratchpad, none committed): Oak T&Cs raw digests `d91d8fa2…` / `7447db18…` / `a5320495…` (all 395,183 bytes) → one text digest `7bd0176fccc235d42e6577f0780bfcf086fd96c99255c181706ffab43b619a41` (26,152 UTF-8 bytes); Oak API T&Cs raw `e429f047…` / `69189318…` (358,444 bytes) → `d2af5275398db2f8ded3c85cff05f8c7a3ace06f85833591e043207dca51a414`; GOV.UK collection raw `f3e09f7a…` / `5c29f5af…` (88,777 bytes; weak ETag = sha256 prefix) → `16ca585ce7f88b57e290f871f5f9fba7e785a8c578aee66c38d332a325dc1b59`; Hwb T&Cs raw digest reproducible (`685005…` both days) → `173c14d8ec2234d5b102999872e0baa0c5c0440b261a219789da40b914248222`. **Runbook amendment:** for every `retrieval-log.json` entry flagged `volatile: true`, the operator verifies `derivedTextSnapshot.sha256` (recomputed with this method on the re-fetched bytes) instead of `contentSha256`, and stores the raw bytes and the normalised text as two objects (`pendingEvidenceObjectUri` and `derivedTextSnapshot.pendingEvidenceObjectUri`).

## Deliverables (all under `docs/aivo-model-program/evidence/cc-14/`)

| File | Purpose |
|---|---|
| `source-cards/<source_id>.json` (48 cards) | One card per (authority, source, exact edition/version, language); validated against `packages/curriculum-source-contract/schemas/TrainingSourceCard.schema.json` through `ml/scripts/source_cards.py` |
| `uk-ie-authority-coverage.csv` | authority_id (bare CC-12 ids), publisher, proposed_authority_id, jurisdiction_path, framework, version, effective dates, subjects, grades/stages, languages, coverage_state, rights_blocker (+ source cards, licence snapshot digest, cadence, access, retrieval status) — 25 rows |
| `rights-blockers.json` | source_id → blocker, exact grant needed, authority contact channel TYPE (no addresses); suggestion/issues resynced from every card |
| `recommended-acquisition-plan.json` | bounded first wave (England only), later waves, estimates with basis, rate limits, stop conditions, parent-collection gate; `status: "NOT_APPROVED — requires CC-23 human approval"` |
| `eval-leads.json` | evaluation-only probe FAMILIES (jurisdiction routing, standards-code hallucination, stage mapping, language routing, version grounding, rights awareness) — templates only, no answers; status HOLD for educator-authored private holdouts |
| `authority-outreach/<authority_id>.md` (6 packets) | gb-eng-dfe, gb-eng-oak (proposed id), gb-sct-es, gb-wls-hwb (revised), gb-nir-ccea (+DE NI), ie-ncca (+DoE IE) |
| `authority-graph-gaps.json` | proposed authorities `gb-nir-deni`, `ie-doe`; Oak as a publisher record (not an authority); proposed editions; grade-scheme evidence for the declared-but-unmapped GB-NIR-KS / GB-SCT-CFE / GB-WLS-STEPS |
| `retrieval-log.json` | every fetch (129; 122 in round 1 + 7 in round 2): final URL, HTTP status, retrieved_at_utc, ETag/Last-Modified, sha256, byte length, ≤400-char verbatim operative quote, `evidence_object_ref: null`, `evidenceStoreStatus: "BLOCKED_REAL_ENV"`, `volatile` flags and `derivedTextSnapshot` objects |
| `cli-validate-strict.json` | machine-readable output of `source_cards.py --json validate --strict` (round-2 run) |
| `verification.md`, `artifact-digests.json` | this file; sha256 of every file in the bundle |

## Commands run (exact) and results — round 2 (all re-run on the fixed bundle)

| command | result |
|---|---|
| `python ml/scripts/source_cards.py validate docs/aivo-model-program/evidence/cc-14/source-cards/` | **48 ok, 0 failed** — exit 0 (PASS) |
| `python ml/scripts/source_cards.py --json validate --strict docs/aivo-model-program/evidence/cc-14/source-cards/ > docs/aivo-model-program/evidence/cc-14/cli-validate-strict.json` | **48 ok, 0 failed, 0 suggestion/issue disagreements** (nowIso 2026-09-02T00:26:53Z) — exit 0 (PASS). `--json` is a global flag and must precede the sub-command (doc §8 mismatch reported to CC-11, not patched) |
| `python ml/scripts/source_cards.py validate ml/tests/fixtures/source-cards/` (CLI smoke test) | 12 ok, 1 failed — the 1 failure is the intentionally invalid fixture; CLI healthy |
| `node scripts/ci/check-no-large-weights.mjs` | `self-test passed`, `PASS: total=0` — exit 0 (PASS) |
| `find docs/aivo-model-program/evidence/cc-14 -type f -size +200k` | no files (largest file 155,458 bytes) (PASS) |
| `find … \( -name "*.body" -o -name "*.headers" -o -name "*.pdf" -o -name "*.html" \)` under the evidence dir | 0 — no fetched bytes committed (PASS) |
| e-mail-address scan over the bundle (`[[:alnum:]._%+-]+@[[:alnum:]-]+\.[[:alnum:].-]+`) | 0 hits (PASS; the Hwb T&Cs support address was deliberately not quoted) |
| `git status --short` | only `?? docs/aivo-model-program/evidence/cc-14/` attributable to this mission (PASS) |
| Round-2 fetches (7, single pages, `curl -sSL --max-time 30 --max-filesize 5000000 -D <headers> -o <body>` through the proxy) | Oak T&Cs ×2, Oak API T&Cs ×1, GOV.UK collection ×1 (volatility checks), Hwb T&Cs ×1 (reproducibility check, HTTP 200, byte-identical), OGL v2.0 page, unversioned OGL URL (→ version/3/, identical bytes to `ogl3`); 16,404,063 bytes now in the scratchpad, none committed |
| Consistency checks (python, in-session) | every `rights-blockers.json` entry's suggestion/issues equal its card's automation block (0 mismatches over 48); every scratchpad body relied on for verbatim quotes re-hashed equal to the recorded digest before quoting |

Fetch outcomes (all 129): {'UNRETRIEVED (HTTP 403)': 23, 'RETRIEVED': 93, 'UNRETRIEVED (HTTP 404)': 10, 'UNRETRIEVED (HTTP 500)': 1, 'TRUNCATED (max-filesize) — not evidence': 1, 'UNRETRIEVED (transport failure': 1}.
Validation samples (content, not terms): GOV.UK NC PDFs 499,934 + 250,526 bytes; Education Scotland E&Os PDFs 467,386 (en) + 333,202 (gd) bytes; gov.wales Code PDF 309,431; llyw.cymru Code PDF 321,510; one Oak lesson HTML page 543,851 bytes — each source ≤ ~1 MB of samples. One round-1 fetch (Oak teachers sitemap) hit the 5,000,000-byte cap (curl exit 63) and is recorded as TRUNCATED / not evidence.

## Classification outcome (suggestions only)

{'HOLD_RIGHTS_UNCLEAR': 39, 'TRAINING_CANDIDATE': 2, 'REJECTED': 7} across 48 cards · by jurisdiction {'GB/GB-ENG': 25, 'GB/GB-NIR': 5, 'GB/GB-SCT': 4, 'GB/GB-WLS': 10, 'IE': 4} · by language {'en-GB': 38, 'gd': 1, 'cy': 5, 'en-IE': 3, 'ga': 1}.

- **TRAINING_CANDIDATE (2, England only):** `gb-eng-dfe-nc-2014-maths-ks1-2-pdf` and `gb-eng-dfe-nc-2014-science-ks1-2-pdf` — in-document '© Crown copyright 2013 … Open Government Licence' notices (version-unspecified; legal to confirm v2/v3) on retrieved bytes; both are children of the HOLD collection, so neither can pass the manifest gate until the collection is decided with exclusions by id. Candidate = queued for two-person human review; not eligibility.
- **REJECTED (7):** `oak-national-academy-collection-1-pre-2022` (non-commercial educational use only; no video download/reproduction; post-2022 OGL terms explicitly do not cover it) and the six `gb-wls-hwb-cfw-*` cards (Hwb T&Cs, the designated licence, prohibit commercial or business use; no OGL statement). A REJECTED suggestion is re-opened only by a new evidence revision (a written grant), never by an override.
- **HOLD_RIGHTS_UNCLEAR (39):** the NC 2014 collection (descendants unresolved) and its 15 PoS/framework page cards (attachments unverified); EYFS; DfE AI Content Store (no terms located); Oak Collection 2, lesson page, API and bulk JSON (third-party assets unresolved, trade marks, API terms); all Scotland (PDFs carry no in-document licence notice; robots.txt HTTP 500; no dated terms); Wales statutory Codes (Crown-copyright notice without licence statement; no dated terms); all Northern Ireland (CCEA HTTP 403 geo-block; DE NI attachments unverified + draft 2028 framework; no dated terms); all Ireland (HTTP 403 Cloudflare challenge / AWS WAF).

## Readiness per acceptance criterion

| criterion (verbatim) | status | proof |
|---|---|---|
| England, Scotland, Wales, Northern Ireland, and Ireland resolve independently. | PASS (discovery scope) | five authority ids from the CC-12 graph (`gb-eng-dfe`, `gb-sct-es`, `gb-wls-hwb`, `gb-nir-ccea`, `ie-ncca`) with distinct jurisdictionPaths on every card; the CSV `authority_id` column now holds bare graph ids (publisher / proposed ids in their own columns); no card or CSV row uses a 'UK National Curriculum' record |
| OGL or other open status is item/version evidence, not a blanket assumption. | PASS | only the two PDF cards with in-document notices are TRAINING_CANDIDATE, and even they record the OGL version ambiguity for legal; the collection whose footer is OGL is HOLD because 15 descendants are unverified; pages whose attachments were not verified and PDFs without in-document notices are HOLD; `termsEffectiveFrom` is set only from dated licence evidence; Hwb has no OGL statement and its T&Cs prohibit commercial use → REJECTED |
| Pre-September-2022 Oak content remains blocked from commercial model training absent a separate grant. | PASS | `oak-national-academy-collection-1-pre-2022` → REJECTED (`licence.model_training_prohibited`, `licence.noncommercial`); licence snapshot = normalised-text digest of the T&Cs revision 'Updated 20 August 2026' (verifiable despite dynamic markup); separate card from Collection 2; `rights-blockers.json` names the separate written grant |
| Third-party exclusions are represented at asset/item level. | PASS (as far as evidence allows) | `thirdPartyExclusions[]` on every card (OGL exemptions, Oak in-resource assets / sign-in-gated content / exam-board-keyed KS4 units / brand assets, Education Scotland photos/videos, Hwb third-party content, CCEA/SEC exam materials) plus the collection-level descendant exclusion naming 17 descendant ids; unenumerated classes are `unresolved` (blocks), enumerated classes `excluded` |

## BLOCKED_REAL_ENV / HOLD items

1. **Evidence object store — BLOCKED_REAL_ENV.** No object-store credentials exist here. The card schema requires `evidenceObjectRef {uri, sha256}` (non-null), so every card carries a deterministic PENDING reference `aivo-evidence://blocked-real-env/cc-14/<fetch-key>` (or `<fetch-key>-text` for normalised-text snapshots) whose sha256 is the real digest of the retrieved bytes/text; `retrieval-log.json` records `evidence_object_ref: null` + `evidenceStoreStatus: "BLOCKED_REAL_ENV"`. Operator runbook: re-fetch each URL in `retrieval-log.json`; for entries flagged `volatile: true` verify `derivedTextSnapshot.sha256` (method above), otherwise verify `contentSha256`; store the object(s); replace the pending URI (a changed digest = new evidence revision, review re-opens).
2. **NC 2014 collection descendant gate — HOLD.** `gb-eng-dfe-nc-2014` cannot be granted until its 15 unverified page cards are decided (per-attachment cards, single-file validation fetches) or excluded by id; the two TRAINING_CANDIDATE PDFs are gated on that decision (or on re-carding as roots) and on legal confirming the governing OGL version for the 2013 unversioned notices.
3. **Hwb (Wales) — REJECTED absent grant.** The Hwb T&Cs prohibit commercial or business use; only a written Welsh Government grant superseding that prohibition (outreach packet `gb-wls-hwb.md`) can re-open the six cards as a new evidence revision.
4. **CCEA (Northern Ireland) — HOLD.** Every ccea.org.uk URL including robots.txt answered HTTP 403 'Your IP or Country has been blocked by CCEA'. Retry from a permitted network or via outreach (`authority-outreach/gb-nir-ccea.md`).
5. **NCCA / curriculumonline.ie / gov.ie (Ireland) — HOLD.** Cloudflare JavaScript challenge and AWS WAF 403 on every page; not circumvented; one retry with curl's default User-Agent. Outreach packet `ie-ncca.md`.
6. **DfE AI Content Store — HOLD.** No licence/API/SDK terms page located on GOV.UK (Search API queries recorded); press releases describe 'exploratory access' and 'anonymised pupil work'. Outreach packet `gb-eng-dfe.md`.
7. **Education Scotland / Welsh Government item-level confirmations — HOLD.** PDFs lack in-document licence statements and dated terms; robots.txt on education.gov.scot returned HTTP 500.
8. **Oak — HOLD / REJECTED.** Collection 2 needs a per-asset licence manifest, brand-asset stripping and API-terms acceptance (including the remote monitoring/audit consent in the API T&Cs); Collection 1 stays REJECTED.
9. **Human decisions — HOLD.** All `review` blocks are `{}` and `decisions` are `[]`; two-person signed decisions require `AIVO_TRAINING_RECEIPT_KEY_V<N>` and authorised reviewers.
10. **Curriculum-svc coverage state.** Cards are not yet imported into the registry (`POST /internal/model-program/source-cards/import` needs a running service and `program.govern` credential — BLOCKED_REAL_ENV here); until then the graph's `sourceCardIds` stay empty and coverage stays `registered`.

## Findings for other owners (not patched here)

- CC-11: (a) the schema cannot express 'evidence object not yet stored' (see item 1); consider an `evidenceStoreStatus` enum or a documented pending URI scheme; (b) `TRAINING_SOURCE_CARD.md` §8 shows `validate <path> [--strict] [--now] [--json]` but argparse defines `--json`/`--now`/`--schema` as global options that must precede the sub-command (trailing `--json` exits 2); (c) `licence.snapshot.sha256` is specified as the digest of the verbatim licence text, but dynamic HTML terms pages make raw digests unreproducible — consider adopting a contract-level text-normalisation standard (CC-14 used `normalised-text-v1`, documented above and in `retrieval-log.json`).
- CC-12: proposed authorities `gb-nir-deni`, `ie-doe`, publisher record for Oak (`gb-eng-oak`), edition proposals and grade-scheme evidence — `authority-graph-gaps.json` (the coverage CSV now exposes these ids in dedicated columns).

## Rollback

Delete `docs/aivo-model-program/evidence/cc-14/` (the mission's only footprint). No migrations, code, config or shared files were touched.

## Operator actions

1. Provision the rights-evidence object store; run the re-fetch/verify/store runbook from `retrieval-log.json` (text-digest verification for `volatile: true` entries).
2. Send the six outreach packets through the authorities' organisational channels; record replies as new evidence revisions (the Hwb packet now asks for a grant superseding the commercial-use prohibition).
3. Card the 14 unretrieved England PDF attachments (single-file validation fetches, in-document notice checks), decide or exclude them by id on the collection, obtain legal's OGL-version confirmation, then queue the two TRAINING_CANDIDATE PDF cards for two-person review in `/platform/intel/licenses`; import cards through the governed API when the service and key are available.
4. Do not fetch any corpus bytes before the CC-11 raw-zone gate and a signed decision exist; the first wave in `recommended-acquisition-plan.json` is NOT approved.
