# CC-18 — Discover and Classify Japan, South Korea, Germany, and France Sources — verification

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (branch `claude/implement-prompts-2uba3c`)
- **Program UTC start:** 2026-09-01T19:55:22Z — **discovery fetch window:** 2026-09-01T22:25:25Z … 2026-09-01T22:38:39Z — **first evidence written:** 2026-09-01T22:58:35Z
- **Reviewer-fix pass (revision 2):** fetch window 2026-09-02T00:04:42Z … 2026-09-02T00:09:08Z; bundle re-validated and re-digested afterwards (see `artifact-digests.json` `generatedAtUtc`).
- **Toolchain:** python 3.11 (`ml/scripts/source_cards.py`, `aivo_ml.corpus.source_cards`), node v22.22.2 (`scripts/ci/check-no-large-weights.mjs`), curl through the session proxy.
- **Overall status: HOLD** — every one of the 52 cards is `HOLD_RIGHTS_UNCLEAR` (36) or `REJECTED` (16) by automation; no `TRAINING_CANDIDATE`; the raw-evidence object store is `BLOCKED_REAL_ENV`; France, two Länder (SL, TH), the Légifrance arrêtés and three MEXT PDFs are UNRETRIEVED (HTTP 403 / over the per-page fetch cap / bounded transfers timed out).

## 1. What was done (discovery + rights classification only)
- Discovery window: 144 single-page HTTPS fetches (`curl -sSL --max-time 30 --max-filesize 5000000 -D <hdr> -o <body>`, declared user agent) across 40 hosts, plus 2 HEAD probes for PDFs over the cap. Status distribution: {'404': 13, '200': 111, '403': 19, 'None': 1} (`None` = TLS/tunnel failure, recorded honestly). 23,279,246 bytes were hashed in the scratchpad and **discarded**.
- Reviewer-fix pass: 5 further bounded fetches — three attempts on the 特別支援学校高等部学習指導要領 PDF (each cut by `--max-time 30` at 1,436,156 / 1,420,536 / 1,590,280 of 2,620,078 bytes; the 4,446,972 partial bytes were discarded and **no digest of them is recorded**), one MOE 소관법령정보 page (164,437 B, hashed; no curriculum notice on it) and one diagnostic re-fetch of the Éduscol mentions légales (HTTP 403 again; 5,499 B block page differing from the first in 6 lines). Only metadata is committed (`fetch-ledger.json`: 149 entries + `headOnlyProbes` + `partialTransfers`). No bulk download, no crawling; robots.txt was read for every host before any terms fetch; NCIC, KICE and NIER ERID (robots `Disallow: /`) received single terms/landing fetches only.
- 52 training-source cards under `source-cards/` (JP 12, KR 4, DE 28 — KMK + IQB + all 16 Länder, each Land its own record — FR 8). One card per (authority/publisher, source, exact edition, language). Japanese/Korean/German/French source text is primary; MEXT provisional English translations are separate derivative cards (`derived_from` column) under the Japanese collection, never authoritative.
- 4 explicit **gap rows** (no card, no automation suggestion, no digest) in `jp-kr-de-fr-coverage.csv` and `rights-blockers.json` (`carded: false`): `jp-mext-cos-2017-elementary-ja` (小学校 PDF 5,838,238 B, over the cap), `jp-mext-cos-2017-special-needs-kinder-elem-lower-ja` (9,882,328 B, over the cap), `jp-mext-cos-2019-special-needs-upper-secondary-ja` (2,620,078 B, three bounded transfers timed out), `fr-men-legifrance-jorf-arretes-programmes` (HTTP 403).
- Deliverables: `jp-kr-de-fr-coverage.csv` (56 rows = 52 cards + 4 gap rows), `rights-blockers.json` (56 entries), `recommended-acquisition-plan.json` (status `NOT_APPROVED — requires CC-23 human approval`), `eval-leads.json` (probe families only, no answers, private holdouts HOLD), `authority-graph-gaps.json` (18 missing authorities, 11 proposed editions), `authority-outreach/*.md` (10 packets), `fetch-ledger.json`, `artifact-digests.json`.

