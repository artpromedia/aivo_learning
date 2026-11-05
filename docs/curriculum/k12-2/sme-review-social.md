# SME review sheet — social (SEL) (K12-2 Wave 1)

**Universe subject: `social`** — the SEL universe (`data/k12-universe/social.json`);
catalogue skills carry subject `sel`. **Everything on this sheet is DRAFT.**
Provenance: `ai_drafted`. Reviewer: `null` (no skill, evidence statement or
universe mapping here has been reviewed, approved or signed by anyone).
Authored per `docs/curriculum/k12-2/CONVENTIONS.md`; the mechanical work
order is `docs/curriculum/k12-2/manifest-social.json`.

All 135 K-8 entries are `aivoScope` (CASEL defines competencies, not
per-grade coded standards), so every row was either joined to an existing
seed skill **by meaning** (manifest `candidates` were suggestions only) or
got a new skill with an Aivo-native id `aivo.sel.<grade>.<slug>` and
**empty `frameworkRefs`** — no CASEL code is ever invented. All evidence is
observable and behavioral, AAC/low-verbal compatible at every grade (point,
select, show, sign alongside say/write), with no timed pressure, no
required disclosure of personal trauma, and synthetic, neutral scenarios.

Sections are appended per slice.

## Grades K-2

Scope: the 45 social universe entries with grade K, 1 or 2. 9 existing
skills completed by meaning (annotation fields only) covering 10 entries;
35 new draft skills in the expansion graph `k12w1-sel-k-8`
(`packages/skill-graphs/src/seeds/k12w1-sel-k-8.ts`).

### Adoption decisions (join-by-meaning; candidates were suggestions only)

| entry | existing skill | decision | reason |
|---|---|---|---|
| `u.social.aivo.relationship-skills.k.follow-turn-cards` | `casel.k2.relationship.share` | adopt | Skill's own description IS "take turns and share with a partner during play"; turn-order cards are the visual-support enactment. |
| `u.social.aivo.relationship-skills.k.share-with-timer` | `casel.k2.relationship.share` | adopt (same skill) | Sharing/trading materials is the other half of the same description; one lesson honestly teaches both entries. |
| `u.social.aivo.responsible-decision-making.k.sort-safe-not-safe` | `casel.k2.decision.safe` | adopt | Recognizing safe vs not-safe is the recognition core of "pick a choice that is safe and kind"; showing the card to an adult is the safe choice. |
| `u.social.aivo.self-awareness.k.five-feeling-checkin` | `casel.k2.self_awareness.feelings` | adopt | "Name how I feel using words or pictures" is exactly the five-symbol check-in, by meaning (not a token candidate for this row). |
| `u.social.aivo.self-management.k.pick-from-calm-menu` | `casel.k2.self_management.calm` | adopt | Picking a calming step from a visual menu is the skill's described behavior (pick a strategy when feelings are big). |
| `u.social.aivo.social-awareness.k.match-classmate-feeling` | `casel.k2.social_awareness.perspective` | adopt | "Look at a face and tell how a friend feels" is the circle-time matching game. |
| `u.social.aivo.self-awareness.1.body-outline-feelings` | `casel.g1.self_awareness.body_clues` | adopt | Skill already teaches noticing body clues and matching them to feeling words; the body outline is the recording format. |
| `u.social.aivo.self-management.1.three-step-calming` | `casel.g1.self_management.calm_choice` | adopt | Notice-breathe-choose is the enactment of "choose a strategy that fits the moment" when a feeling gets big. |
| `u.social.aivo.relationship-skills.2.dispute-script` | `casel.g2.relationship.kind_words` | adopt | "Use kind, clear words to work out a small problem with a classmate" is the dispute script's substance. |
| `u.social.aivo.responsible-decision-making.2.stop-think-choose` | `casel.g2.decision.stop_think` | adopt | Skill description IS stop, think what happens next, choose — the visual-card routine. |
| all other K-2 rows (35) | (various candidates) | new skill | Candidates were token overlaps only (e.g. `casel.g1.social_awareness.friend_feelings` suggested for decision-making rows); none honestly teaches the descriptor. |

### Skills completed in existing graphs — annotation fields only

No id, title, description, frameworkRefs or prerequisites were changed.
`EP` = `entryPoint: true`. Evidence statements abbreviated.

