# Authority outreach packet — African Storybook (Saide) (`saide-asb`)

**Status:** DRAFT — not sent. Discovery mission CC-16, generated 2026-09-01T23:33:45Z. No approval or grant is implied; this packet asks for rights AIVO does not hold.

## What AIVO retrieved (evidence)
- Source card: `african-storybook-saide` (suggested `HOLD_RIGHTS_UNCLEAR`)
- Retrieval: HTTP 200 at https://www.africanstorybook.org/ on 2026-09-01T23:06:22Z, sha256 e4d0f4983b5990a2…
- Licence evidence: CC BY 4.0 site licence — '© [phone-redacted] Saide - Creative Commons Licence CC-BY-4.0 ● Connected Video guides Web site introduction Use the Reader App Use the Maker App Create a Storybook Translate or Adapt a Storybook Reading offline Downloading and printing Registering and publishing How to guides Create ASb Storybooks Introduction to ASb Translate and Adapt Use the Maker App Use the Reader App Indepth guides Creating Storyb'; terms: 'The stories on the African Storybook Project (ASb) website are openly licensed. An open licence means that you can read, download, print, copy, adapt and translate the stories without asking for permission, and without paying a fee. But you must ackn…' BUT 'Some people who contribute stories don’t want other people to make money out of their work. So they ask for a non-commercial restriction when their stories are published.When you use stories with a non-commercial restriction, you must acknowledge the source of the story, as well as the writers, illustrators, translators of the stories and the people who hold the copyright (i.e. list them when you '
- robots/API terms: africanstorybook.org robots.txt: 'User-agent: *' only (no Disallow)
- Blocker summary: per-story non-commercial restrictions not machine-readable on the pages fetched; unchecked user-created stories; contributor (possibly minor) attribution; trademark position unstated

## Requested grant scope (all items must be answered in writing)
1. **Commercial model training** on the authority's curriculum/instructional text — yes/no, and for which exact editions/versions and languages (list): ASb-approved storybooks and translations (5,479 storybooks / 9,232 translations / 305 languages at fetch) that carry the plain CC BY 4.0 licence — Kiswahili, Yoruba, Hausa, Igbo, isiZulu, isiXhosa, Sesotho, Setswana, Sepedi, Afrikaans, Kikuyu, Dholuo, Kamba, English editions prioritised
2. **Adaptation / derived weights** — permission to create and retain model weights derived in part from the licensed text; whether outputs may be distributed commercially; whether text-only derived editions (marks/images stripped) may be created.
3. **Evaluation use** — permission to build private, training-excluded evaluation items from the text (EVALUATION_ONLY; never public).
4. **Storage / retention** — retention period for raw and derived copies; deletion obligations on revocation; storage jurisdiction.
5. **Attribution** — exact attribution wording; whether attribution may be omitted in model outputs.
6. **Revocation** — notice period; effect on already-trained models; AIVO's tombstone/manifest-flag mechanism (DATA_RIGHTS_PLAN §4) and edition-exact revocation (TRAINING_SOURCE_CARD.md §6).
7. **Jurisdiction / governing law** — and confirmation of the authority's ownership of the text versus third-party/contractor material (which AIVO will exclude or license separately).
8. **Per-story licence metadata** — an export or API exposing each story's licence (CC BY vs NC-restricted), approval status (ASb approved vs unchecked), writer/illustrator/translator credits and copyright holder, so NC and unchecked items can be excluded by id.
9. **Commercial training confirmation** — that CC BY 4.0 stories may be used for commercial model training and derived weights with the required attribution, and the attribution format for datasets/model cards.
10. **Contributors who are minors** — Saide's position on attribution/privacy for stories created by children (names on stories).
11. **Name/logo** — the 'African Storybook' name and logo are excluded from any derived dataset unless permitted.

## Intended uses
- Reference/RAG grounding of curriculum structure, subject/strand names, phase/grade progression and policy text for learners in this jurisdiction (curriculum sync — separate from training rights; never implies them).
- Generative model training ONLY under an explicit grant (this request); no learner-, tenant-, school- or district-specific weights; the deterministic planner stays production authority.

## Contact channel
African Storybook (Saide) general mailbox on the site footer/terms page — no personal contact data recorded in this packet.
