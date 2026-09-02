# Authority / publisher outreach packet — Pratham Books — StoryWeaver

- Mission: CC-20 (discovery + rights classification only)
- Base SHA: `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- Generated: 2026-09-02T00:34:12Z
- Publisher / authority: Pratham Books — StoryWeaver
- Status: **DRAFT — NOT SENT**. A human rights reviewer decides whether and how to send; no contact addresses are recorded here (channel type only: nonprofit publisher channel).

## What AIVO has observed (evidence on file)

- `pratham-storyweaver` @ `unretrieved-2026-09-01` — StoryWeaver (Pratham Books, storyweaver.org.in) — multilingual children's story platform; home and terms pages answered HTTP 403 (Cloudflare); robots.txt retrieved (no User-agent * disallow); licence 
  - retrieved 2026-09-01T23:09:07Z HTTP 403, sha256 `60d599ee83ac0e3a1d7d9680107e7174334d45e2a2509bd2a2a312fd2d592cac`, 5473 bytes
  - licence identifier on file: `rights-not-established`; automation suggestion: **HOLD_RIGHTS_UNCLEAR** (issues: evidence.http_not_ok, licence.ambiguous, licence.attribution_required, licence.commercial_unclear, licence.model_training_unclear, licence.redistribution_unclear, licence.rights_not_established, licence.trademark_unclear, privacy.child_data_possible, privacy.personal_data_possible, terms.no_effective_from, third_party.unresolved)

## Summary

StoryWeaver HTML pages answered HTTP 403 while robots.txt was served; per-story licences (expected CC BY 4.0) and illustrator terms are unverified.

## What we would ask the publisher to confirm or grant (exact)

1. The platform terms and the per-story licence field (via API export).
2. Illustrator attribution rules and any stories under NC licences.
3. API access terms and rate limits for metadata.

## Questions for the publisher

- Which languages and levels carry the largest CC BY corpus?

## What AIVO will NOT do until a grant/decision exists

- No download of content into the raw zone beyond the single-page evidence fetches already logged (metadata only).
- No inclusion in any training manifest; no derivative datasets; no machine translation presented as authoritative.
- Reference/RAG use only if a human reviewer records a `REFERENCE_OR_RAG_ONLY` decision on the card.

## Attachments the reviewer can generate

- The source cards listed above (JSON) and `fetch-log.json` entries with digests.
- `rights-blockers.json` entry for each card.