| skill id | universe entries | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|
| `casel.k2.self_awareness.feelings` | `…self-awareness.k.five-feeling-checkin` | K | self-awareness | (none, EP) | five-symbol check-in choice; matches feeling word to own face | strand opener |
| `casel.k2.self_management.calm` | `…self-management.k.pick-from-calm-menu` | K | self-management | k2 feelings | picks calming step from visual menu with reminder; matches calm cards to moments | |
| `casel.k2.social_awareness.perspective` | `…social-awareness.k.match-classmate-feeling` | K | social-awareness | k2 feelings | matches feeling card to classmate's real face/body; picks feeling for acted scene | |
| `casel.k2.relationship.share` | `…relationship-skills.k.follow-turn-cards`, `…k.share-with-timer` | K | relationship-skills | k2 perspective | follows visual turn-order cards; shares/trades with sand timer | covers two entries (one lesson: take turns AND share) |
| `casel.k2.decision.safe` | `…responsible-decision-making.k.sort-safe-not-safe` | K | responsible-decision-making | k2 calm, k2 share | sorts safe/not-safe cards; takes not-safe card to adult | |
| `casel.g1.self_awareness.body_clues` | `…self-awareness.1.body-outline-feelings` | 1 | self-awareness | (none, EP) | marks body outline where feeling shows; matches body clue to feeling word | graph_local_entry_point (true prereq `casel.k2.self_awareness.feelings` in `casel-sel-k2`) |
| `casel.g1.self_management.calm_choice` | `…self-management.1.three-step-calming` | 1 | self-management | g1 body_clues | follows notice-breathe-choose visual, all three steps; names chosen strategy | |
| `casel.g2.relationship.kind_words` | `…relationship-skills.2.dispute-script` | 2 | relationship-skills | g1 calm_choice, g1 friend_feelings | runs script: state problem, hear other side, pick fix together; stays with calm words/symbols | |
| `casel.g2.decision.stop_think` | `…responsible-decision-making.2.stop-think-choose` | 2 | responsible-decision-making | g1 calm_choice | runs stop-think-choose from visual card; predicts outcome before picking | |

### New draft skills — expansion graph `k12w1-sel-k-8` (status draft, v0.1.0)

Universe entry ids abbreviated to `<subDomain>.<grade>.<slug>`; all are
`u.social.aivo.…`. All frameworkRefs are empty (aivoScope).

