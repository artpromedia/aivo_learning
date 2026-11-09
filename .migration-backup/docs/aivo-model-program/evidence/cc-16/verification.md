# CC-16 — Discover and Classify Nigeria, South Africa, and Kenya Sources — verification

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (branch `claude/implement-prompts-2uba3c`)
- **Program UTC start:** 2026-09-01T19:55:22Z · **CC-16 first fetch:** 2026-09-01T23:03:54Z · **CC-16 end:** 2026-09-01T23:35:26Z
- **Overall status: HOLD** — discovery and rights classification are complete and validated; **zero** sources are training-eligible (50 × `HOLD_RIGHTS_UNCLEAR`, 7 × `REJECTED`, 0 × `TRAINING_CANDIDATE`); every grant is pending human/authority action; the rights-evidence object store is `BLOCKED_REAL_ENV`.
- **Toolchain:** python 3.11 (stdlib + pypdf 6.16.2 for PDF text), curl through the egress proxy, node v22.22.2 for the CI gate. No code outside `docs/aivo-model-program/evidence/cc-16/` was touched.

## What was done

1. Read `TRAINING_SOURCE_CARD.md`, `DATA_RIGHTS_PLAN.md`, `docs/curriculum-global-sync/AUTHORITY_GRAPH.md`, the CC-12 graph (`curriculum_authorities.json`, graphVersion `cag-f75e67554498d8f4`: `ng-nerdc`, `za-dbe`, `ke-kicd` registered, editions `unspecified`/`registered_only`), `grade_band_schemes.json` (NG-BASIC, ZA-GRADES, KE-GRADES), the schema `packages/curriculum-source-contract/schemas/TrainingSourceCard.schema.json` and the matrix rows SRC-020…SRC-024.
2. **111 single-page HTTPS fetches** (101 returned bytes; 10 failed at TLS/transport or exceeded the 5 MB cap) (`cli/fetch_one.sh`: `curl -sSL --max-time 30 --max-filesize 5000000 -D <headers> -o <body>`, identified User-Agent, ≤ 3 in parallel) of landing/index/terms/robots pages and three small NERDC PDFs (85 KB, 964 KB, 4.66 MB); **14 HEAD-only checks** for large assets (Siyavula ePUB/PDF, KICD PDFs, two CAPS PDFs) — no asset bytes retrieved. Total bytes received 13,917,980 (≈ 13.9 MB, incl. the 4.66 MB BEC strategy PDF), all in the session scratchpad; **no fetched bytes committed** (`fetch-log.json`: `bytesCommitted:false`).
3. Wrote **57 source cards** (`source-cards/*.json`, one per authority × source × exact edition × language; hierarchy resolved in-bundle) with the contract's own `card_issues`/`suggest_classification` filling `automation.*` (extractor `cc16-discovery-extractor/1`, discoveredBy `CC-16`, `review: {}`, `decisions: []`).
4. Wrote `fetch-log.json`, `ng-za-ke-authority-coverage.csv` (428 rows; 273 CAPS subject × language PDFs enumerated from the four phase pages; 83 NERDC subject rows; 31 KICD rows) + `.legend.json`, `rights-blockers.json`, `recommended-acquisition-plan.json` (`NOT_APPROVED — requires CC-23 human approval`), `eval-leads.json` (8 probe families, no answers), `authority-graph-gaps.json`, five `authority-outreach/*.md` packets, this file and `artifact-digests.json`.

## Commands run (exact) and results