## 2. Commands run (revision 2, after the reviewer fixes)
| command | result |
|---|---|
| `python ml/scripts/source_cards.py validate docs/aivo-model-program/evidence/cc-18/source-cards/` | **52 ok, 0 failed** (exit 0) |
| `python ml/scripts/source_cards.py validate --strict docs/aivo-model-program/evidence/cc-18/source-cards/` | **52 ok, 0 failed** (exit 0); 0 suggestion/issue disagreement notes — recorded `automation.suggestedClassification`/`issues` were recomputed with `aivo_ml.corpus.source_cards.card_issues` / `suggest_classification` for every patched card |
| `find docs/aivo-model-program/evidence/cc-18 -type f -size +200k` | 0 files (largest: fetch-ledger.json ≈ 101 KB; coverage CSV ≈ 87 KB) |
| `node scripts/ci/check-no-large-weights.mjs` | self-test passed; `PASS: total=0` (exit 0) |
| verbatim-quote guard (`fix.py`, scratchpad) | every quote added in this revision (`verbatimLandingQuotes` for the two MEXT landing pages and the NCIC home page; the Éduscol block-page quote) asserted as a substring of the fetched page text; 1 defect caught before writing (a non-breaking space inside the MEXT size labels — quotes split into title + label) |
| hygiene grep (e-mail / IPv4 / request-id / token patterns) over `evidence/cc-18` | no hits |
| Discovery-window commands (revision 1, unchanged): 144 fetches, quote guard over 27 terms quotes (2 corrections: education.gouv.fr block-page wording; sourceId length) | recorded in `fetch-ledger.json` |

## 3. Readiness
| item | status | why |
|---|---|---|
| Source cards validate (CC-11 schema + strict) | PASS | 52/52, both modes |
| Every document card's structured retrieval evidence is the named asset | PASS | after revision 2 no card carries `retrievalEvidence` for a resource other than its `sourceUrl`/`assetUrl`; assets that could not be retrieved are gap rows, not cards |
| Germany not one record | PASS | de-kmk (coordination) + 16 Land collections/documents, each with its own authority id, jurisdiction path, edition, terms; priority Länder NW/BY/BW/NI stated with rationale; none claimed seeded |
| Source language primary; translations provenance-linked | PASS | ja-JP/ko-KR/de-DE/fr-FR cards are the roots; 7 English derivative cards name their Japanese source in `title` and coverage `derived_from`; superseded 2008/2009 English page carded as a routing hazard |
| No public availability treated as a grant | PASS | 0 `TRAINING_CANDIDATE`; MEXT CC BY-compatible terms → `custom-terms`/`modelTraining: unclear`; Bayern's "not copyright-protected" statement → `public-domain` identifier but `modelTraining: unclear` and no manufactured `termsEffectiveFrom` (HOLD); KOGL/Etalab notices not applied per document |
| Raw evidence object store | BLOCKED_REAL_ENV | no object store credentials; cards carry `aivo-evidence-pending://blocked-real-env/cc-18/…` refs with the measured sha256 (schema requires an object; `null` is not schema-valid) — `fetch-ledger.json` records `evidence_object_ref: null`, `evidenceStoreStatus: BLOCKED_REAL_ENV` |
| France | HOLD (UNRETRIEVED) | eduscol.education.fr / education.gouv.fr / legifrance.gouv.fr answer HTTP 403 (Cloudflare) to this agent, also with curl's default UA and on a second-day re-fetch; cards carry the 403 evidence honestly; the licence snapshot digests on the 8 FR cards are digests of per-request block pages and are stated as non-reproducible placeholders in `licence.name` |
| Saarland, Thüringen | HOLD (UNRETRIEVED) | HTTP 403 on landing and robots.txt |
| Korea | HOLD (rights) / REJECTED (automated retrieval) | the two MOE collection cards now evidence the revision on the fetched NCIC home page and therefore carry NCIC's robots posture (`Disallow: /` → `robots.disallows` → automation `REJECTED` for automated retrieval); 고시 numbers/dates and phasing are labelled PRIOR KNOWLEDGE in the titles; law.go.kr record (kr-moleg) remains HOLD as the alternative official route |
| MEXT PDFs 小学校 (5.8 MB), 特別支援学校 幼小中 (9.9 MB), 高等部 (2.6 MB) | HOLD (UNRETRIEVED) | gap rows with HEAD / partial-transfer metadata only; no digest claimed; to be carded from an operator fetch (new evidence revision) |
| Sachsen-Anhalt `de-st-*`, Hamburg document, Bayern document | HOLD | PDFs/pages retrieved and hashed; terms unresolved |
| Human decisions | pending | `review: {}`, `decisions: []` on every card |

