# Cross-domain relations — AI pre-review (2026-11-09)

> **This is not a review.** It is an engineering/AI read of the three
> proposed relations against the review checklist, written to make the
> qualified human review faster. Nothing here is recorded in
> `learning_content_reviews`, no reviewer identity is claimed, and no
> relation's status changed: all three remain `proposed` and are **not
> served** to any learner. Only the reviews recorded by the qualified people
> named in each item's sign-off groups (through
> `POST /api/learning/content-reviews`, against the digest of the version
> below) can make a relation servable. An LLM judgement alone is
> insufficient by design.

Scope: `packages/pedagogy/src/cross-domain/catalogue.ts`, relation
version **2** (this pre-review's amendments are already applied in v2; the
v1 rows were never reviewed, so no review is invalidated). The packet the
reviewers sign is `docs/learning-experience/content-review-packet.md`
(items 17–19). Required groups per relation: a certified teacher or
curriculum specialist registered for the **source** subject, the same for
the **target** subject, and a special-education / accessibility specialist —
three distinct people.

## How to read the verdicts

| Verdict | Meaning |
|---|---|
| Ready for human review | No blocking issue found; the reviewer still decides. |
| Ready with open questions | Ready, but a named question needs the subject reviewer's judgement. |
| Changes recommended | Amended in v2 as described; the reviewer should confirm the amendment or request changes. |

## Cross-cutting finding (applied to all three)

**The trigger wording promised more than the runtime checks.** v1 said, for
example, that MATH-001 applies on "observed trouble interpreting task
wording while a language-reduced check suggests relevant equal-group
knowledge". The planner (`planCrossDomainSupport`) does not observe that: it
offers a reviewed bridge whenever cross-domain support is permitted for the
learner (consent recorded, nothing declined), the source evidence is fresh,
not mixed and meets `sourceRequirement` (≥2 independent correct within 90
days), and each support passes the target-construct check. The `exclusions`
are likewise prose — only the construct check enforces part of them.

*Amendment (v2):* each `triggerEvidence` now starts with the checked runtime
gate and labels the rest "Intended, not machine-checked". Reviewers should
approve knowing a bridge may be shown to a learner who did not need it; the
cost is one extra short, unscored teach step before the target lesson's own
guided work — the target items, keys and scoring do not change.

*Open (engineering, not blocking review):* a machine-checked trigger (e.g.
target attempts showing a language-classified error) would narrow delivery;
it is not built.

---

## XD-ELA-SCI-002 — reading `ccss.ela.3.ri.1` → science `aivo.science.3.claim-because-evidence` (reasoning strategy)

**Verdict: ready for human review.**

| Checklist item | Finding |
|---|---|
| Relation is real at this grade band | Strong. RI.1's evidence statements ("points to … the exact supporting sentence"; "rejects an answer the text does not support") and the science skill's ("picks, from a data table, the row … that best supports a given claim") are the same routine applied to a different kind of evidence. Not a surface similarity. |
| Kind is right | `reasoning_strategy` fits: it is a procedure offered as a candidate support, not a dependency. Not presented as a prerequisite; `blocking: false`. |
| Target construct intact | Permitted change keeps observations fixed; supports (`visual_supports`, `aac`, `graphic_organizer`) change how the table is perceived or answered, not which row is right. The exclusion "support would signal the correct observation row" is the right guard — the science reviewer should confirm no highlight is applied to the target item's rows (the bridge tool's table is separate content). |
| Fresh target check | Yes: "a different investigation … with a plausible mismatching observation present", scored by the science skill's own evidence. |
| Forbidden inference | Correct and explicit. |
| Bridge copy (v2, draft) | "Point to the proof in the data" — four short lines, no difficulty or diagnosis named, accurate in both subjects. |
| Try-it tool (v2, draft) | `observation_table`, ice cubes on plastic/metal/wood plates, minutes until melted; model answer: the metal row (8 min). Deliberately a different investigation from the science bank's own claim items (beans/light, water dishes, toy cars, cooling cups). The explanation treats "fastest" as a comparison: the other rows are what the metal row is compared with, not irrelevant. |

Questions for the human reviewers: is "melted the fastest" (least minutes)
an appropriate one-step inference for grade 3, or should the claim be
worded "took the least time to melt"? (Science reviewer.)

---

## XD-ELA-MATH-001 — reading `ccss.ela.3.ri.1` → math `ccss.math.3.oa.a.3` (reasoning strategy)

**Verdict: ready with open questions.**

