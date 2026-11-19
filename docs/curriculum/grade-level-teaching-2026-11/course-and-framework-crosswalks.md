# Secondary Course Placement & Framework Crosswalks (Pre-K–12)

> **Review Status**: `draft_pending_review` · **Machine-readable source**: [course-and-framework-crosswalks.json](./course-and-framework-crosswalks.json)
> **Jurisdiction Boundary**: Citations below use US illustrative calibration frameworks (CCSS, NGSS, CSTA, NCSS C3, NCAS, ACTFL, SHAPE America, CASEL, ASHA, MN ECIPS). They do not establish international equivalence or claim that every US state adopts identical standards. Always bind to the learner's assigned jurisdiction or district curriculum where available.

---

## 1. High School Mathematics (Traditional vs. Integrated + Electives)

High-school mathematics objectives cannot be assigned by chronological grade alone. Two learners in the same enrolled year frequently take different courses (for example, Grade 11 Algebra II vs. Precalculus vs. Calculus, or Grade 12 AP Statistics vs. Calculus vs. Quantitative Reasoning).

| Scope / Artifact | Skill ID(s) | Eligible Courses | Assignment Policy | Peer Isolation Rule |
| --- | --- | --- | --- | --- |
| `nova.linear-functions.v1` | `ccss-math.HSF.IF.B.4`, `HSF.LE.A.1`, `HSF.LE.A.2`, `HSF.LE.B.5` | Algebra I, Integrated Math I | `assigned_course_required` | Grade 9 peers in Geometry or Algebra II receive only their assigned course's objectives. |
| Grade 9 exemplar (`matrix:math:9`) | `ccss.math.hsf.le.a.1` | Algebra I, Integrated Math I | `assigned_course_required` | Source retrieval blocked (`HTTP 511`); local course scoping required. |
| Grade 10 exemplar (`matrix:math:10`) | `ccss.math.hsg.srt.b.5` | Geometry, Integrated Math II | `assigned_course_required` | Source retrieval blocked (`HTTP 511`); local course scoping required. |
| `nova.derivative-as-limit.v1` | `aivo.math.11.derivative-as-limit` | AP Calculus AB/BC, Honors Calculus, Calculus | `elective_when_assigned` | Never assigned by grade alone; preserves Algebra II / Precalculus / Integrated III pathways. |
| `nova.two-sample-inference.v1` | `aivo.math.12.two-sample-inference` | AP Statistics, Statistics | `elective_when_assigned` | Never assigned by grade alone; preserves Calculus / Precalculus / Quantitative Reasoning pathways. |

### Honest Status of CCSS-HS Appendix A (`source_retrieval_blocked`)
- **Affected rows**: 192 high-school mathematics work-order objectives referencing CCSS Appendix A (`thecorestandards.org`).
- **Observed block**: Upstream retrieval returns **HTTP 511** (anti-bot / network gate). Per repository security and access-control policy, this gate is **never bypassed**.
- **Required owner action**: Math curriculum owner retrieves official Appendix A text through sanctioned institutional channels, attaches SHA-256 provenance, and resolves the 192 blocked source pins.

---

## 2. High School Science & Cross-Grade Bridge Isolation

- **Course pathways**: Physics (`ngss.hs-ps2-1`, `ngss.hs-ps3-1`, `ngss.hs-ps4-1`), Chemistry (`ngss.hs-ps1-*`), Biology (`ngss.hs-ls*`), and Earth & Space Science (`ngss.hs-ess3-6`) follow school-assigned course sequencing rather than assuming one universal order across Grades 9–12.
- **Cross-grade bridge isolation (Grade 7 Spark Ecosystems)**:
  - Grade 7 target: `aivo.sci.g7.ecosystems-matter-energy` (NGSS MS-LS2-3).
  - Grade 5 prerequisite bridge: `ngss.5-PS1-1` (particle model of matter, delivered in middle-school field-science register).
  - **Evidentiary rule**: Passing `ngss.5-PS1-1` credits ONLY `ngss.5-PS1-1`; selected-response checks (`ec4`–`ec6`, `ec-fresh-1`, `ec-delayed-1`) support narrower component claims; claiming full MS-LS2-3 requires scoring the bounded pond model construction (`ec-model-pond-transfer`) via canvas, keyboard relationship editor, or AAC structured statement builder against human-reviewed `ecosystem_model_rubric_v1`.

---

## 3. High School Arts & Music (NCAS Proficiency Tiers)

