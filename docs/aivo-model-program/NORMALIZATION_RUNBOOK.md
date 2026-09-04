# Normalization Runbook — deterministic extraction, normalization and third-party exclusion (CC-25)

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Code:** `ml/src/aivo_ml/corpus/normalize/` (package), `ml/scripts/normalize_snapshot.py` (CLI),
  `ml/src/aivo_ml/corpus/normalize/schemas/*.schema.json` (generated JSON Schemas).
- **Tests:** `ml/tests/test_normalize_*.py` over the synthetic fixtures under
  `ml/tests/fixtures/normalize/` (raw objects, source cards, goldens, `build_fixtures.py`).
- **Position in the chain:** CC-24 lands approved raw bytes in a content-addressed snapshot →
  **CC-25 turns ONE snapshot into ONE derived version** (this runbook) → CC-28 releases datasets
  from derived versions (`release_dataset()`), CC-26 builds crosswalks over the reference graph.
- **Status:** implemented and proven on synthetic fixtures (166 tests; pipeline `1.3.0`, schema
  `1.2.0`, exclusions detector `1.3.0`, PII detector `1.1.0`, HTML parser `1.1.0`, PDF parser
  `1.1.0`). No real snapshot has been normalized — there is no approved raw zone yet (`HOLD`, see §10).
- **Test dependency:** the PDF parser needs `pypdf` (`pdf-pypdf@1.0.0+pypdf<version>`). The CI
  `ml-validate` job installs `ml/requirements-dev.txt` only, so `pypdf==6.16.2` must be pinned THERE
  (not in `ml/requirements.txt`, whose PyTorch CPU index does not host it). Without it the PDF
  parser unit tests skip visibly and the end-to-end acceptance tests **fail** (they never skip).

Everything here fails closed. Extraction never widens rights: the licence decision on every
normalized unit is read from the CC-11 source-card chain and restated, never edited; only a
decided, unblocked `TRAINING_CANDIDATE` reaches a training shard.

## 1. Inputs

| Input | Where it comes from | What is checked |
|---|---|---|
| **Snapshot manifest** (`snapshotManifestVersion: "1.0.0"`) | the downloader (CC-24) | `snapshotId`; every object has `objectKey`, relative contained `path`, `sha256`, `mediaType`, `sourceCardId`, `sourceCardVersion`, `authorityId`, `authorityVersion`, optional `declaredLanguage`, `kindHint`, `parserHints`, `structurallyImportant`; duplicate keys/digests, absolute or `..` paths and malformed card ids are refused (`SnapshotManifestInvalid`). |
| **Raw objects** | the snapshot root | bytes are read only if `sha256(bytes) == manifest.sha256` **and** `== card.retrievalEvidence.contentSha256` — the card must describe THESE bytes (`raw_digest_mismatch`, `card_binding_mismatch`). Size above `max_object_bytes` (64 MiB default) is refused before reading. |
| **Source-card registry** | `ml/scripts/source_cards.py import` (offline `registry.json`) or an export of migration 0250 | card current and unambiguous for `(sourceCardId, sourceCardVersion)`; ancestors and descendants resolved through the same ledger. |
| **Signing key** | `AIVO_TRAINING_RECEIPT_KEY_V<N>` in the environment | the run receipt is HMAC-signed with the training-receipt keyring; no key ⇒ the run is **refused** unless `--allow-unsigned` (recorded on the receipt). |
| **Config** | `NormalizationConfig` (JSON overrides via `--config`) | typed and range-checked BEFORE a derived-version id is minted (`NormalizationConfig.from_mapping`): an unknown key, a string where a number belongs (`"0.8"`), a boolean for an integer, or an out-of-range value (`dedup_threshold: 1.5`, `dedup_num_perm: 0`) is a usage refusal (exit 2, nothing written); integral JSON numbers are canonicalized for float fields (`1` → `1.0`) so the same override always digests the same. The config digest is part of the derived-version id. |

Snapshot manifest shape (what CC-24 must emit per object):