| Checklist item | Finding |
|---|---|
| Relation is real at this grade band | Plausible. Locating what a question asks is a genuine reading routine; in grade-3 word problems, separating the asked quantity from the givens is a recognised first step. The relation is weaker than SCI-002: RI.1 is about answering from text evidence, not about problem structure. The math reviewer should judge whether the strategy is a help for OA.A.3 or mostly a reading-access support. |
| Kind is right | `reasoning_strategy`, not a prerequisite. Correct. |
| Target construct intact | Permitted change keeps "every quantity and the unknown". The real risk is the bridge leaking the operation (OA.A.3's second evidence statement is choosing multiplication or division). |
| Fresh target check | Yes; operation choice scored separately. |
| Forbidden inference | Correct, including "reading difficulty never blocks accessible math". |
| Bridge copy (v2, draft) | "Find what the question asks" — names no operation; ends with "You choose how to solve it after that." |
| Try-it tool (v2, draft) | `given_unknown_sorter`: "Maya has 4 flower pots." (know) / "The pots are painted blue." (not needed) / "She plants 6 seeds in each pot." (know) / "How many seeds does Maya plant?" (asked). No operation word, no product, no equation anywhere in the bridge (pinned by a unit test). Context (pots/seeds) avoids the bank's own OA.A.3 stories (hooks, cards, tiles, carts, drums). |

Questions for the human reviewers: (math) does sorting a story that is
already an equal-groups story pre-structure the target task too much, i.e.
should the sorter story be a different multiplicative structure than the
target lesson's items? (access) is "not needed" the right label for AAC
users, or should it read "extra"?

---

## XD-ELA-SCI-001 — reading `ccss.ela.3.l.4a` → science `aivo.science.3.frame-testable-question`

**Verdict: changes recommended — re-scoped in v2 from `reasoning_strategy` to `vocabulary_relation`.**

| Checklist item | Finding |
|---|---|
| Relation is real at this grade band | As a *strategy* transfer, weak: L.4a's routine (use sentence context to find a word's meaning) does not carry over to framing a testable question (naming one changeable factor and one observable result). What does carry over is narrower: the science meanings of "change" (the one thing deliberately made different) and "observe/check" (the result seen or measured), which a learner can find from context. That is a vocabulary relation. |
| Kind is right | v1 `reasoning_strategy` overstated it. v2 `vocabulary_relation` (planner action `vocabulary_bridge`). Still not a prerequisite; `blocking: false`. |
| Target construct intact | The exclusion "the finished testable question would be supplied by the support" stays. Open question below about whether the bridge teaches the target concept itself. |
| Fresh target check | Unchanged and correct: a new wondering, name one changeable factor and one observable result, then judge another question's testability. |
| Forbidden inference | Correct: no inquiry mastery from vocabulary success. |
| Bridge copy (v2, draft) | "What \"change\" means in a science test" — defines change/observe in plain words. |
| Try-it tool (v2, draft) | `evidence_highlighter`: Kai's class drops two balls (full vs half-full of air) and measures the bounce; the learner taps the sentence that shows what is changed. The explanation also names what is observed and what is kept the same. Context avoids the bank's own testable-question items (paper falling, drying cloths, rafts, slopes, plants, boats). |

Questions for the human reviewers: (science) the bridge models identifying
the changed and observed variables in a different scenario — is that a
vocabulary bridge, or is it teaching the target concept itself (in which
case it belongs in the science lesson's own teach steps, and this relation
should be retired rather than approved)? (reading) is L.4a the right source
skill, given the words are taught by definition here rather than inferred
from a multiple-meaning context?

---

## What the human reviewers do next

1. An operator registers each reviewer (`POST /api/learning/content-reviewers`,
   with `contactEmail` if their id is not an address) and assigns the three
   groups per relation from the queue (`GET /api/learning/content-reviews/queue?kind=cross_domain_relation`).
   Assigned reviewers are emailed (lease assigned, lease due in 48 h);
   repeatedly expiring leases escalate to `CONTENT_REVIEW_ESCALATION_EMAIL`.
2. Each reviewer reads the packet item (relation, bridge copy and try-it
   tool with its model answer) and records approve or changes requested,
   against the v2 digest.
3. A relation becomes servable only when all three groups approved the same
   digest; any edit to the relation (copy or tool included) produces a new
   digest and needs fresh reviews. Reviews expire after 365 days.
4. Even then, delivery stays behind `AIVO_FEATURE_CROSS_DOMAIN_SUPPORT`
   (default on since 2026-11-09; per-tenant opt-out and a kill switch) and
   per-learner consent.
