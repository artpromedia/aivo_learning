# Authority / publisher outreach packet — Siyavula Education (Pty) Ltd

- Mission: CC-20 (discovery + rights classification only)
- Base SHA: `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- Generated: 2026-09-02T02:30:22Z
- Publisher / authority: Siyavula Education (Pty) Ltd
- Status: **DRAFT — NOT SENT**. A human rights reviewer decides whether and how to send; no contact addresses are recorded here (channel type only: publisher licensing channel).

## What AIVO has observed (evidence on file)

- `siyavula-web-textbooks-za` @ `site-2026-09-01` — Siyavula open textbooks (siyavula.com/read/za) — CAPS-aligned Mathematics, Physical Sciences etc. for Grades 4-12; site footer: 'All Siyavula textbook content made available on this site is released u
  - retrieved 2026-09-01T23:09:06Z HTTP 200, sha256 `0a8fb57a0123cf049b37b244766bfe8eac04726bb6c002c27ba10d158808fa73`, 158393 bytes
  - licence identifier on file: `CC-BY-3.0`; automation suggestion: **HOLD_RIGHTS_UNCLEAR** (issues: licence.attribution_required, licence.trademark_restricted, terms.no_effective_from, third_party.excluded, third_party.unresolved)
- `siyavula-maths-grade-10-web-en` @ `site-2026-09-01` — Siyavula Mathematics Grade 10 (English) — web textbook (siyavula.com/read/za/mathematics/grade-10; chapter 'Algebraic expressions' also retrieved); CC BY per footer; CAPS-aligned; unbranded CC-BY EPUB
  - retrieved 2026-09-01T23:11:57Z HTTP 200, sha256 `b8a56b4f75500dd0161e52732ee784d64b60175cc22f583c72d943ddd6e776ef`, 123909 bytes
  - licence identifier on file: `CC-BY-3.0`; automation suggestion: **HOLD_RIGHTS_UNCLEAR** (issues: licence.attribution_required, licence.trademark_restricted, terms.no_effective_from, third_party.excluded, third_party.unresolved)
- `siyavula-branded-print-editions` @ `unverified-2026-09-01` — NEGATIVE CONTROL — Siyavula BRANDED print/PDF editions: the mission's prior knowledge says branded editions are CC BY-ND; this mission found no statement for the branded PDFs on the fetched pages (/re
  - retrieved 2026-09-01T23:09:06Z HTTP 404, sha256 `40a91dc6843cdfd16beace5c71fede88ce0359d7d92f4e301bbe96299c01c041`, 77525 bytes
  - licence identifier on file: `rights-not-established`; automation suggestion: **HOLD_RIGHTS_UNCLEAR** (issues: evidence.http_not_ok, licence.ambiguous, licence.attribution_required, licence.commercial_unclear, licence.model_training_unclear, licence.redistribution_unclear, licence.rights_not_established, licence.trademark_restricted, terms.no_effective_from, third_party.excluded)

## Summary

The site footer releases textbook content under CC BY (link: 3.0; the CC BY 3.0 Unported legalcode is on file as the licence snapshot) with embedded external videos/simulations excluded; unbranded CC-BY EPUB downloads are linked; the T&C reserve Siyavula marks; the branded print/PDF editions carry no retrievable licence statement (siyavula.com/terms and /read/za/ answered 404) — the ND status is unverified.

## What we would ask the publisher to confirm or grant (exact)

1. The exact licence (version) of the unbranded EPUB/HTML text per grade/subject edition and its effective date.
2. The licence of the branded PDF editions and the trademark-stripping rule for derived datasets.
3. A per-chapter list of embedded third-party media (videos, PhET simulations) with their licences.
4. Confirmation that CAPS alignment metadata may be reused with the text.

## Questions for the publisher

- Are the Gr10_Mathematics_Learner_Eng_CC-BY.epub files the canonical unbranded editions?
- Do worked examples/solutions in learner books carry any separate restriction?

## What AIVO will NOT do until a grant/decision exists

- No download of content into the raw zone beyond the single-page evidence fetches already logged (metadata only).
- No inclusion in any training manifest; no derivative datasets; no machine translation presented as authoritative.
- Reference/RAG use only if a human reviewer records a `REFERENCE_OR_RAG_ONLY` decision on the card.

## Attachments the reviewer can generate

- The source cards listed above (JSON) and `fetch-log.json` entries with digests.
- `rights-blockers.json` entry for each card.
