# Authority / publisher outreach packet — OpenStax (Rice University)

- Mission: CC-20 (discovery + rights classification only)
- Base SHA: `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- Generated: 2026-09-02T02:30:22Z
- Publisher / authority: OpenStax (Rice University)
- Status: **DRAFT — NOT SENT**. A human rights reviewer decides whether and how to send; no contact addresses are recorded here (channel type only: open educational publisher licensing/partnership channel).

## What AIVO has observed (evidence on file)

- `openstax-cc-by-4-titles` @ `cms-2026-09-01` — OpenStax titles whose CMS record states 'Creative Commons Attribution License' 4.0 (46 of 129 books on 2026-09-01; predominantly FIRST editions and Polish translations, e.g. Algebra and Trigonometry; 
  - retrieved 2026-09-01T23:09:06Z HTTP 200, sha256 `d54de70e75290e9c5a93968782aa3f31118bba88c67867aff018602782b3dc6d`, 69278 bytes
  - licence identifier on file: `CC-BY-4.0`; automation suggestion: **HOLD_RIGHTS_UNCLEAR** (issues: licence.attribution_required, licence.trademark_unclear, terms.no_effective_from, third_party.unresolved)
- `openstax-cc-by-nc-sa-4-titles` @ `cms-2026-09-01` — NEGATIVE CONTROL — OpenStax titles whose CMS record states 'Creative Commons Attribution-NonCommercial-ShareAlike License' 4.0 (72 of 129 books on 2026-09-01): the CURRENT editions — Algebra 1, Biolog
  - retrieved 2026-09-01T23:09:06Z HTTP 200, sha256 `d54de70e75290e9c5a93968782aa3f31118bba88c67867aff018602782b3dc6d`, 69278 bytes
  - licence identifier on file: `CC-BY-NC-SA-4.0`; automation suggestion: **REJECTED** (issues: licence.attribution_required, licence.model_training_prohibited, licence.noncommercial, licence.share_alike, licence.trademark_unclear, terms.no_effective_from, third_party.unresolved)
- `openstax-untyped-licence-titles` @ `cms-2026-09-01` — OpenStax titles whose CMS record carries no license_name (11 of 129 on 2026-09-01: College Physics with Courseware; Cálculo volumen 1-3; Física universitaria volumen 2-3; Introducción a la estadística
  - retrieved 2026-09-01T23:11:55Z HTTP 200, sha256 `7ac73b400fdff785f835818331397689be9bca38e05e210f6ce1918d74faa616`, 19232 bytes
  - licence identifier on file: `rights-not-established`; automation suggestion: **HOLD_RIGHTS_UNCLEAR** (issues: licence.ambiguous, licence.commercial_unclear, licence.model_training_unclear, licence.redistribution_unclear, licence.rights_not_established, licence.trademark_unclear, terms.no_effective_from, third_party.unresolved)
- `openstax-physics` @ `cms-2026-09-01` — OpenStax — Physics (high-school physics; CMS: Creative Commons Attribution License 4.0); per-book licence read from the OpenStax CMS API record (title-level verification requested by the mission)
  - retrieved 2026-09-01T23:09:06Z HTTP 200, sha256 `d54de70e75290e9c5a93968782aa3f31118bba88c67867aff018602782b3dc6d`, 69278 bytes
  - licence identifier on file: `CC-BY-4.0`; automation suggestion: **HOLD_RIGHTS_UNCLEAR** (issues: licence.attribution_required, licence.trademark_unclear, terms.no_effective_from, third_party.unresolved)
- `openstax-biology-ap-courses` @ `cms-2026-09-01` — OpenStax — NEGATIVE CONTROL — Biology for AP Courses (CMS: Creative Commons Attribution-NonCommercial-ShareAlike License 4.0); per-book licence read from the OpenStax CMS API record (title-level verif
  - retrieved 2026-09-01T23:09:06Z HTTP 200, sha256 `d54de70e75290e9c5a93968782aa3f31118bba88c67867aff018602782b3dc6d`, 69278 bytes
  - licence identifier on file: `CC-BY-NC-SA-4.0`; automation suggestion: **REJECTED** (issues: licence.attribution_required, licence.model_training_prohibited, licence.noncommercial, licence.share_alike, licence.trademark_unclear, terms.no_effective_from, third_party.unresolved)

## Summary

The OpenStax CMS API states per-title licences: 46 titles (mostly first editions and Polish translations) are CC BY 4.0, 72 current editions (2e/3e/4e, nursing, AP Biology, Algebra 1, U.S. History, World History, University Physics, Calculus) are CC BY-NC-SA 4.0, and 11 (mostly Spanish translations) carry no licence in the CMS. The tos/licensing pages are client-rendered and could not be read as text.

## What we would ask the publisher to confirm or grant (exact)

1. Per exact edition/revision: the applicable licence, its effective date, and whether earlier CC BY editions remain available and licensed as such.
2. OpenStax/Rice trademark policy for derived datasets and model cards (mark-stripping rule).
3. A machine-readable list of third-party figures/photographs per book with their licences.
4. For CC BY-NC-SA titles: whether a separate commercial model-training licence is offered, its scope and term.
5. The licence for the 11 untyped (largely Spanish) titles.

## Questions for the publisher

- Is the CNX/archive export the authoritative text for each edition, and does it carry the same licence as the CMS record?
- Does OpenStax object to model training on CC BY 4.0 first editions provided attribution rides with the dataset?

## What AIVO will NOT do until a grant/decision exists

- No download of content into the raw zone beyond the single-page evidence fetches already logged (metadata only).
- No inclusion in any training manifest; no derivative datasets; no machine translation presented as authoritative.
- Reference/RAG use only if a human reviewer records a `REFERENCE_OR_RAG_ONLY` decision on the card.

## Attachments the reviewer can generate

- The source cards listed above (JSON) and `fetch-log.json` entries with digests.
- `rights-blockers.json` entry for each card.