| skill id | universe entry | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|
| `aivo.sel.k.ask-to-join-play` | relationship-skills.k.ask-to-join-play | K | relationship-skills | (none, EP) | asks to join via speech/sign/AAC/prop, waits for answer; picks fitting asking move | strand opener |
| `aivo.sel.k.pick-a-pictured-fix` | responsible-decision-making.k.pick-a-pictured-fix | K | responsible-decision-making | (none, EP) | points to one of two fix cards and tries it; matches fix card to new problem | strand opener |
| `aivo.sel.k.stay-with-choice` | responsible-decision-making.k.stay-with-choice | K | responsible-decision-making | (none, EP) | stays with chosen center until visual timer ends; shows choice mid-session | strand opener |
| `aivo.sel.k.show-likes-dislikes` | self-awareness.k.show-likes-dislikes | K | self-awareness | (none, EP) | sorts activity cards under thumbs-up/down; picks liked activity at free choice | strand opener |
| `aivo.sel.k.sort-situation-feelings` | self-awareness.k.sort-situation-feelings | K | self-awareness | (none, EP) | places situation cards under matching feeling face; picks feeling for acted situation | graph_local_entry_point (true prereq `casel.k2.self_awareness.feelings`) |
| `aivo.sel.k.ask-break-with-card` | self-management.k.ask-break-with-card | K | self-management | (none, EP) | hands break card/presses symbol before walking away; returns after break | graph_local_entry_point (true prereq `casel.k2.self_management.calm`) |
| `aivo.sel.k.switch-on-signal` | self-management.k.switch-on-signal | K | self-management | (none, EP) | stops at clean-up signal, puts materials away in visual-timer window; moves on with ≤1 reminder | strand opener |
| `aivo.sel.k.choose-helping-action` | social-awareness.k.choose-helping-action | K | social-awareness | (none, EP) | selects fitting helping-action card for pictured child; acts out chosen help | graph_local_entry_point (true prereq `casel.k2.social_awareness.perspective`) |
| `aivo.sel.k.same-different-sort` | social-awareness.k.same-different-sort | K | social-awareness | k.show-likes-dislikes | sorts partners' like cards into same/different; names one shared and one different like | |
| `aivo.sel.1.invite-lone-peer` | relationship-skills.1.invite-lone-peer | 1 | relationship-skills | k.ask-to-join-play | notices lone child, invites with words/gesture/symbol; selects inviting move | |
| `aivo.sel.1.split-partner-task` | relationship-skills.1.split-partner-task | 1 | relationship-skills | (none, EP) | assigns steps on two-step task card, does own step; both partners did ≥1 step | graph_local_entry_point (true prereq `casel.k2.relationship.share`) |
| `aivo.sel.1.words-not-grabbing` | relationship-skills.1.words-not-grabbing | 1 | relationship-skills | k.ask-to-join-play | says/signs/presses 'stop'/'my turn' instead of grabbing; picks fitting word/symbol per conflict | |
| `aivo.sel.1.explain-class-rule` | responsible-decision-making.1.explain-class-rule | 1 | responsible-decision-making | (none, EP) | tells what could go wrong without the rule; sorts rules under safe/fair labels | graph_local_entry_point (true prereq `casel.k2.decision.safe`) |
| `aivo.sel.1.name-problem-first` | responsible-decision-making.1.name-problem-first | 1 | responsible-decision-making | k.pick-a-pictured-fix | states/points to problem before fix options; sorts problem vs fix cards | |
| `aivo.sel.1.predict-two-outcomes` | responsible-decision-making.1.predict-two-outcomes | 1 | responsible-decision-making | 1.name-problem-first | shows next-step outcome for each of two story choices; matches outcome picture to choice | |
| `aivo.sel.1.choose-strength-card` | self-awareness.1.choose-strength-card | 1 | self-awareness | k.show-likes-dislikes | picks fitting strength card, shows one example; points to work sample showing it | |
| `aivo.sel.1.wider-feeling-words` | self-awareness.1.wider-feeling-words | 1 | self-awareness | (none, EP) | selects exact feeling word at check-in (frustrated, worried, proud, calm); matches new words to scenarios | graph_local_entry_point (true prereq `casel.k2.self_awareness.feelings`) |
| `aivo.sel.1.daily-goal-card` | self-management.1.daily-goal-card | 1 | self-management | k.stay-with-choice | picks goal from picture/word menu; marks done/not-done at day's end | |
| `aivo.sel.1.ten-minute-work-block` | self-management.1.ten-minute-work-block | 1 | self-management | k.ask-break-with-card, k.switch-on-signal | stays with task through visual-timer block with one planned movement break; takes break at agreed point | duration is sustained-engagement target with supports, NOT speed pressure (see flags) |
| `aivo.sel.1.decode-common-gestures` | social-awareness.1.decode-common-gestures | 1 | social-awareness | (none, EP) | matches gesture pictures/clips to meanings; responds to partner's gesture in role-play | graph_local_entry_point (true prereq `casel.k2.social_awareness.perspective`) |
| `aivo.sel.1.predict-character-feeling` | social-awareness.1.predict-character-feeling | 1 | social-awareness | k.sort-situation-feelings | predicts character's feeling before page turn; points to supporting story clue | |
| `aivo.sel.1.spot-peer-wants` | social-awareness.1.spot-peer-wants | 1 | social-awareness | k.choose-helping-action | offers fitting help after watching peer reach/search/wait; matches actions to wants | |
| `aivo.sel.2.carry-group-role` | relationship-skills.2.carry-group-role | 2 | relationship-skills | 1.split-partner-task | carries assigned role through whole game with role card; names what each role does | |
| `aivo.sel.2.specific-compliment` | relationship-skills.2.specific-compliment | 2 | relationship-skills | 1.invite-lone-peer | gives compliment naming the specific action (speech/writing/symbol strip); sorts specific vs general | |
| `aivo.sel.2.accident-or-on-purpose` | responsible-decision-making.2.accident-or-on-purpose | 2 | responsible-decision-making | 1.name-problem-first | sorts scenarios into accident/on-purpose; picks fair response per pile | |
| `aivo.sel.2.size-the-problem` | responsible-decision-making.2.size-the-problem | 2 | responsible-decision-making | 1.name-problem-first | places problems on small-medium-big scale; marks handle-alone vs adult-help | |
| `aivo.sel.2.feeling-when-frame` | self-awareness.2.feeling-when-frame | 2 | self-awareness | 1.wider-feeling-words | completes 'I felt ___ when ___' about neutral school moment (speech/writing/symbols) | evidence uses neutral moments; no personal-trauma disclosure required |
| `aivo.sel.2.rate-feeling-size` | self-awareness.2.rate-feeling-size | 2 | self-awareness | 1.wider-feeling-words | marks small/medium/big on feelings scale at check-ins; rates pictured scenarios | |
| `aivo.sel.2.strengths-chart` | self-awareness.2.strengths-chart | 2 | self-awareness | 1.choose-strength-card | fills chart: two strengths + one still-learning (write/draw/place cards); gives example | |
| `aivo.sel.2.match-strategy-to-size` | self-management.2.match-strategy-to-size | 2 | self-management | 2.rate-feeling-size | selects strategy card fitting rated feeling size; matches strategies to thermometer levels | cross-competency prereq (SA rating feeds SM matching) |
| `aivo.sel.2.return-after-break` | self-management.2.return-after-break | 2 | self-management | 1.ten-minute-work-block | returns to same task after planned break with ≤1 reminder; shows break plan first | |
| `aivo.sel.2.week-goal-steps` | self-management.2.week-goal-steps | 2 | self-management | 1.daily-goal-card | splits week goal into 2-3 charted steps; ticks steps off across the week | |
| `aivo.sel.2.match-helpers-problems` | social-awareness.2.match-helpers-problems | 2 | social-awareness | 2.size-the-problem | matches helper cards (nurse, counselor, teacher, office) to problem kinds; names adult to go to first | cross-competency prereq (problem sizing feeds helper choice) |
| `aivo.sel.2.retell-other-view` | social-awareness.2.retell-other-view | 2 | social-awareness | 1.predict-character-feeling | retells playground disagreement from other child's side; selects what other child wanted | |
| `aivo.sel.2.same-event-different-feelings` | social-awareness.2.same-event-different-feelings | 2 | social-awareness | 1.predict-character-feeling | places different feeling faces for two characters at one event; names one reason for the difference | |