| command | result |
|---|---|
| `python ml/scripts/source_cards.py validate docs/aivo-model-program/evidence/cc-16/source-cards/` | **57 ok, 0 failed** — exit 0 (`cli/validate.json` is the `--json` form) |
| `python ml/scripts/source_cards.py validate --strict docs/aivo-model-program/evidence/cc-16/source-cards/` | **57 ok, 0 failed** — exit 0 (`cli/validate-strict.log`): recorded suggestions/issues agree with the evidence for every card |
| `node scripts/ci/check-no-large-weights.mjs --quiet` | exit 0, no findings (`cli/check-no-large-weights.log`; the tool's `.sweep/` output is git-ignored) |
| `find docs/aivo-model-program/evidence/cc-16 -type f -size +190k` | none — largest file `ng-za-ke-authority-coverage.csv` < 200 KB |
| e-mail / phone regex scan over the bundle | no addresses or numbers (institutional footer contacts in verbatim quotes are redacted to `[email-redacted]`/`[phone-redacted]`; only channel types are recorded) |
| `python cli/gen.py` → `python cli/gen_reports.py` | deterministic regeneration of every artifact from `fetch/*.meta.json` (scratchpad); every verbatim quote is located by substring search in the retrieved page and the generator aborts if a quote is not found |

## Status by gate / acceptance criterion

| item | status | why |
|---|---|---|
| Cards validate against the CC-11 schema/CLI with 0 errors (normal + `--strict`) | **PASS** | table above |
| No NG/ZA/KE public PDF presumed trainable | **PASS** | 0 × `TRAINING_CANDIDATE`; every government card is `rights-not-established`/`custom-terms` → `HOLD_RIGHTS_UNCLEAR` (DBE terms: "All rights reserved… Any rights not expressly granted herein are reserved."; NERDC/KICD/FME/UBEC/WAEC/MoE: "All rights reserved" footers); exam papers, Mind the Gap, Orange-Book textbooks, KEC → recommended `REJECTED` |
| Siyavula variants not mixed; ND/closed cannot enter adaptation data | **PASS** | three independent root collections — `siyavula-unbranded-cc-by-3-editions` (CC-BY-3.0, HOLD pending trademark/image evidence version), `siyavula-branded-cc-by-nd-3-editions` (noDerivatives=applies → `REJECTED`, 4 document cards incl. Maths Gr 7–9 which exist ONLY as ND), `siyavula-it-cat-closed-mtn` (`REJECTED`); the catalogue wrapper card lists the ND/IT-CAT families as excluded ids; finding: Afrikaans CC-BY ePUB URL returned the same ETag/size as the English CC-BY-ND ePUB → variant identity must be fingerprinted, never trusted by filename |
| Rights-outreach blockers name the authority and the exact grant | **PASS** | `rights-blockers.json` (57 entries + 12 uncarded sources) and `authority-outreach/{ng-nerdc,za-dbe,ke-kicd,siyavula,african-storybook-saide}.md` |
| Coverage and language gaps explicit, not fabricated | **PASS** | `UNVERIFIED` written wherever no page states the fact (edition dates, effective dates, KE Kiswahili editions, NG state adaptations); uncarded sources listed with the exact failure (TLS name mismatch, expired certificate, 403/404/500, > 5 MB cap, http placeholder) |
| Culturally/linguistically appropriate AIVO-owned synthetic seeds | **PASS (descriptions only)** | `recommended-acquisition-plan.json → aivoOwnedSyntheticSeedOpportunities` (7 seeds; no restricted prose) |
| Evaluation-only cases (grade schemes, terminology, language routing, currency/measurement, jurisdiction hallucination, version grounding) | **HOLD (by design)** | `eval-leads.json` — families/templates only; holdouts authored later by educators, training-excluded |
| Rights-evidence object store | **BLOCKED_REAL_ENV** | `s3://aivo-rights-evidence/cc-16/{retrieval,licence}/<sha256>` is not provisioned; cards carry the planned content-addressed URI with the measured digest (the schema requires `evidenceObjectRef`, so "null" is expressed in `fetch-log.json.evidenceStoreStatus` instead). Operator: provision the bucket, upload the scratchpad bodies by digest (or re-fetch and compare digests), then re-run `validate`. |
| Human rights decisions | **HOLD** | none recorded (no reviewer, no signed decision) — two-person `TRAINING_CANDIDATE` decisions require the CC-11 governed API and `AIVO_TRAINING_RECEIPT_KEY_V<N>` |
| Raw-zone download | **HOLD** | `raw_zone_download_blockers` not yet wired (CC-23/24); nothing in this bundle may be fetched into the raw zone |
| Authority-graph updates | **HOLD** | `authority-graph-gaps.json` proposes 5 dated editions and 9 authorities (ng-fme, ng-ubec, ng-waec, ng-neco, ng-<state>-moe pattern, za-umalusi, za-<prov> pattern, ke-moe, ke-knec) + a ZA language gap (graph lists 4 of 11 official languages) — for the CC-12 owner, not asserted here |

## Findings that need owners

1. **Schema gap (CC-11):** `CC-BY-ND-3.0` is not in the licence-identifier enum (only 4.0); Siyavula's branded editions are recorded as `custom-terms` with the exact licence in `licence.name` and `noDerivatives=applies` (still `REJECTED`). Recommend adding `CC-BY-ND-3.0` (and `CC-BY-SA-3.0`-style 3.0 variants already exist) to `vocabulary.ts` + schema + Python twin.
2. **Automation rule (CC-11):** `licence.trademark_restricted` is an *unclear* code, so every CC BY source with a standard trademark carve-out (Siyavula, and CC-13's Illustrative Mathematics) can never be granted `TRAINING_CANDIDATE` without a new evidence version that sets `trademarkRestrictions=does_not_apply` on a mark-stripped derived edition. This is workable but should be documented in `TRAINING_SOURCE_CARD.md`.
3. **NERDC access model:** the revised 2025 BEC/SSEC documents are only reachable via a 403-answering LMIS portal and a paid read-only e-Curriculum portal → no crawl surface; outreach is the only route.
4. **KICD access model:** curriculum designs are Google-Drive embedded previews (15 + 39 + 39 ids on three fetched grade pages) → Google's terms govern download; outreach must request files.
5. **UBEC** robots.txt carries `Content-Signal: ai-train=no` and AI-crawler `Disallow` → `REJECTED` for crawling.
6. **Uncarded (no bytes):** Thunderbolt Kids (TLS name mismatch), KICD OER portal (expired certificate), KNEC (TLS chain), StoryWeaver (403), Lagos State MoE (http placeholder), WCED ePortal (403), mstworkbooks (404), NERDC National Language Policy / Assessment Manual (> 5 MB cap).

## Rollback

`git rm -r docs/aivo-model-program/evidence/cc-16/` (the bundle is additive; nothing else was modified). No migrations, no configuration, no dependencies.

## Operator actions

- Provision the rights-evidence object store and upload the 101 retrieved bodies by their recorded sha256 (scratchpad `cc16/fetch/*.body` in the discovery session; otherwise re-fetch and diff digests — a changed digest is a new card revision).
- Send the five outreach packets through the recorded channel types; on reply, register the grant as a new evidence version (`agreementReference`, `termsEffectiveFrom`) and route to two authorized rights reviewers.
- Before any Siyavula acquisition: fingerprint the Afrikaans CC-BY ePUB, obtain the per-book image attribution lists, and create the text-only derived edition as a NEW card revision.
- CC-12 owner: review `authority-graph-gaps.json`; CC-11 owner: findings 1–2.