- **Authority**: National Core Arts Standards (NCAS) and Model Cornerstone Assessments.
- **Course placement**: Grades 9–12 Art (Muse) and Music (Cadence) require course assignment into **HS Proficient**, **HS Accomplished**, or **HS Advanced** across discipline strands (Visual Arts 2D/3D/Media; Music Theory/Composition/Ensemble).
- **Construct & access rules**: Visual arts requires portfolio/artifact creation + critique revision rather than MCQ substitution; Music requires perceivable visual/tactile timing or notation cues whenever auditory perception itself is not the targeted construct (while explicitly flagging ear-training items such as Grade 6 `aivo.music.6.hear-basic-intervals` where notation changes the auditory construct).

---

## 4. World Languages (ACTFL Proficiency Decoupled from Age/Grade)

- **Authority**: ACTFL Proficiency Guidelines & NCSSFL-ACTFL Can-Do Statements.
- **Age decoupling**: Proficiency (`Pre-Novice` → `Novice Low` → `Novice Mid` → `Novice High` → `Intermediate Low` → `Intermediate Mid` → `Intermediate High`) is driven by instructional exposure and demonstrated communicative performance—never chronological grade.
- **Communicative modes**: Every unit explicitly names target language (Spanish `es` illustrative exemplars in the 224 matrix, transferable to each learner's assigned language), ACTFL level, and mode (`Interpretive`, `Interpersonal`, `Presentational`).
- **Qualified-speaker gate**: No target-language prompt, answer key, cultural note, or dialectal/orthographic variant leaves `draft_pending_review` without approval from a qualified target-language educator/speaker.

---

## 5. Coding — CSTA 2017 ↔ 2026 Crosswalk & Grade 7 Placement Proposal

- **Versioned crosswalk requirement**: Attested repository skill graphs (`packages/skill-graphs`) currently reference **CSTA 2017** IDs (`1A`, `1B`, `2`, `3A`, `3B`). Because **CSTA PK–12 Standards (2026)** is now the current edition, repository claims must NOT be silently relabeled as CSTA 2026 until the CS curriculum specialist approves a versioned 2017 ↔ 2026 crosswalk.
- **Grade 7 Coding Placement Proposal (`coding:7`)**:
  - **Current attested state**: `csta.2-ap-13.decomposition` ("Divide a program by responsibility") sits on Grade 6 inside the attested `6–8` band graph; Grade 7 currently has **0** exact-grade coding anchors in the work order.
  - **Proposal (non-mutating)**: Propose `csta.2-ap-13.decomposition` as the Grade 7 modular-decomposition progression bridging Grade 6 hardware-software sensing (`csta.2-cs-02`) and Grade 8 systematic boundary-case debugging (`csta.2-ap-17`).
  - **Safety boundary**: Attested files in `packages/skill-graphs` are **not mutated** by this proposal; promotion requires CS curriculum-owner sign-off alongside the CSTA 2017 ↔ 2026 crosswalk.

---

## 6. Pre-K Early Childhood — MN ECIPS (2028) & `aivo_local_precursor` Mappings

- **Authority**: Minnesota Early Childhood Indicators of Progress ([MN ECIPS](https://dcyf.mn.gov/ecips/about-early-childhood-indicators-progress)).
- **Edition & timeline**: Early-adoption revision available now; full Minnesota implementation scheduled for **2028**.
- **Strict non-assessment boundary**: MN ECIPS guides play-based curriculum and adult observation ONLY. It is **not** a scored assessment instrument. Every Pre-K cell records adult observations on the 4-state ladder (`independent`, `prompted`, `partner_assisted`, `not_observed`) with zero timed quizzes, zero numeric grade placements, and zero failure labels for declined or unobserved play.
- **`aivo_local_precursor` list (5 subjects without direct preschool disciplinary analogues)**:
  1. **Coding** (`aivo.coding.prek.handle-device-gently`) — shared-device care and sequential routine handling.
  2. **Engineering** (`aivo.engineering.prek.stack-five-tower`) — exploratory block stability play.
  3. **Geography** (`aivo.geography.prek.sort-weather-pictures`) — everyday weather-picture sorting.
  4. **Social Studies** (`aivo.social-studies.prek.token-for-item`) — pretend-shop symbolic token exchange.
  5. **World Languages** (`aivo.world-languages.prek.orient-to-target-song`) — pre-novice movement/attention to a familiar target-language song or rhyme.