## 4. Reviewer fix log (independent review → FIX_REQUIRED → revision 2)
| # | severity | defect | resolution |
|---|---|---|---|
| 1 | P1 | `jp-mext-cos-2017-elementary-ja` carded the 小学校 PDF with the HTML landing page as structured retrieval evidence | card **removed**; the discovery rules bound every fetch to `--max-filesize 5000000` / `--max-time 30`, so the 5,838,238-byte PDF was not stream-hashed (the reviewer's alternative); it is now an explicit UNRETRIEVED gap row (HEAD: Content-Length, ETag, Last-Modified) in the coverage CSV, `rights-blockers.json` (`carded: false`), `recommended-acquisition-plan.json` (`uncardedAssets`) and `fetch-ledger.json` (`headOnlyProbes`) |
| 2 | P1 | `jp-mext-cos-2017-2019-special-needs-ja` — same defect (9,882,328-byte PDF) | card **removed**; split into two gap rows: the 幼稚部・小学部・中学部 PDF (over the cap, HEAD only) and the separate 高等部 PDF discovered on the landing page (2,620,078 B, under the cap) whose three bounded transfers each timed out — partial bytes discarded, no digest recorded, `partialTransfers` section in the ledger |
| 3 | P2 | Bayern card: `termsEffectiveFrom` = retrieval date; `licence.name` truncated | `termsEffectiveFrom` removed (Impressum is undated; `terms.no_effective_from` now surfaces as on the sibling cards); `licence.name` rewritten as a complete statement (< 255 chars); automation recomputed |
| 4 | P2 | packet count 9 vs 10 | corrected here (10 packets) and in the report's open-blockers snippet |
| 5 | P2 | KR collection cards used the MOE portal home page as evidence while stating 고시 ids as fact | `sourceUrl`/`retrievalEvidence` → fetched NCIC home page (`verbatimLandingQuotes` asserted: '2022 개정 교육과정 자료', '2015 개정 교육과정 자료', '초등학교(2022.12)' …); 고시 numbers/dates and phasing labelled PRIOR KNOWLEDGE — NOT verified; NCIC robots posture recorded truthfully (automation now `REJECTED` for automated retrieval; rights HOLD unchanged); an MOE 소관법령정보 page was fetched to look for an MOE-hosted listing and found none (ledger key `kr-moe-laws`) |
| 6 | P2 | FR `licence.snapshot.sha256` = digest of a per-request Cloudflare block page | re-fetched once to measure the variance myself (6 differing lines: footer address, request identifier, challenge token); `licence.name` on all 8 FR cards now states the digest is a non-reproducible block-page placeholder to be replaced by a new evidence revision after browser retrieval; ledger note added |
| 7 | P2 | Légifrance/JORF arrêtés had neither card nor gap row; `kr-moleg` row carried `graph_authority_id = kr-moe` | gap row `fr-men-legifrance-jorf-arretes-programmes` (403 evidence key `fr-legifrance-arrete-cycle2-2015`; publisher DILA proposed as `fr-dila` in `authority-graph-gaps.json`); `kr-moleg` row → `GAP:kr-moleg`; `authority-outreach/fr-men.md` names the gap row |

## 5. Deviations and honesty notes
- Mission text asked for `evidence_object_ref null` on cards; the CC-11 schema makes `evidenceObjectRef` a required object with a URI pattern, so cards use a clearly non-resolving pending scheme (see above) and the ledger carries the `null`. An operator must replace the refs after uploading the bytes (re-import creates a new revision only if bytes/terms changed — they will not, because the sha256 is already the measured value).
- Edition/BO/告示 identifiers that were not visible on a fetched page are marked `PRIOR KNOWLEDGE — NOT verified` in the coverage CSV (`version_evidence`) and in card titles.
- The three MEXT PDFs that could not be retrieved within the discovery-rule bounds are **not** carded: a card needs the document's own digest. The reviewer's stream-hash alternative was not taken because the per-page cap (`--max-filesize 5000000`) and `--max-time 30` are part of the discovery rules; an operator fetch outside those bounds creates the cards as a new evidence revision.
- `kr-moe-national-curriculum-2022-rev` / `-2015-rev` are `REJECTED` by automation solely because the host that evidences them (NCIC) forbids automated retrieval; this is the fail-closed reading of the CC-11 rule, not a rights finding — the rights question is the open KOGL-type request in `authority-outreach/kr-moe.md`, and a re-card from an authorized channel supersedes these revisions.
- `de-by-lehrplanplus-grundschule-mathematik-4` and `de-st-bildungsserver-grundschule-grundsatzband-2026` are independent ROOT document cards because their portal wrappers are more restrictive than the document terms (TRAINING_SOURCE_CARD.md §3).
- Statutory copyright exclusions (JP Art. 13, KR Art. 7, DE § 5 UrhG, FR actes officiels) are recorded as **legal leads** in outreach packets only; automation did not widen any rights fact on them.
- Two dynamic pages (kmk.org Impressum — per-request script nonces; ncic.re.kr policy — per-request CSRF token) and the Cloudflare 403 bodies are not byte-reproducible; their quoted terms are, and the reviewer re-verified all sampled quotes.

## 6. Rollback
Delete `docs/aivo-model-program/evidence/cc-18/` (no code, schema, migration or shared file was touched). Nothing was downloaded into any raw zone; no registry import was performed. The two cards removed in revision 2 (`jp-mext-cos-2017-elementary-ja.json`, `jp-mext-cos-2017-2019-special-needs-ja.json`) were never committed.

## 7. Operator actions
1. Upload the discovery bodies (re-fetch; scratchpad is ephemeral) to the rights-evidence object store and replace the `aivo-evidence-pending://` refs; re-run `validate --strict`.
2. Fetch the three uncarded MEXT PDFs without the discovery cap (stream-hash, bytes to the evidence store) and card them under `jp-mext-cos-2017-2018` (new evidence revision).
3. Retrieve the French ministry pages (Éduscol, education.gouv.fr, Légifrance/JORF), saarland.de and schulportal-thueringen.de from a browser session and re-card them (new evidence revision replaces the block-page snapshot digests).
4. Send the ten outreach packets through Legal/Compliance; record request ids in the CC-23 ledger.
5. CC-12: register the missing publishers/institutes (18, incl. `fr-dila`) and proposed editions in `authority-graph-gaps.json` (needs an `institute`-type enum extension — orchestrator follow-up).
6. Two authorized reviewers decide each card in `/platform/intel/licenses` only after grants arrive; nothing here is approval.

## 8. Remaining blockers
See `rights-blockers.json` (56 entries: 52 cards + 4 gap rows) and `recommended-acquisition-plan.json` — all waves are `NOT_APPROVED — requires CC-23 human approval`.
