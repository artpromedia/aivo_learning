# Authority outreach packet — Saudi Arabia Ministry of Education (وزارة التعليم) — national curriculum, textbooks (iEN) and study plans

Mission CC-17 · base SHA `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · priority P0 (no neighbouring-country licence or UAE source can confer rights for Saudi material) · status: DRAFT REQUEST — not sent, not approved, no reply recorded.

Contact channel: Ministry official communication channel (Tawasul / legal affairs / curriculum development centre مركز تطوير المناهج) (channel TYPE only; no addresses recorded in evidence).

## Editions / versions covered (source cards and uncarded sources)

- sa-moe-portal-ar (collection; Arabic portal terms — authoritative) and sa-moe-portal-en (English translation, non-authoritative per the terms)
- sa-moe-study-plans-1442h-phase1 (الخطط الدراسية المطوّرة، 1442هـ — superseded; the current study plans and the current curriculum standards/textbook editions are requested by name)
- iEN national education portal textbooks (ien.edu.sa) — UNRETRIEVED from this network (proxy 502 / connection reset); editions to be listed by the Ministry

## Requested grant scope (identical across packets; strike what is not needed)

| Dimension | Request |
|---|---|
| Commercial model training | Explicit permission to use the named editions as training data for AIVO's commercially deployed generative and embedding models (not instructional/reference use, which is not requested here and confers nothing). |
| Adaptation | Permission to segment, normalise, translate for internal alignment (never republished as authoritative), and create derived instructional items. |
| Derived weights | Confirmation that model weights derived in part from the material are owned by AIVO and are not themselves subject to attribution/share-alike obligations beyond a model-card attribution. |
| Evaluation | Permission to build private evaluation sets (held out, never published) from the material. |
| Storage / retention | Retention of the immutable raw-zone copy and licence snapshot for the life of any model trained on it plus 7 years, for audit and revocation. |
| Attribution | Exact attribution wording and where it must appear (model card, product notices, API responses). |
| Revocation | Notice channel, notice period, and whether revocation reaches already-trained models or only future manifests. |
| Jurisdiction | Governing law and whether the grant is worldwide. |
| Versions | The exact editions/versions and language editions listed above, and how new editions are notified. |
| Uses | Tutoring, lesson planning, assessment-item generation, teacher tools; no learner-, school- or district-specific weights; the deterministic planner remains decision authority. |

## Specific questions for this authority

1. The portal terms state that materials are 'only dedicated to educational purposes. They are not for profit' and that use 'does not guarantee the user any rights, licenses, or privileges of any kind'. Please confirm the instrument (Arabic) under which the Ministry could grant commercial generative-model training rights for the national curriculum documents and textbooks, and whether an English translation would be issued as an authorised (not merely informative) text.
2. Please identify the current edition/version identifiers of the national curriculum standards, study plans (الخطط الدراسية) for the primary, intermediate and secondary stages, and the textbook editions distributed through iEN/Madrasati, with effective dates and the notification channel for new editions.
3. Please confirm which items inside textbooks are third-party (illustrations, literary excerpts, Qur'anic text handling rules) and are outside the Ministry's power to license.
4. Please confirm whether the Education and Training Evaluation Commission (ETEC) must separately license the national curriculum standards (separate packet sa-etec.md).
5. Please state any content-policy conditions (e.g. Islamic studies material) that the Ministry attaches to model use.

## Why no substitute exists

UAE MoE material, Qatar MoEHE material and any Gulf-wide licence do not confer rights for Saudi content. AIVO will not use Saudi material under any classroom/public-access reading of the portal terms.

## What AIVO commits to

- Immutable licence snapshot and retrieval digests recorded before any use (CC-11 cards); a changed instrument is a new evidence revision that re-opens review.
- No learner-, school- or district-specific weights; curriculum sync never implies training rights.
- Attribution as specified; revocation executed through the tombstone path (DATA_RIGHTS_PLAN §4).
- Language editions kept distinct; machine translation never presented as authoritative; Arabic originals treated as authoritative where the authority says so.
- Examination papers, marking schemes and personal data are never requested and never used.
