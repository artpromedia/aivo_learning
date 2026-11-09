# Subject sub-domain taxonomy (P0, for owner approval)

Base: `4734b0db8` + `combined-lead.patch`. Skill-graph source: `packages/skill-graphs/data/catalogue.generated.json` (434 skills).
Rule applied: keep the owner's starter structure unless a framework clearly organises the area differently. Every change is listed under "Changes" for each subject. Framework codes are given only where they can be named precisely; everything else says "to confirm". No curriculum content has been invented.

Bands used everywhere in P0 docs: **Pre-K to 2**, **3 to 5**, **6 to 8**, **9 to 12** (see `band-model.md`). Pre-K is inside "Pre-K to 2"; none of the frameworks below (CCSS, NGSS) define Pre-K standards, so Pre-K codes are "to confirm (state early-learning standards)".

Skill counts per sub-domain and band are in `coverage-matrix.csv` (column `skill-graph skill count`).

## Math (Nova) — CCSS-M
| Band | Sub-domains | Codes |
|---|---|---|
| Pre-K to 5 | Counting and cardinality | K.CC (K only) |
| | Operations and algebraic thinking | K-5.OA |
| | Place value and base ten | K-5.NBT |
| | Fractions and decimals | 3-5.NF; decimals also 5.NBT.A |
| | Measurement and data (length, time, money, area, perimeter, volume, graphs) | K-5.MD |
| | Geometry | K-5.G |
| 6 to 8 | Ratios and proportional relationships | 6-7.RP |
| | The number system | 6-8.NS |
| | Expressions and equations | 6-8.EE |
| | Functions | 8.F |
| | Geometry | 6-8.G |
| | Statistics and probability | 6-8.SP |
| 9 to 12 | Algebra I | HSA, HSF, HSN (course split to confirm) |
| | Geometry | HSG (incl. HSG.CO proof) |
| | Algebra II | HSA, HSF, HSN (course split to confirm) |
| | Precalculus and trigonometry | HSF.TF; HSG.SRT.C (right-triangle trig) |
| | Statistics and probability | HSS.ID, HSS.IC, HSS.CP, HSS.MD |
| | **Calculus — DEFERRED (owner decision 1; not designed)** | to confirm |
| | **AP Statistics — DEFERRED (owner decision 1; not designed)** | to confirm (College Board course framework) |

Changes:
1. Counting and cardinality is a Kindergarten-only CCSS domain; it is scoped to Pre-K to 2 only (no 3 to 5 cell).
2. Fractions are a 3 to 5 domain (NF starts in grade 3); no Pre-K to 2 cell. CCSS 1.G.A.3/2.G.A.3 (partitioning shapes) stays under Geometry.
3. Functions is grade 8 only (8.F); 6 to 7 cells are not required.
4. CCSS-M organises high school by conceptual category (N, A, F, G, S, plus Modeling), not by course. The owner's course structure is kept (it matches the "traditional pathway" model courses in CCSS-M Appendix A), but each course row lists conceptual-category codes and the course split is marked "to confirm". In the matrix, Algebra I = HSA/HSF/HSN skills the catalogue places at grade 9; Algebra II = the same categories at grades 10-12.
5. Calculus and AP Statistics are listed as deferred (owner decision), not removed.
6. Modeling (a CCSS-M HS conceptual category) is not a separate sub-domain; it is treated as a cross-cutting practice inside every 9 to 12 row. Owner to confirm.

## Science (Spark) — NGSS
| Band | Sub-domains | Codes |
|---|---|---|
| Pre-K to 8 | Physical science (matter, forces and motion, energy, waves) | PS1, PS2, PS3, PS4 |
| | Life science (structures and processes, ecosystems, heredity, evolution) | LS1, LS2, LS3, LS4 |
| | Earth and space science (space systems, earth systems, human impact) | ESS1, ESS2, ESS3 |
| | Science practices | NGSS Science and Engineering Practices (Appendix F) |
| 9 to 12 | Biology | HS-LS1..LS4 |
| | Chemistry | HS-PS1 (+ HS-PS3 where energy in reactions, to confirm) |
| | Physics | HS-PS2, HS-PS3, HS-PS4 |
| | Earth and space science | HS-ESS1, HS-ESS2 |
| | Environmental science | HS-ESS3 (+ HS-LS2, to confirm) |

