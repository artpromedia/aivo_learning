# P8 catalogue and authored-content gaps

Checked `packages/skill-graphs/data/catalogue.generated.json`. No skills or standards were added. Exemplars are synthetic scaffolds citing existing skills, not claims of complete curriculum coverage. Broad fallback mappings below are deliberate and require content-team review before instructional publication.

| Area | Missing specificity / bands | Existing broad anchor used | Owner |
| --- | --- | --- | --- |
| Making change | No denomination/change-specific skills, especially 6–8 | `life.skills.2.independence`, `life.skills.4.independence`, `cec.ls.6.ef.plan`, `cec.ls.il.budget.10` | Content team |
| Body regions | No body-parts identification skill for Pre-K–5 | `shape.k2.health.choose`, `nhes.s1.5` | Content team |
| Training and plate planning | No food-group plate constraints, rest-day or consecutive-hard-day skill | `nhes.s5.7`, `shape.pe.s3.9` | Health owner |
| Effort by feel, sleep and stress | No talk-test/sleep-specific skills for 6–8 | `nhes.s5.7`, `nhes.s3.11` | Health owner |
| Nutrition / mental-health literacy | No specific 9–12 literacy skills; general-source exemplar only | `nhes.s3.11` | Health owner |
| Sensitive health | Substance use, relationships and puberty are NOT authored; district policy and age/content review required | No sensitive exemplars | District / health owner |
| Time blocks and allocation | No dedicated learner-controlled time-block allocator; 6–8 money anchor is broad planning | `cec.ls.6.ef.time`, `cec.ls.6.ef.plan` | Content team |
| Safety and vocational scenarios | No dedicated online-safety/job-practice skill at every band | `life.skills.1.independence`, `casel.rdm.choices.5`, `cec.ls.6.community.navigate`, `cec.ls.emp.interview.11` | Content team |
| Music | Instrument families, chord/cadence, listening-form and high-school notation lack specific nodes | `ncas.music.k2.create.idea`, `ncas.music.pr4.3`, `ncas.music.cr3.7`, `ncas.music.9.create-perform-respond` | Music owner |
| Art | Color-wheel, perspective, provenance lack dedicated nodes | Creative-process/responding nodes in the exemplar definitions | Art owner |

The g912 routine exemplar cites the existing `ADULT` independent-living skill for the design's 18–21 transition option; register is g912, not an invented adult register. All 23 new schema families have at least one exemplar per declared band. Existing CAD-BEAT is not a new P8 schema; its frontend was enhanced in Steps 2–3 without inventing curriculum nodes.

## Coverage limits and content-owner actions

- 67 synthetic band exemplars cover the 23 declared schema/band combinations;
  they demonstrate contracts, not lesson completeness or published standards
  alignment. Skills remain the existing catalogue IDs; none were invented.
- A schema that can express personal/online safety, community access, job
  practice, recipes, transit or self-advocacy is not proof of authored lessons
  in each area. Content owner must review the broad anchors and supply approved,
  localized material before claiming those strands complete.
- Higher-band art/music use broad create/respond anchors. Lower-band art-history
  critique, lower-band harmony and blanket NCAS-process rows remain outside
  declared P8 exemplar bands; coverage records do not mark them built by analogy.
- Compass self-monitoring check-ins have no separate Compass exemplar/schema;
  generic time-plan monitoring is not evidence of full self-monitoring content.
  Untagged aggregate catalogue rows remain unchanged rather than inventing
  sub-domain tags or skill counts. See coverage-rows.md for exact changes.
- No calorie, portion, weight, body-measurement, camera-tracking, leaderboard
  or streak curriculum is introduced. Talk-test uses feelings, not numerical
  heart-rate data. Sensitive health content remains absent and requires
  district/health-owner review and trusted server policy.
- g912 transition tone may serve 18–21 learners; this is not a new adult
  register, a claim of vocational certification or an expanded skill catalogue.
- UI translations do not translate authored item labels, transcripts, source
  histories or synthetic prompts. Content owners still need culturally and
  linguistically reviewed items in each locale.
- Scorer registration, free-text screening and consent delivery are backend
  gaps (backend-notes.md), not excuses to mark nonexistent skills complete.