```json
{
  "snapshotManifestVersion": "1.0.0",
  "snapshotId": "snap-…",
  "acquisitionPlanDigest": "sha256:…",
  "acquisitionReceiptDigest": "sha256:…",
  "objects": [
    {
      "objectKey": "raw/<sha256>",
      "path": "raw/<file>",
      "sha256": "<64 hex>",
      "mediaType": "text/html",
      "sourceCardId": "gb-dfe-nc-2014-maths-ks1",
      "sourceCardVersion": "2014-09-01",
      "authorityId": "gb-dfe",
      "authorityVersion": "2014-09-01",
      "declaredLanguage": "en-GB",
      "kindHint": "instructional_document",
      "parserHints": { "recordsPath": "/standards", "fieldMap": { "code": "notation" } },
      "structurallyImportant": true
    }
  ]
}
```

## 2. Outputs — one derived version per (inputs × versions)

```
<out>/<derived-version-id>/
  run-receipt.json                 signed NormalizationRunReceipt
  training/units.jsonl             units whose channels include "training"
  reference/text/units.jsonl       units whose channels include "reference_text"
  reference/graph/nodes.jsonl      ReferenceGraphNode (standards)
  reference/graph/edges.jsonl      ReferenceGraphEdge (parent_of, cross_reference — stated by the source)
  quarantine/units.jsonl           units that reached no channel (text REDACTED for PII/secret units)
  ledgers/exclusions.jsonl         ExclusionRecord — kind, reason, disposition, locator, masked excerpt
  ledgers/removed-spans.jsonl      RemovedSpan — reversible boilerplate ledger (before-text offsets + bytes)
  ledgers/review-queue.jsonl       ReviewQueueRecord — OCR needs, unlocatable descendants, mismatches…
  ledgers/ocr-hooks.jsonl          OcrHookRecord — detector/version/confidence/disposition per page
  ledgers/embedded-assets.jsonl    EmbeddedAsset — every image/video/audio/object reference + licence status
  ledgers/dedup-report.json        corpus.dedup report (MinHash, seeded, digest bound in the receipt)
  ledgers/pii-report.json          counts by pattern (never text)
  ledgers/quality-report.json      score histogram + flags
```

- `derived-version-id = "dv-" + sha256(pipelineVersion, schemaVersion, parser identities,
  detector versions, config digest, snapshot-manifest digest, source-card-ledger digest)[:32]`
  (`provenance.derived_version_id`). Same inputs ⇒ same id ⇒ the existing directory is verified and
  **reused**; anything else under the same id ⇒ **refused**. A parser bump, a pypdf upgrade (the
  PDF parser identity carries it), a config change or a new signed card decision each mint a NEW
  derived version next to the old one.
- **Reuse is earned, never assumed** (`pipeline.verify_existing_run`). An existing
  `<out>/<dv>/run-receipt.json` is trusted only after, in this order: it validates against the
  receipt schema (`derived-version-exists-with-invalid-receipt`); its `derivedVersionId`,
  `pipelineVersion`, `schemaVersion`, `snapshotManifestDigest`, `sourceCardLedgerDigest` and
  `configDigest` equal what THIS run computed (`derived-version-exists-with-different-<field>`);
  its signature verifies against the keyring — no keyring ⇒
  `derived-version-exists-unverifiable`, never a silent pass, and a receipt without a signature is
  reused only by a run that is itself `--allow-unsigned` AND whose receipt records
  `unsignedAllowed` (`derived-version-exists-unsigned`); and finally every output re-hashes to the
  signed `outputs[].sha256` (`derived-version-exists-with-different-bytes`). Editing an output and
  rewriting its digest into the receipt therefore breaks the signature, not the reuse
  (`test_reuse_verifies_the_existing_receipt_not_only_its_output_digests`,
  `test_verify_validates_every_record_and_run_refuses_a_tampered_derived_version`).
- Every output file's sha256 is in the receipt (`outputs[]`); `normalize_snapshot.py verify`
  re-hashes them, validates the receipt AND every JSONL record against the CURRENT schemas
  (`record:<output>[<row>]:<issue>`, `record:<output>:record-count-mismatch:…`), refuses a receipt
  written under an older `schemaVersion` (`schema-version-mismatch`) unless `--allow-old-schema`
  (then `recordsValidated: false` is reported), and verifies the signature.
