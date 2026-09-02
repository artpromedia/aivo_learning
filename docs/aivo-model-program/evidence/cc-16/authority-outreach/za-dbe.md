# Authority outreach packet — South Africa Department of Basic Education (`za-dbe`)

**Status:** DRAFT — not sent. Discovery mission CC-16, generated 2026-09-01T23:33:45Z. No approval or grant is implied; this packet asks for rights AIVO does not hold.

## What AIVO retrieved (evidence)
- Source card: `za-dbe-website-terms-of-use` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `za-dbe-caps-ncs-grades-r-12` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `za-dbe-caps-foundation-phase` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `za-dbe-caps-intermediate-phase` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `za-dbe-caps-senior-phase` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `za-dbe-caps-fet-phase` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `za-dbe-caps-fp-english-home-language` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `za-dbe-caps-fp-coding-and-robotics-2025` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `za-dbe-national-circulars` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `za-dbe-rainbow-workbooks` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `za-dbe-graded-readers-big-books-hl` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `za-dbe-ncf-birth-to-four` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `za-dbe-digital-content-ltsm` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Retrieval: HTTP 200 at https://www.education.gov.za/terms.aspx on 2026-09-01T23:05:30Z, sha256 8e6b9c466504e3cc…
- Licence evidence: custom-terms — 'COPYRIGHT AND TRADEMARK NOTICES: All contents of the National Department of Basic Education Web Site are: Copyright: Department of Basic Education 2026 and/or its suppliers. All rights reserved. TRADEMARKS The names of actual companies and products mentioned herein may be the trademarks of their respective owners. The example companies, organizations, products, people and events depicted herein ar' 'Any rights not expressly granted herein are reserved. NOTICES AND PROCEDURE FOR MAKING CLAIMS OF COPYRIGHT INFRINGEMENT Pursuant to Title 17, United States Code, Section 512(c)(2), notifications of claimed copyright infringement under United States copyright law should be sent to Service Provider's Designated Agent. ALL INQUIRIES NOT RELEVANT TO THE FOLLOWING PROCEDURE WILL RECEIVE NO RESPONSE. Se'
- robots/API terms: education.gov.za robots.txt 404 (no file); LinkClick file tickets 302 to /Portals/0/CD/ PDFs
- Blocker summary: explicit all-rights-reserved terms naming 'its suppliers'; no open licence; third-party (supplier) content not separated

## Requested grant scope (all items must be answered in writing)
1. **Commercial model training** on the authority's curriculum/instructional text — yes/no, and for which exact editions/versions and languages (list): CAPS Grades R–12, every subject, all 11 official languages + SASL (amendments effective January 2012; 2020 Art/Grade 12 amendments; CAT & IT CAPS 2024 Section 3; Coding & Robotics FP Final 2025; Mathematics core-subject circular S13/2025; ATP retention S19/2025); NCF Birth to Four (11 languages); Rainbow Workbooks Gr R–9 (2025/2026); Graded Readers/Big Books HL; Digital Content (NST Gr 4–6, Technical Maths/Science Gr 10)
2. **Adaptation / derived weights** — permission to create and retain model weights derived in part from the licensed text; whether outputs may be distributed commercially; whether text-only derived editions (marks/images stripped) may be created.
3. **Evaluation use** — permission to build private, training-excluded evaluation items from the text (EVALUATION_ONLY; never public).
4. **Storage / retention** — retention period for raw and derived copies; deletion obligations on revocation; storage jurisdiction.
5. **Attribution** — exact attribution wording; whether attribution may be omitted in model outputs.
6. **Revocation** — notice period; effect on already-trained models; AIVO's tombstone/manifest-flag mechanism (DATA_RIGHTS_PLAN §4) and edition-exact revocation (TRAINING_SOURCE_CARD.md §6).
7. **Jurisdiction / governing law** — and confirmation of the authority's ownership of the text versus third-party/contractor material (which AIVO will exclude or license separately).
8. **Ownership split** — which items are DBE-owned versus 'its suppliers' (contracted authors, illustrators, Siyavula/Thunderbolt-derived NST files); set works quoted in Mind the Gap and NSC papers are NOT requested.
9. **Automated access** — permission for a low-rate identified fetcher (≤ 1 req/5 s) following LinkClick redirects, or delivery of an official bulk copy with content digests.
10. **Languages** — confirmation that the 11 language editions of each CAPS are official translations of equal standing.
11. **Exclusions** — NSC examination papers/memoranda and Mind the Gap literature guides are excluded from this request.

## Intended uses
- Reference/RAG grounding of curriculum structure, subject/strand names, phase/grade progression and policy text for learners in this jurisdiction (curriculum sync — separate from training rights; never implies them).
- Generative model training ONLY under an explicit grant (this request); no learner-, tenant-, school- or district-specific weights; the deterministic planner stays production authority.

## Contact channel
DBE Call Centre / general mailbox and the Curriculum branch (footer of education.gov.za); PAIA/legal services for a written licence — no personal contact data recorded in this packet.
