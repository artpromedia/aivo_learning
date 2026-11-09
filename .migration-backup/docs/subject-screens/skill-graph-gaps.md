# Skill-graph gaps (framework areas with no skills)

Source: `packages/skill-graphs/data/catalogue.generated.json` — 434 skills (base `4734b0db8` + `combined-lead.patch`; no commits on `origin/main` since then touch `packages/skill-graphs`). Grade field: `gradeBand` (`PRE_K`, `K`, `1`..`12`, `ADULT`). Counts per sub-domain/band are in `coverage-matrix.csv`; this file lists the zero or near-zero areas, math, reading, writing and science first.

Totals by subject: math 64, reading 42, social studies 42, science 41, life skills 29, world languages 26, speech 25, SEL 21, music 21, writing 20, PE and health 20, coding 19, engineering 18, art 16, geography 16, executive function 14.
Math per grade: Pre-K 1, K 16, 1: 5, 2: 5, 3-8: 3 each, 9: 8, 10: 6, 11: 3, 12: 2. Science per grade: Pre-K 1, K 4, 1: 4, 2: 4, 3-8: 2 each, 9: 5, 10: 5, 11: 5, 12: 1.

## Deferred by owner decision (no skills, not designed)
- **Calculus** — deferred (owner decision 1). No skills; do not add yet.
- **AP Statistics** — deferred (owner decision 1). No skills; do not add yet.

## Math (CCSS-M) — areas with no skills
- Precalculus and trigonometry: no HSF.TF (trigonometric functions) and no HSG.SRT.C (right-triangle trigonometry) skills. **0 skills** for an in-scope 9 to 12 sub-domain.
- HS statistics and probability: only 2 skills (`hss.id.a.2`, `hss.ic.b.4`); **no HSS.CP (conditional probability) and no HSS.MD**.
- 6 to 8 statistics and probability: 1 skill (`6.sp.b.5`); **no 7.SP (probability models) and no 8.SP (bivariate data)**.
- 6 to 8 the number system: 1 skill (`7.ns.a.1`); no 6.NS fraction division, no 8.NS irrationals.
- 8.EE beyond `8.ee.b.5`: no exponents/roots (8.EE.A) or systems (8.EE.C).
- Geometry HS: 3 skills; HSG.CO has `hsg.co.b.7` only (no HSG.CO.C "prove theorems"), no HSG.C circles, no HSG.GPE.
- 3 to 5: no 4.G (lines, angles, symmetry classification beyond angle measure), no 5.MD.C volume, no 3.MD.A time/mass, no 4.NF.C / 5.NBT.A decimals, no money.
- K to 2: 2.MD money and time (2.MD.C) not present; 1.MD.B (time) only one skill.

## Science (NGSS) — areas with no skills
- Pre-K to 2 life science: **0** (no K-LS1, 1-LS1, 1-LS3, 2-LS2, 2-LS4).
- Pre-K to 2 earth and space: **0** (no K-ESS2, K-ESS3, 1-ESS1, 2-ESS1, 2-ESS2).
- 3 to 5: 2 per grade; no 3-LS2/3-LS3/3-LS4, no 3-ESS2/3-ESS3, no 4-PS4 (waves), no 4-LS1, no 4-ESS1/4-ESS3, no 5-LS1/5-LS2, no 5-PS2/5-PS3, no 5-ESS2/5-ESS3.
- 6 to 8: 2 per grade; **no MS-PS4 (waves)**, no MS-LS3 (heredity), no MS-LS4 (evolution), no MS-ESS2, no MS-ESS3 (human impact).
- 9 to 12: biology 5, chemistry 2 (`hs-ps1-1`, `hs-ps1-7`), physics 3, earth and space 2, environmental 1. No HS-PS1-2..6, no HS-LS2-1..8 beyond LS2-4, no HS-ESS1-2..6, no HS-ESS3-1..4/6.

## Engineering
- Structures, simple machines, circuits, systems: **0** tagged skills (topics, no framework code).

## Reading and writing (CCSS-ELA)
- RF.2/RF.3/RF.4 above grade 2: 0 (phonics and fluency for 3 to 5 have no skills).
- Vocabulary 6 to 8: 0.
- Argument and rhetoric 9 to 12: 0 skills tagged separately (RI.9-12.6/.8 to confirm).
- Writing narrative 3 to 12: 0. Research Pre-K to 5: 0. Handwriting 3 to 5: 0.
- Sentence construction 3 to 8: 0.

## Other subjects (sub-domain level)
- Speech: voice 0 at every band.
- World languages: scripts and writing systems 0; interpretive reading and presentational writing not distinguished from listening/speaking.
- Coding: computing systems, networks and data are thin (see matrix); AI literacy 0.
- Geography: see matrix; maps and spatial thinking is the best covered element.
- Executive function: catalogue is one generic skill per grade (`executive.function.<grade>`), no sub-domain tags.
- Life skills: safety 0, digital life 0.
- PE and health: nutrition and safety are not tagged; health skills are NHES standard-level.
- Music and art: NCAS-process tagged only; element-level sub-domains (rhythm, pitch, color, composition, etc.) have 0 tagged skills.

## Structural gaps
- Skill-graph `Subject` type in `packages/skill-graphs/src/types.ts` and the catalogue subject slugs differ (e.g. catalogue `social` = SEL, `life` = life skills); P9's coverage gate needs one subject key.
- No skill carries a sub-domain field; P9 coverage needs one (proposed: add `subDomain` matching `taxonomy.md`). This is outside the P1 ownership list (see `findings.md`).