- Every record is validated against its generated JSON Schema before it is written; the run
  refuses on the first invalid record (no partial directory is ever renamed into place — outputs
  are staged, signed, then atomically moved).
- `outcome` is `completed` only when **every** object normalized; one refused object makes the run
  `refused` (the clean objects' outputs are still written and listed) — a partial run is never
  reported complete.

## 3. The envelope every unit carries

`unitId` (content-addressed: kind + raw digest + locator + content digest) · `unitKind` ·
`schemaVersion` · `pipelineVersion` · `derivedVersionId` · `rawObjectSha256` · `rawObjectKey` ·
`sourceCardId` · `sourceCardVersion` · `authorityId` · `authorityVersion` ·
`locator{page, itemPath, charStart, charEnd}` · `language{declared, detected, script, method,
confidence, mismatch}` · `licence{classification, registryState, trainingEligible, revoked,
licenceIdentifier, modelTraining, commercialUse, redistribution, attribution, shareAlike,
noDerivatives, trademarkRestrictions, personalData, childData, attributionText, chain, blockers}` ·
`parser{name, version}` · `normalization{unicodeForm: NFC, beforeSha256, afterSha256,
removedSpanCount, removedSpansDigest}` · `quality{score, flags, scorerVersion}` ·
`contentSha256` · `channels[]` · `redacted`.

**Map-back rule.** `locator.charStart/charEnd` address the parser's NFC document text (blocks joined
by two newlines) BEFORE boilerplate removal; `normalization.beforeSha256` is that text's digest.
Re-parsing the raw bytes with the named parser, slicing at the locator and deleting the recorded
removed spans inside it reproduces the unit text exactly (`test_every_record_maps_back_to_exact_raw_bytes_and_locator`).