Changes:
1. NGSS high school is organised by disciplinary core idea, not by course. Course names are kept; each row maps to DCI codes. Biology/chemistry/physics course splits are "to confirm" against the district's course model.
2. Environmental science has no NGSS course; it is mapped to HS-ESS3 (Earth and Human Activity) with HS-LS2 as a candidate, "to confirm".
3. Engineering design (ETS1) appears inside NGSS science at every band. It is owned by Forge (Engineering) and cross-referenced here; the catalogue has 3 HS-ETS1 skills filed under `science` (`coverage-matrix.csv` row "Engineering in science (HS-ETS1)").

## Engineering (Forge) — NGSS ETS1 + topics
Sub-domains: defining problems (K-2-ETS1-1, 3-5-ETS1-1, MS-ETS1-1, HS-ETS1-1); developing solutions (K-2-ETS1-2, 3-5-ETS1-2, MS-ETS1-2, HS-ETS1-2); testing and optimizing (K-2-ETS1-3, 3-5-ETS1-3, MS-ETS1-3/4, HS-ETS1-3/4); structures; simple machines; circuits; systems.
Changes: none to structure. Structures, simple machines, circuits and systems are topic areas with no single framework code (the physics behind them sits in NGSS PS2/PS3); marked "to confirm". The catalogue has 0 skills tagged to these four topics.

## Reading (Sage) — CCSS-ELA
Print concepts (RF.K-1.1); phonological awareness (RF.K-1.2); phonics and word recognition (RF.K-5.3); fluency (RF.K-5.4); vocabulary (L.4-6); literature (RL); informational text (RI); argument and rhetoric, 9 to 12 (RI.9-12.6 / RI.9-12.8 — to confirm).
Changes:
1. Print concepts and phonological awareness are K-1 standards in CCSS: scoped to Pre-K to 2 only.
2. Phonics and word recognition and fluency end at grade 5 (RF is K-5): no 6 to 8 or 9 to 12 cells.
3. Added "Speaking and listening (SL)" as a catalogue-only row because the skill graph files SL skills under `reading` (e.g. `ccss.ela.7.sl.*`). Owner to decide whether SL belongs to Sage reading, Echo speech, or neither.

## Writing (Sage) — CCSS-ELA W and L
Handwriting and transcription; sentence construction (L.1 conventions); narrative (W.3); informative (W.2); opinion and argument (W.1); revision (W.4-5); research (W.7-9).
Changes:
1. Handwriting is not a CCSS-ELA standard (letter formation appears in L.K.1a / L.1.1a only): scoped Pre-K to 5, codes "to confirm" (state standards).
2. Revision is mapped to W.4-5 (production and distribution), which also covers planning and editing.
3. Some writing skills are filed under `reading` in the catalogue (`ccss.ela.k.w.1`, `ccss.ela.w.9-10.*`, `ccss.ela.w.11-12.*`); counts include them.

## Speech (Echo) — ASHA practice areas
Articulation and phonology; receptive language; expressive language; fluency; voice; pragmatics and social communication; AAC.
Changes: none. ASHA publishes practice portals, not learner standards; all codes "to confirm". Catalogue ids use `asha.*` prefixes but none map to voice.

