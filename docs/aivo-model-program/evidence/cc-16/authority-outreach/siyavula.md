# Authority outreach packet — Siyavula (open textbooks publisher — rights-holder succession to be confirmed) (`siyavula`)

**Status:** DRAFT — not sent. Discovery mission CC-16, generated 2026-09-01T23:33:45Z. No approval or grant is implied; this packet asks for rights AIVO does not hold.

## What AIVO retrieved (evidence)
- Source card: `siyavula-website-terms-and-conditions` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `siyavula-open-textbooks-catalogue-za` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `siyavula-unbranded-cc-by-3-editions` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `siyavula-maths-gr10-unbranded-cc-by-epub-en` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `siyavula-maths-gr10-unbranded-cc-by-epub-af` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `siyavula-physical-sciences-gr10-unbranded-cc-by-epub-en` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `siyavula-maths-gr12-unbranded-cc-by-epub-en` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `siyavula-maths-gr10-read-online-html-en` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Source card: `siyavula-branded-cc-by-nd-3-editions` (suggested `REJECTED`)
- Source card: `siyavula-it-cat-closed-mtn` (suggested `REJECTED`)
- Retrieval: HTTP 200 at https://www.siyavula.com/read on 2026-09-01T23:06:17Z, sha256 9037ffdad598d6bb…
- Licence evidence: CC BY 3.0 Unported (unbranded ePUBs) — 'CC-BY (unbranded versions) These unbranded versions of the same content are available for you to share, adapt, transform, modify or build upon in any way, with the only requirement being to give appropriate credit to Siy…'; CC BY-ND 3.0 (branded PDFs/ePUBs, teacher's guides, Maths Gr 7–9) — 'The only restriction is that you cannot adapt or change these versions of the textbooks, their content or covers in any way as they contain the relevant Siyavula brands, the sponsorship logos and are …'; IT/CAT — 'Information Technology and Computer Applications Technology These books have been provided by MTN and are under a closed copyright license. Help centre Contact us About Siyavula PRODUCTS For educators & schools For learners & parents Pricing for educators & schools Using Siyavula for teaching Follow Siyavula: Except where otherwise noted, this site is covered by a closed copyright license. All rig'; T&C: 'Only material that is clearly marked with a Creative Commons license can be re-used without permission. The Creative Commons license refers only to copyright for clearly marked material and does not g…'
- robots/API terms: siyavula.com robots.txt does not disallow /read or /downloads/books; no AI-training signal
- Blocker summary: trademark carve-out; per-image attributions not enumerated; sponsor/DBE marks in branded files; Afrikaans CC-BY ePUB URL returned the SAME ETag/size as the English CC-BY-ND ePUB (variant integrity); rights-holder succession (Siyavula Education closed 2023 → Foundation / EdTech Enterprises 2024)

## Requested grant scope (all items must be answered in writing)
1. **Commercial model training** on the authority's curriculum/instructional text — yes/no, and for which exact editions/versions and languages (list): unbranded CC BY 3.0 ePUB editions listed on /read on 2026-09-01 (files Last-Modified 2026-08-04): Mathematics Gr 10–12 (En/Af), Mathematical Literacy Gr 10 (En/Af), Physical Sciences Gr 10 (En) and 11–12 (En/Af), Life Sciences Gr 10, Natural Sciences Gr 4–9 (En/Af); NOT requested: branded CC BY-ND files, teacher's guides, Mathematics Gr 7–9 (ND only), IT/CAT (MTN)
2. **Adaptation / derived weights** — permission to create and retain model weights derived in part from the licensed text; whether outputs may be distributed commercially; whether text-only derived editions (marks/images stripped) may be created.
3. **Evaluation use** — permission to build private, training-excluded evaluation items from the text (EVALUATION_ONLY; never public).
4. **Storage / retention** — retention period for raw and derived copies; deletion obligations on revocation; storage jurisdiction.
5. **Attribution** — exact attribution wording; whether attribution may be omitted in model outputs.
6. **Revocation** — notice period; effect on already-trained models; AIVO's tombstone/manifest-flag mechanism (DATA_RIGHTS_PLAN §4) and edition-exact revocation (TRAINING_SOURCE_CARD.md §6).
7. **Jurisdiction / governing law** — and confirmation of the authority's ownership of the text versus third-party/contractor material (which AIVO will exclude or license separately).
8. **Confirmation of licence and rights holder** — that the current unbranded files are CC BY 3.0 Unported and which entity (Siyavula Foundation / Siyavula EdTech Enterprises) now holds copyright and can give notices.
9. **Trademark position** — written confirmation that a text-only derived edition with all Siyavula/Everything Maths/Everything Science marks, sponsor logos and DBE endorsement removed satisfies the T&C, and the exact attribution string required in datasets and model documentation.
10. **Image attributions** — the per-book 'List of image attributions' (or a statement that all embedded images are CC BY-compatible) so images can be excluded or licensed by id.
11. **File integrity** — clarification of the Afrikaans CC-BY ePUB serving the same object as the English CC-BY-ND ePUB; content digests for every unbranded file.
12. **Grades 7–9 Mathematics** — whether an unbranded CC BY edition exists or can be provided (only CC BY-ND PDFs are published).

## Intended uses
- Reference/RAG grounding of curriculum structure, subject/strand names, phase/grade progression and policy text for learners in this jurisdiction (curriculum sync — separate from training rights; never implies them).
- Generative model training ONLY under an explicit grant (this request); no learner-, tenant-, school- or district-specific weights; the deterministic planner stays production authority. Any text-only derived edition will be registered as a NEW card revision with its own digest before review.

## Contact channel
Siyavula info mailbox named in the Terms and Conditions ('If You want permission to copy the material You should write to' the info mailbox); Siyavula Foundation contact page for succession questions — no personal contact data recorded in this packet.
