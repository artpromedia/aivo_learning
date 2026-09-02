# Authority outreach packet — Welsh Government — Curriculum for Wales guidance on Hwb (English and Welsh) and the statutory Codes on gov.wales / llyw.cymru

Mission CC-14 · base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · status: DRAFT REQUEST — not sent, not approved, no reply recorded. Revised 2026-09-02 (review rounds 2 and 3).

Contact channel: organisational enquiries/licensing channel of the authority (channel TYPE only; no addresses recorded in evidence).

## Editions / versions covered (source cards)

- gb-wls-hwb-cfw-guidance-en / -cy (cfw-2022; AoLE pages 2020-01-28 / 2021-09-30; 14-16 update April 2026)
- gb-wls-wg-cfw-statements-of-what-matters-code-en / -cy (WG47535, 2023-06-02)
- gb-wls-wg-cfw-progression-code-en / -cy (2021-11-15)

## Requested grant scope (identical across packets; strike what is not needed)

| Dimension | Request |
|---|---|
| Retrieval / TDM exemption | Written exemption from the Hwb Terms and Conditions clause 'No text or data mining, or web scraping' for the named pages (or authority-supplied files/API), without which AIVO does not retrieve anything from Hwb. |
| Commercial model training | Explicit permission to use the named editions as training data for AIVO's commercially deployed generative and embedding models (not just instructional/reference use). |
| Adaptation | Permission to segment, normalise, translate for internal alignment (never republished as authoritative), and create derived instructional items. |
| Derived weights | Confirmation that model weights derived in part from the material are owned by AIVO and are not themselves subject to the licence's attribution/share-alike obligations beyond a model-card attribution. |
| Evaluation | Permission to build private evaluation sets (held out, never published) from the material. |
| Storage / retention | Retention of the immutable raw-zone copy and licence snapshot for the life of any model trained on it plus 7 years, for audit and revocation. |
| Attribution | Exact attribution wording and where it must appear (model card, product notices, API responses). |
| Revocation | Notice channel, notice period, and whether revocation reaches already-trained models or only future manifests. |
| Jurisdiction | Governing law and whether the grant is worldwide. |
| Versions | The exact editions/versions and language editions listed below, and how new editions are notified. |
| Uses | Tutoring, lesson planning, assessment item generation, teacher tools; no learner-specific weights; deterministic planner remains decision authority. |

## Specific questions for this authority

1. Hwb: the copyright statement designates the Hwb Terms and Conditions as the licence ('the licence set out in the Terms and conditions') and mixes Welsh Government and third-party content. The Terms and Conditions (last updated 30 June 2025; sha256 685005277de201468cbf2d60300136fd243ae5a674a493e4ebde3e205910cf8a) state, verbatim: 'No text or data mining, or web scraping — You shall not conduct, facilitate, authorise or permit any text or data mining or web scraping in relation to our site or any services provided via, or in relation to, our site.' and 'You must not to use our Website for any commercial or business purposes' [sic], with 'The content on our Website is provided for educational purposes only' and no OGL statement. The six Hwb source cards are therefore suggested REJECTED for commercial model training, and AIVO has stopped all retrieval from Hwb (the nine validation fetches of 1 September 2026 pre-dated our reading of the clause; nothing was stored or reused). We request a written grant that expressly (a) exempts AIVO from the text-and-data-mining / web-scraping prohibition for the named pages — or supplies the guidance as files or via an API so that no scraping occurs — and (b) supersedes the commercial/business-use prohibition for the named editions (scope table above); and identify third-party-licensed content to exclude.
2. Codes: confirm that WG47535 (English and Welsh editions) and the Progression Code are released under OGL v3 (the PDFs carry a Crown-copyright notice but no licence statement) and that OGL covers model training.
3. Confirm that the Welsh-language editions are authoritative and that machine translation must not be labelled as such.

## What AIVO commits to

- No retrieval from Hwb of any kind until the written TDM/scraping exemption is received; immutable licence snapshot and retrieval digests recorded before any use (CC-11 cards).
- No learner-, school- or district-specific weights; curriculum sync never implies training rights.
- Attribution as specified; revocation executed through the tombstone path (DATA_RIGHTS_PLAN §4).
- Language editions kept distinct; no machine translation presented as authoritative.
