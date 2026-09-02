# Authority outreach packet — Ministério da Educação (Brazil) — BNCC

- Mission: CC-19 (discovery + rights classification only)
- Base SHA: `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- Generated: 2026-09-01T22:56:22Z
- Authority / publisher: Ministério da Educação (MEC); co-partners CONSED and UNDIME (named on the edition front matter); normative acts by CNE
- Status: **DRAFT — NOT SENT**. Human rights reviewer decides whether and how to send; no contact addresses are recorded here (channel type only: national-ministry legal / institutional channel (routing via ouvidoria or press office)).

## What AIVO has observed (evidence on file)

- `br-mec-bncc-2018-consolidada` @ `2018-12-versao-final-homologada-ei-ef-em` — Base Nacional Comum Curricular — versão final homologada, Educação Infantil + Ensino Fundamental + Ensino Médio (600 pp., PDF created 2018-12-13; file BNCC_EI_EF_110518_versaofinal_site.pdf on cdn.mec.gov.br)
  - retrieved 2026-09-01T22:29:49Z HTTP 200, sha256 `ad623d7b33986a4e87e1441a4e675064cd30db3650b86a75caefa476e802272b`, 3058960 bytes
  - licence identifier on file: `rights-not-established`; automation suggestion: **REJECTED** (issues: licence.ambiguous, licence.commercial_unclear, licence.model_training_unclear, licence.redistribution_unclear, licence.rights_not_established, licence.trademark_unclear, robots.disallows, terms.no_effective_from, third_party.unresolved)
- `br-mec-bncc-portal` @ `site-2026-09-01` — Base Nacional Comum Curricular — portal oficial (basenacionalcomum.mec.gov.br)
  - retrieved 2026-09-01T22:26:55Z HTTP 403, sha256 `f1688ee0b7561bfeef60f5fc0c60631552a7794497151c907737ba8dbe716122`, 5619 bytes
  - licence identifier on file: `unknown`; automation suggestion: **REJECTED** (issues: evidence.http_not_ok, licence.ambiguous, licence.commercial_unclear, licence.identifier_unresolved, licence.model_training_unclear, licence.redistribution_unclear, licence.trademark_unclear, robots.disallows, terms.no_effective_from)
- `br-mec-govbr-portal` @ `site-2026-09-01` — Ministério da Educação — portal institucional em gov.br (gov.br/mec)
  - retrieved 2026-09-01T22:29:52Z HTTP 200, sha256 `4e948bf6f48f367f9b6e025951ba2522c2a2f7ec56fc7e17983ee85ecd3c9dd5`, 245293 bytes
  - licence identifier on file: `custom-terms`; automation suggestion: **REJECTED** (issues: licence.attribution_required, licence.identifier_unresolved, licence.model_training_unclear, licence.no_derivatives, terms.no_effective_from)

## Summary

The consolidated BNCC PDF served from cdn.mec.gov.br carries no licence or reproduction statement. Both MEC hosts publish a robots.txt content signal `ai-train=no, use=reference` (express reservation against AI-training collection). The gov.br wrapper licence is CC BY-ND 3.0 Unported (no derivatives). Whether the BNCC text is an 'ato oficial' unprotected under Lei 9.610/1998 Art. 8 IV is an open legal question that AIVO will not decide unilaterally.

## What we would ask the authority to confirm or grant (exact)

1. A written statement whether MEC regards the BNCC text (versão final homologada, consolidated 2018 edition) as an 'ato oficial' under Lei 9.610/1998 Art. 8 IV.
2. If not (or in addition), a written licence covering reproduction for machine-learning training of commercial models, commercial use, creation of derivatives (model weights), attribution wording and term.
3. An explicit exception to the robots.txt `ai-train=no` content signal for AIVO's governed retrieval of the named files (with digests).
4. Confirmation of the canonical current file(s) and their digests for each edition (EI/EF 2017, EM 2018, consolidated 2018, Computação 2022) and the official copies of Resoluções CNE/CP 2/2017 and 4/2018.
5. Identification of third-party material (photographs, illustrations, quotations) inside the PDF that is excluded from any grant.

## Questions for the authority

- Does the site-wide gov.br CC BY-ND 3.0 notice apply to the BNCC PDF hosted on cdn.mec.gov.br?
- Are state/municipal 'currículos de referência' derived works whose rights sit with the states, or MEC?
- Is there an open-data or API channel with terms that cover text reuse?

## What AIVO will NOT do until a grant/decision exists

- No download of the documents into the raw zone beyond the single-page evidence fetches already logged (metadata only).
- No inclusion in any training manifest; no derivative datasets; no machine translation presented as authoritative.
- Reference/RAG use only if a human reviewer records a `REFERENCE_OR_RAG_ONLY` decision on the card.

## Attachments the reviewer can generate

- The source cards listed above (JSON) and `fetch-log.json` entries with digests.
- `rights-blockers.json` entry for each card.