## World languages (Lingua) — ACTFL World-Readiness Standards (5 Cs)
Interpretive listening; interpretive reading; interpersonal communication; presentational speaking; presentational writing; culture; scripts and writing systems.
Changes:
1. Added **"Connections, comparisons, communities"**: ACTFL has five goal areas (Communication, Cultures, Connections, Comparisons, Communities) and the catalogue already has `actfl.connections.*`, `actfl.nl.compare.*`, `actfl.communities.*`.
2. Interpretive listening and reading share one ACTFL mode (Interpretive); presentational speaking and writing share one (Presentational). Kept split (owner's structure) because the interaction patterns differ; catalogue skills do not distinguish them, so counts appear on the listening and speaking rows.
3. Scripts and writing systems is not an ACTFL goal area: kept as a topic, "to confirm".

## Social studies (Chrono) — C3 Framework
History (D2.His); civics (D2.Civ); economics (D2.Eco); inquiry and sources (D1 questions, D3 sources and evidence, D4 communicating conclusions).
Changes: added a cross-reference row "Geography within social studies (C3 D2.Geo)" because the catalogue files C3 geography skills under `social-studies`; teaching is owned by Atlas.

## Geography (Atlas) — National Geography Standards (NCGE, 18 standards in 6 essential elements)
Maps and spatial thinking (Std 1-3); places and regions (Std 4-6); physical systems (Std 7-8); human systems (Std 9-13); environment and society (Std 14-16).
Change: added **"Uses of geography" (Std 17-18)**, the sixth NCGE essential element; the catalogue has `ncge.std18`.

## Coding (Pixel) — CSTA K-12 CS Standards (2017)
Algorithms and programming (AP); computing systems (CS); networks and the internet (NI); data and analysis (DA); impacts of computing (IC), including AI literacy (AI literacy codes to confirm; not in CSTA 2017).
Changes: none.

## Social-emotional learning (Harmony) — CASEL 5
Self-awareness; self-management; social awareness; relationship skills; responsible decision-making. Changes: none.

## Executive function (Compass)
Planning; task initiation; working memory; time awareness; organization; self-monitoring; flexible thinking.
Changes: none. There is no national standards framework; catalogue ids `executive.function.<grade>` are one per grade and not tagged by sub-domain (matrix shows them on an "(all sub-domains, untagged)" row).

## Life skills (Compass)
Daily living; money; community access; safety; vocational skills; self-advocacy; digital life; transition (ages 18 to 21).
Changes: none. Catalogue ids use `cec.ls.*` (Council for Exceptional Children life-skills areas) and `life.skills.*`; framework citation "to confirm". The catalogue's `ADULT` grade band is counted under 9 to 12 in the matrix and is the natural home for transition.

## PE and health (Vigor) — SHAPE America PE standards + National Health Education Standards
Motor skills; movement concepts; fitness; personal and social responsibility (PE); nutrition; safety; mental and emotional health (health).
Changes: none. SHAPE America revised its PE standards in 2024 (numbering differs from the 2013 five-standard set); catalogue ids `shape.pe.s1..s4` follow a four-standard set. Which edition applies is "to confirm". NHES topics (nutrition, safety, mental health) are not standards themselves; NHES standards are skills (1-8).

## Music (Cadence) — National Core Arts Standards (Music)
Rhythm and meter; pitch and melody; harmony; dynamics and expression; notation; listening; composition.
Changes: none to structure. NCAS is organised by artistic process (Create, Perform, Respond, Connect: MU:Cr, MU:Pr, MU:Re, MU:Cn), not by musical element; the catalogue follows NCAS processes, so element-level counts are 0 and the subject total sits on an "(all, by NCAS process)" row. Mapping elements to processes is "to confirm".

## Art (Muse) — National Core Arts Standards (Visual Arts)
Elements and principles; media and making; color; composition; art history and culture; critique; portfolio.
Changes: none to structure; same NCAS process note as music (VA:Cr, VA:Pr, VA:Re, VA:Cn).

## Summary of changes
| # | Subject | Change | Why |
|---|---|---|---|
| 1 | Math | Counting and cardinality only Pre-K to 2 | CCSS K.CC is K-only |
| 2 | Math | Fractions only 3 to 5 | CCSS NF starts grade 3 |
| 3 | Math | Functions only grade 8 | CCSS 8.F |
| 4 | Math | HS course rows carry conceptual-category codes; course split to confirm | CCSS HS is by conceptual category |
| 5 | Math | Calculus, AP Statistics listed as deferred | Owner decision 1 |
| 6 | Math | Modeling treated as cross-cutting | CCSS HS Modeling category; owner to confirm |
| 7 | Science | HS course rows carry DCI codes | NGSS HS is by DCI |
| 8 | Science | Environmental science mapped to HS-ESS3 (to confirm) | No NGSS course |
| 9 | Reading | Print concepts, phonological awareness Pre-K to 2 only; phonics, fluency end at 5 | CCSS RF K-1 / K-5 |
| 10 | Reading | Added SL catalogue row (owner to place) | Catalogue files SL under reading |
| 11 | Writing | Handwriting scoped Pre-K to 5, codes to confirm | Not in CCSS |
| 12 | World languages | Added Connections, comparisons, communities | ACTFL 5 Cs; catalogue has them |
| 13 | Social studies | Cross-reference row for C3 geography | Catalogue files D2.Geo under social studies |
| 14 | Geography | Added Uses of geography | NCGE sixth essential element |
| 15 | Music, Art | Process (NCAS) row added beside element rows | NCAS is by process |