Unit kinds: `curriculum_standard` (code, label, hierarchyPath, parentCode, gradeOrPhase,
subjectOrDomain, strand, objectiveText, notes, effectiveFrom/Until, crossReferences — every field
as the source states it, `null` when absent: **no code is invented, no grade is inferred**),
`instructional_section` (paragraph-level, with sectionPath/heading/sentences), `example_exercise`
(stem, options, `hasExcludedAnswerKey` — the answer part is dropped and recorded),
`vocabulary` (term/definition pairs), `citation` (DOI/URL/standard-code target),
`embedded_asset` (kind, scheme://host/path reference, alt text, licence status, matched card).

## 4. Channel routing (`pipeline.route_channels`) — the rule that never bends

| Effective classification (card chain, narrowest wins) | `reference_graph` (standards) | `reference_text` (text units) | `training` |
|---|---|---|---|
| `TRAINING_CANDIDATE`, decided by two authorized reviewers, unrevoked, terms in window, **no `inclusion_blockers`** (descendants located and excluded by id) | yes | yes | **yes** |
| `TRAINING_CANDIDATE` with blockers (unlocatable ineligible **asset** descendant, unparseable or unmatched card scope, pending second approval …) | yes | yes | no |
| any classification with an unlocatable ineligible **text** descendant (§5 `descendant_card_unlocatable`, §6) | **no** | **no** | no — the borrowed text may be any paragraph; nothing leaves quarantine until a human locates it |
| `REFERENCE_OR_RAG_ONLY` | yes | yes | no |
| `KT_POLICY_RESEARCH_CANDIDATE` | yes | yes (reference) | no (not generative) |
| `EVALUATION_ONLY` | **no** — standards belong to the evaluation registry (CC-22) (`licence_decision_forbids_reference_graph`) | no — text belongs to the evaluation registry (`evaluation_only_text_withheld`) | no |
| `HOLD_RIGHTS_UNCLEAR`, `REJECTED` | **no** (`licence_decision_forbids_reference_graph`) | no (`licence_decision_forbids_reference_text`) | no |
| undecided (`awaiting_review`, `pending_second_approval`), revoked (self or via ancestor), missing/ambiguous card | no | no | no |

`REFERENCE_GRAPH_ADMITTED = (TRAINING_CANDIDATE, REFERENCE_OR_RAG_ONLY, KT_POLICY_RESEARCH_CANDIDATE)`:
a graph node carries the objective text, notes and label and feeds curriculum grounding (CC-12) and
crosswalks (CC-26), so it is a consumption channel like any other. A HOLD (rights unclear) or
REJECTED source may not even be fetched into the raw zone (CC-11 download blockers); if one is in a
snapshot anyway, its units are written to `quarantine/` only and the ledger records why. Nothing is
"restated on a node" for such a source — there is no node.

Item-level exclusions then WITHHOLD channels per unit (§5); a unit withheld from every channel goes
to `quarantine/`. Two serialization guards refuse the whole run if any record with a non-training
classification (or `trainingEligible: false`) is about to enter `training/`
(`test_planted_defect_routing_bug_cannot_write_a_training_shard`) or a standard outside
`REFERENCE_GRAPH_ADMITTED` is about to become a graph node
(`test_planted_defect_graph_routing_bug_cannot_write_a_graph_node`).

`excludedSourceIds` on each object summary lists the ineligible descendant cards the pipeline
located and excluded; it is exactly what `SourceRights.excluded_source_ids` / the manifest gate
need for the collection to be eligible (CC-11 "a collection cannot launder an item").

**Item-level exclusions survive into every channel the unit's text could reach.** A curriculum
standard's objective text, label and notes are copied onto its `ReferenceGraphNode`, so for a
`curriculum_standard` every quarantining finding of §5 withholds `reference_graph` as well as the
text channels (`exclusions.withheld_channels_for`): a statement that quotes a third party, names
another licence, carries a teacher-only or answer-key marker — in the statement, the label OR the
notes — lands in `quarantine/` and never becomes a node, whatever the source's classification. A
third serialization guard refuses the run if a standard with any withholding exclusion is about
to become a node (`test_planted_defect_text_only_withholding_on_a_standard_cannot_write_a_graph_node`).

## 5. Exclusion detectors (`ledgers/exclusions.jsonl`)

| kind | detected by | disposition | withheld |
|---|---|---|---|
| `embedded_image` / `embedded_video` / `embedded_audio` / `embedded_object` / `logo` | parser asset references (`img`, `video`, `audio`, `source`, `iframe`, `object`, `embed`, `svg`; PDF image XObjects); text mentions of media files are `noted` | quarantined (asset record) | all |
| `descendant_card_ineligible` | a descendant embedded-asset card (not decided `TRAINING_CANDIDATE`) whose `assetUrl` names an asset reference | quarantined | all; the descendant id goes to `excludedSourceIds` |
| `descendant_card_unlocatable` | an ineligible descendant with no `assetUrl` match and no `thirdPartyExclusions` scope linked to it ONE-TO-ONE (§6): no matched scope carries its licence identifier, or the identifier is ambiguous (two descendants under it, or two matched scopes) | quarantined (object) + review queue | **training for the whole object** when the descendant is an `embedded_asset` card (assets never reach a text channel); **every channel for the whole object** when it is a text-level card (`page_or_item` / `document` / `collection` — the borrowed text may be any paragraph) |
| `card_third_party_exclusion` | the card's `thirdPartyExclusions[].scope` (§6) | quarantined | all |
| `card_exclusion_scope_unparseable` | an exclusion entry without a scope or with a scope outside the grammar | quarantined (object) + review queue | training for the whole object |
| `card_exclusion_scope_unmatched` | a parseable scope that matches **no unit candidate and no asset** of the object (dry run over exactly the candidates the emitters build, §6) — it excluded nothing, so it cannot vouch for a descendant either | quarantined (object) + review queue | training for the whole object |
| `external_passage` | every block with a `blockquote`/`q` ANYWHERE in its ancestor chain (`<blockquote><p>…</p></blockquote>`, `<blockquote><ul><li>`, an inline `<q>`), "excerpt/adapted/reprinted/taken from", long attributed quotations | quarantined | text channels (all channels for a standard) |
| `separately_licensed_component` | a licence marker in the text naming a family the card does not carry (`CC-BY-NC` under a `CC-BY-4.0` card, "all rights reserved", "used with permission") | quarantined | text channels |
| `assessment_or_answer_key` | **headings** (answer key, mark scheme, test, quiz, exam, assessment, solutions…); **table headers** — a table whose `th` cells or first row name answers / solutions / marks / a mark scheme is an answer key as a whole and every cell of it is withheld (`table-header-matches-assessment:<keyword>`); **the unit text itself** — a block that leads with `Answers:` / `Answer key …:` / `Solutions …:` / `Marking scheme:` / `Mark scheme …:` / `Scoring guide:` / `Correct answer:` / `Model answer:` (colon within 80 chars), an explicit `Answer:` / `Solution:` at a line or sentence start anywhere, or a text opening with "The answer is …" (`answer-marker-in-text:<marker>`); and the **answer part of an exercise** — an explicit marker, or the sentence form "The answer is …" at a sentence start — which is dropped with the stem kept and the exact span recorded in the locator (`answer-key-part-of-exercise-dropped`). A worked example (`Example N: …`) keeps a sentence-form explanation (its explanation IS the instruction) but still loses an explicit `Answer:` part. A block that is nothing but an answer (`1. The answer is five.`) is quarantined whole. Vocabulary units skip the text-level check (a term "Solution" being defined is not an answer key); "two solutions: fold or cut" mid-sentence is not a marker. | quarantined / dropped | text channels |
| `teacher_only` | "teacher notes/guide/only", "for teachers only", "not for student use", "do not distribute to students" … in the headings or **anywhere in the unit text** (no prefix cap) | quarantined | text channels |
| `trademark` | ®/™/℠/(R)/(TM) strings; `noted` when the card's effective `trademarkRestrictions` is `does_not_apply`, quarantined otherwise | noted / quarantined | — / text channels |
| `personal_data` | `corpus.scanners.PII_PATTERNS` (minus bare dates) + `release_gates.LEARNER_IDENTIFIER_PATTERNS` over **every string the derived zone would publish**: unit text, a standard's label/notes, embedded-asset alt text, section headings, and every REMOVED boilerplate span; indirect hits also open a review row | quarantined, unit **redacted**; a removed span is `redacted` in `removed-spans.jsonl` (bytes blanked, locator + digest kept, `…:in-removed-span:<kind>`); a heading is masked to `[redacted]` on every unit that carries it (`…:in-section-heading`); an asset's alt text is blanked (`…:in-asset-alt-text`) | all |
| `secret_material` | `corpus.scanners.SECRET_PATTERNS` over the same strings | quarantined, unit / span / alt text redacted | all |
| `low_quality` | `quality.score_text` below `min_training_quality` (0.55); standards/structurally-important objects also go to review; a **bare single-token table cell** ("4", "four", "Answer") is never instructional text (`table-cell-single-token`) | quarantined | all |
| `near_duplicate` | `corpus.dedup` MinHash (threshold 0.8, 128 permutations, 5-char shingles) in canonical order (raw digest, document order) | dropped | text channels |
| `licence_decision_forbids_training` / `licence_decision_forbids_reference_text` / `licence_decision_forbids_reference_graph` / `evaluation_only_text_withheld` / `undecided_or_revoked` | routing (§4), recorded once per object with the classification and the ledger's blockers | quarantined | as named |
| `raw_digest_mismatch` / `card_binding_mismatch` / `source_card_missing` / `unsupported_media_type` / `parse_refused` / `object_too_large` | object-level refusals | dropped | all |
| `ocr_required` | a page with images and no text layer | review_queue | all (for that page) |

Excerpts are masked (`mask_excerpt`, ≤ 40 chars); the ledger never re-publishes what it excluded.
The recorded reason of a text-level answer marker is its leading run of plain words only
(`answer-marker-in-text:Answers from:`), so no address or number from the matched text reaches
the reason field either.

Answer-key markers at this revision (exclusions `1.3.0`) also include the abbreviated forms
`Ans:` / `Ans.` / `Key:` and a marker right after a question label (`Q2 Ans:`); `Key` needs its
colon immediately, so `Key vocabulary:` / `Key idea:` stay lesson text. Teacher-only markers also
include `For teachers:` / `for the teacher:` and `teacher's answer / solution / key`; a bare
`Teacher:` is the speaker of a scripted dialogue and stays. **Known limit, stated plainly:** an
answer list with NO marker at all (`1. four apples 2. the square`) under a neutral heading is not
distinguishable from an ordinary numbered list by the detectors; such material is excluded only
through an assessment heading, a table header, or a card scope (§6) — which is why the reviewer
queue and card scopes exist.

## 6. Card scope grammar (`thirdPartyExclusions[].scope`)

`all` · `page:N` · `page:N/figure:M` (the M-th asset on page N, document order) · `url:<asset url>`
· `path:<locator itemPath prefix>` · `section:<heading text>` · `item:<standard code>`.
Anything else is unparseable and withholds the whole object from training (§5).

**A scope must match something.** Before the licence decision the pipeline dry-runs every parsed
scope against exactly the unit candidates and assets it is about to build (`_scope_hit_counts`
over `_text_targets` / `_prose_candidates` — the same enumeration the emitters consume). A scope
with zero hits is `card_exclusion_scope_unmatched`: it excluded nothing, so it withholds the whole
object from training and opens a review row. So a mis-scoped card (`page:7` on an unpaginated
lesson) can never "locate" the borrowed passage and unblock training
(`test_card_scope_that_matches_nothing_blocks_training_and_locates_no_descendant`). During unit
construction the live scope hits are counted again; a divergence from the dry run is a pipeline
invariant violation that refuses the run
(`test_planted_defect_scope_hit_count_divergence_refuses_the_run`).

**A scope vouches for ONE descendant card, one-to-one** (`exclusions.link_descendants_to_scopes`).
An ineligible descendant card that no `assetUrl` located can be "located" by a card scope only:
(1) when a matched entry names it explicitly (`thirdPartyExclusions[].sourceId` — honoured the
moment CC-11's card contract carries the field; today the schema is `additionalProperties: false`,
so this path is inert and the request is in the CC-25 report); or (2) by `licenceIdentifier`, when
exactly ONE descendant card — eligible or not — that neither an `assetUrl` nor rule (1) located
carries that identifier AND exactly ONE matched entry without an explicit `sourceId` carries it.
Two descendants under one identifier (or two such entries) are ambiguous: the pipeline never
guesses which scope is which card, every such descendant stays `descendant_card_unlocatable`
(`ambiguous-licenceIdentifier-link:<id>:descendants:N:matched-scopes:M` in the reason), and the
object is withheld — from training for an asset card, from every channel for a text card (§5).
This closes the reviewer's rights-widening probe, in which one matched `section:Borrowed passage`
scope used to vouch for two REJECTED `custom-terms` text descendants and let the second borrowed
passage into `training/`
(`test_one_matched_scope_cannot_vouch_for_two_descendants_sharing_its_licence`,
`test_descendant_scope_link_is_strictly_one_to_one`). The pipeline does not merely trust the linker:
`process_object` re-validates every link it returns (`_assert_one_to_one_scope_links`) — the link
must name an ineligible descendant that needed locating, point at a scope that matched content of
THIS object, and no two descendants may share one link; any violation is a pipeline invariant
violation that refuses the whole run before anything is written, so a regressed linker can only
narrow rights, never widen them
(`test_planted_defect_widening_scope_linker_cannot_unblock_training`).

**URL matching is exact, never a suffix.** An asset reference and a card `assetUrl` (or a `url:`
scope) match only when their normalized forms (`scheme://host/path`, query/fragment/userinfo
dropped) are EQUAL. A relative reference (`/img/a.jpg`, `img/a.jpg`) is first resolved against the
document's own URL — the card's `retrievalEvidence.finalUrl`, else `sourceUrl`; a relative
reference that cannot be resolved matches nothing absolute. So `/img/a.jpg` never locates a card
whose URL is `…/other/img/a.jpg`, and a descendant that is only a filename-suffix match stays
`descendant_card_unlocatable` — which withholds the whole object from training (fail closed) rather
than excluding the wrong asset (`test_descendant_card_is_located_only_on_the_exactly_matching_asset`,
`test_descendant_card_on_a_suffix_only_match_stays_unlocatable_and_blocks_training`).

## 7. Boilerplate removal (`ledgers/removed-spans.jsonl`) — reversible by construction

Removed as whole blocks or whole lines, never substrings: `navigation`, `cookie_banner`,
`site_chrome` (HTML `nav`/top-level `header`/`footer`/`aside`, ARIA roles, cookie/consent/menu/share
classes, short nav labels), `project_boilerplate` (everything up to `*** START OF THE PROJECT
GUTENBERG EBOOK` and from `*** END OF …`), `licence_boilerplate` (a document-level notice whose
licence family MATCHES the card's — a notice naming another licence is left for §5),
`running_header` / `running_footer` / `page_number` (paginated sources: first/last blocks repeated
on ≥ 30 % of pages), `ocr_noise` (symbol/replacement-character/fragment lines), `scraper_artifact`
(`[edit]`, "Jump to navigation", "Retrieved from …", …). Each span records kind, page, item path,
`charStart`/`charEnd` in the before-text, the removed bytes and their sha256;
`boilerplate.restore(after, spans) == before` is asserted for every fixture, and every unit carries
`normalization.beforeSha256` / `afterSha256` / `removedSpansDigest`.

**Removed spans are scanned before they are written.** Footers, navigation and project headers are
exactly where contact details live, so every removed span goes through the PII and secret scanners
first. A hit sets `redacted: true` on the `RemovedSpan`, blanks `removedText`, keeps `charStart`/
`charEnd` and `removedSha256`, and records a `personal_data` / `secret_material` exclusion at the
span's locator (`…:in-removed-span:<kind>`), counted in `pii-report.json` (`removedSpansWithHits`).
Consequence, stated plainly: for a redacted span **`boilerplate.restore` is unavailable from the
ledger alone** — the before-text can only be rebuilt by a reviewer with raw-zone access, who
re-derives the span from the raw bytes at the locator and verifies it against `removedSha256`
(`test_reversible_provenance_before_and_after_hashes_reconstruct` does exactly that). The
before/after digests and `removedSpansDigest` are unaffected by redaction.

## 8. Language, Unicode, segmentation, quality, OCR hook

- **Language/script** (`language.py`, method `unicode-script+stopword-tables/1.0.0`): dominant
  Unicode script → ISO 15924 tag; Latin script scored against closed stopword tables (en, fr, de,
  es, pt, it, nl, sw, tl, af) with a minimum share and margin, otherwise `und-Latn`; Arabic,
  Devanagari, Hangul, kana/Han, Thai … map to one language with a script-only confidence. The
  declared language is kept; a disagreement is a `mismatch` flag and a `language_mismatch` review
  row. **Nothing is translated.**
- **Unicode:** every block is NFC-normalized (`normalization.unicodeForm`).
- **Segmentation** (`segmentation.py`): sections follow heading levels; sentences by a scanner with
  abbreviation/initial/decimal/list-marker guards and CJK/Arabic/Devanagari terminators.
- **Quality** (`quality.py`): bounded penalties for short text, low alpha ratio, replacement
  characters, symbol noise, fragmented tokens, digit substitutions ("Fract1ons"), repetition,
  digit-only lines, shouting; the flags are recorded with the score.
- **PDF safety** (`pdf-pypdf@1.1.0+pypdf<version>`): text layer only, never rendered. Refused as
  `pdf-active-content:*`: catalog `/Names/JavaScript`, catalog `/AA`, an `/OpenAction` of type
  JavaScript, **every page's `/AA`, every annotation's `/A` / `/AA` (and `/Next` chains) and every
  AcroForm field's `/A` / `/AA`** whose action type is `/JavaScript`, `/Launch`, `/ImportData` or
  `/SubmitForm`. pypdf never executes any action; the refusal is a posture and is stated exactly
  (other action types such as `/URI` or `/GoTo` are accepted and never followed; file-attachment
  annotations and embedded files are ignored and reported). Encrypted files without an empty user
  password and page counts above `max_pdf_pages` are refused before any page is read.
- **OCR hook** (`OcrHookRecord`): the interface is `detector`, `detectorVersion`, `confidence`,
  `disposition` (`not_run` | `accepted` | `review_queue`), `structurallyImportant`, `reason`. No OCR
  engine ships in this repository: an image-only page is recorded with `detector: "none"` and
  routed to the review queue. A future engine must set detector/version/confidence and the pipeline
  routes anything below `min_ocr_confidence` (0.9) or structurally important to review the same way.

## 9. CLI

```
python ml/scripts/normalize_snapshot.py run --snapshot-root DIR --manifest snapshot.json \
    --registry registry.json --out DIR [--now RFC3339] [--config config.json] [--allow-unsigned] [--json]
python ml/scripts/normalize_snapshot.py verify RUN_DIR [--skip-signature] [--allow-old-schema] [--json]
python ml/scripts/normalize_snapshot.py diff RUN_A RUN_B [--json]
python ml/scripts/normalize_snapshot.py schemas [--out DIR] [--check]
```

Exit codes: `0` completed / verified / identical / schemas in sync; `1` refused (any object
refusal, or an existing derived version under the same id that does not verify — §2), verification
failed, runs differ, schema drift; `2` usage, missing registry/receipt, invalid config overrides
(unknown key, wrong type, out of range, not JSON), card schema unavailable. `verify` without a
keyring reports `signature:unverifiable-no-keyring` and exits 1 (fail closed) unless
`--skip-signature`; it validates every JSONL record against the current schemas and refuses an
older `schemaVersion` unless `--allow-old-schema` (§2).
`diff` compares two derived versions by STABLE identity (raw digest + kind + item path + offsets)
so a content change shows as `changed`, and lists parser-version changes.

HTML parsing notes (`html@1.1.0`): a `p` nested in `li` / `dd` / `dt` keeps the list structure in
its path (`ul[1]/li[2]/p[1]`) and takes the item's kind — `li`, `dt`, `dd` are implicitly closed
only by a sibling of their own family, `p` by any block; table cells carry the enclosing table
path, row ordinal and `th` flag (§5 table-form answer keys).

## 10. Versioning, goldens, and the HOLD list

- Bump `PIPELINE_VERSION` for behaviour changes, `NORMALIZATION_SCHEMA_VERSION` for record-shape
  changes (regenerate `schemas/` with `normalize_snapshot.py schemas`; `--check` is a test), and a
  parser's `ParserIdentity.version` for extraction changes; `parser_identities()` refuses one
  parser name at two versions. Goldens under `ml/tests/fixtures/normalize/expected/` are regenerated
  ONLY after review with `python ml/tests/fixtures/normalize/build_fixtures.py` (`--check` in tests).
- Versions at this revision: pipeline `1.3.0` (one-to-one scope links, verified reuse, typed
  config), schema `1.2.0` (`RemovedSpan.redacted`, `card_exclusion_scope_unmatched`; unchanged by
  1.3.0 — no record shape changed), exclusions `1.3.0`, pii `1.1.0`, html `1.1.0`, pdf-pypdf
  `1.1.0` — each bump mints a new derived version from the same inputs.
- **HOLD — no approved raw zone.** CC-24's downloader must emit the snapshot manifest of §1 (objects
  bound to card id/version and authority edition) before any real snapshot can be normalized; the
  raw-zone gate itself is CC-11's documented HOLD.
- **HOLD — CC-28 consumption.** `release_dataset()` must read `training/units.jsonl` of a
  `completed` derived version, carry `objects[].excludedSourceIds` into `SourceRights.excluded_source_ids`,
  and bind the run receipt digest; reference/graph outputs feed the authority graph (CC-12/CC-26),
  never a manifest.
- **HOLD — OCR.** No engine; image-only pages sit in the review queue.
- **BLOCKED_REAL_ENV** — production signing key, object store for derived versions.

## 11. Rollback

Delete the derived-version directory (nothing else is mutated; raw bytes and the card registry are
read-only inputs). Reverting the code: remove `ml/src/aivo_ml/corpus/normalize/`,
`ml/scripts/normalize_snapshot.py`, `ml/tests/test_normalize_*.py`, `ml/tests/fixtures/normalize/`
and this runbook — no shared module, migration or workflow was changed.
