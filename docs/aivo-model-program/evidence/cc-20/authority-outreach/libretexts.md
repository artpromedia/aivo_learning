# Authority / publisher outreach packet — LibreTexts

- Mission: CC-20 (discovery + rights classification only)
- Base SHA: `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- Generated: 2026-09-02T02:30:22Z
- Publisher / authority: LibreTexts
- Status: **DRAFT — NOT SENT**. A human rights reviewer decides whether and how to send; no contact addresses are recorded here (channel type only: open educational publisher contact).

## What AIVO has observed (evidence on file)

- `libretexts-k12-library` @ `site-2026-09-01` — NEGATIVE CONTROL — K12 LibreTexts (k12.libretexts.org): the Bookshelves root carries page tags 'license:ccbyncsa', 'licenseversion:40' (CC BY-NC-SA 4.0) and the home page is 'shared under a not declar
  - retrieved 2026-09-01T23:09:05Z HTTP 200, sha256 `4a50939f972b8a3445b078f9d34143c43a82f2dff8be855076cb345f4c955014`, 132784 bytes
  - licence identifier on file: `CC-BY-NC-SA-4.0`; automation suggestion: **REJECTED** (issues: licence.attribution_required, licence.model_training_prohibited, licence.noncommercial, licence.share_alike, terms.no_effective_from, third_party.excluded)
- `libretexts-k12-economics-ck12-rehost` @ `page-2021-09-08` — NEGATIVE CONTROL — K12 LibreTexts shelf 'Economics (El Paso ISD 2019-2020 CK-12 FlexBook re-host)': page footer 'shared under a CK-12 license and was authored, remixed, and/or curated by CK12'; CK-12 
  - retrieved 2026-09-01T23:11:58Z HTTP 200, sha256 `376e925c5bc6292355fed28c0272bdd37bf7211064e30498df2efcb09d629f34`, 142890 bytes
  - licence identifier on file: `custom-terms`; automation suggestion: **REJECTED** (issues: licence.ambiguous, licence.attribution_required, licence.identifier_unresolved, licence.model_training_prohibited, licence.noncommercial, licence.redistribution_unclear, licence.trademark_restricted, terms.no_effective_from, third_party.excluded)
- `libretexts-chem-library` @ `site-2026-09-01` — Chemistry LibreTexts (chem.libretexts.org) — Bookshelves root 'shared under a not declared license' with tag licenseversion:40; LibreTexts licences are set PER PAGE (footer 'This page titled ... is sh
  - retrieved 2026-09-01T23:09:05Z HTTP 200, sha256 `82791731f745181cc9961821aa52bdbf0853d790ffea59640c93d8f1d283e1b0`, 128991 bytes
  - licence identifier on file: `rights-not-established`; automation suggestion: **HOLD_RIGHTS_UNCLEAR** (issues: licence.ambiguous, licence.attribution_required, licence.commercial_unclear, licence.model_training_unclear, licence.redistribution_unclear, licence.rights_not_established, terms.no_effective_from, third_party.unresolved)

## Summary

LibreTexts licences are set per page; the K12 library default is CC BY-NC-SA 4.0 and the sampled K12 shelves are CK-12 FlexBook re-hosts under the CK-12 licence (AI/ML training prohibited); the Chemistry library shelf is "not declared". Only a per-page licence export can identify PD/CC BY/CC BY-SA pages.

## What we would ask the publisher to confirm or grant (exact)

1. A per-page licence export (page id, licence tag, version, authors) for the libraries of interest.
2. Confirmation of the CK-12 re-host exclusion and of ADAPT question-bank exclusion.
3. Third-party figure licence data per page.

## Questions for the publisher

- Is the page-tag license:* metadata authoritative over the footer text where they differ?

## What AIVO will NOT do until a grant/decision exists

- No download of content into the raw zone beyond the single-page evidence fetches already logged (metadata only).
- No inclusion in any training manifest; no derivative datasets; no machine translation presented as authoritative.
- Reference/RAG use only if a human reviewer records a `REFERENCE_OR_RAG_ONLY` decision on the card.

## Attachments the reviewer can generate

- The source cards listed above (JSON) and `fetch-log.json` entries with digests.
- `rights-blockers.json` entry for each card.
