# Authority / publisher outreach packet — The Open University — OpenLearn

- Mission: CC-20 (discovery + rights classification only)
- Base SHA: `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- Generated: 2026-09-02T00:34:12Z
- Publisher / authority: The Open University — OpenLearn
- Status: **DRAFT — NOT SENT**. A human rights reviewer decides whether and how to send; no contact addresses are recorded here (channel type only: university licensing / OpenLearn channel).

## What AIVO has observed (evidence on file)

- `open-university-openlearn` @ `unretrieved-2026-09-01` — NEGATIVE CONTROL — OpenLearn (The Open University, open.edu/openlearn): every page requested (/openlearn/, about-openlearn, FAQ, robots.txt) answered HTTP 403 (Cloudflare) — licence statement UNRETRIE
  - retrieved 2026-09-01T23:09:07Z HTTP 403, sha256 `2ab82398056c8aa1b181b374d3d0127d7a31b201ad2dcb9bbee004d2e3e68d44`, 5497 bytes
  - licence identifier on file: `rights-not-established`; automation suggestion: **HOLD_RIGHTS_UNCLEAR** (issues: evidence.http_not_ok, licence.ambiguous, licence.commercial_unclear, licence.model_training_unclear, licence.redistribution_unclear, licence.rights_not_established, licence.trademark_unclear, terms.no_effective_from)

## Summary

Every OpenLearn page requested through the session proxy answered HTTP 403 (Cloudflare), so the licence statement (expected CC BY-NC-SA 4.0) is UNRETRIEVED. The source stays blocked as a negative control until a human retrieves the terms from a non-proxied network.

## What we would ask the publisher to confirm or grant (exact)

1. The current OpenLearn content licence statement and effective date.
2. Whether any subset (e.g. OpenLearn Create) is CC BY.
3. Whether a commercial model-training licence is offered for NC-SA content.

## Questions for the publisher

- Is the 403 a bot policy that a described User-Agent can pass?

## What AIVO will NOT do until a grant/decision exists

- No download of content into the raw zone beyond the single-page evidence fetches already logged (metadata only).
- No inclusion in any training manifest; no derivative datasets; no machine translation presented as authoritative.
- Reference/RAG use only if a human reviewer records a `REFERENCE_OR_RAG_ONLY` decision on the card.

## Attachments the reviewer can generate

- The source cards listed above (JSON) and `fetch-log.json` entries with digests.
- `rights-blockers.json` entry for each card.
