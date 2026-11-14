# K lesson sources (K12-6)

One file per universe subject, `scripts/curriculum/k-lessons/<subject>.mjs` (or several
parts in `scripts/curriculum/k-lessons/<subject>/*.mjs`, merged in file-name order). Each
file exports `lessons`: an object keyed by the **catalogue skill id** (lower-case, as listed in
the subject's brief) whose value is one authored kindergarten lesson for that skill.
`node scripts/curriculum/k12-6-k-lesson-packs.mjs` turns every lesson into eight planner
activities (instruction → guided → independent → match → formative check → reteach → transfer →
summative) at all five functioning levels inside `<subject>-k-lessons-fall-2026`.

Validate a file while authoring:

```bash
node scripts/curriculum/k12-6-k-lesson-packs.mjs --validate-source <subject>
```

## The lesson shape

```js
export const lessons = {
  "aivo.engineering.k.copy-structure-model": {
    // The real kit on the table, a short noun phrase (used in the facilitator scripts).
    materials: "four wooden blocks and the arch picture card",
    // INSTRUCTION. 3–5 sentences the adult/device says to TEACH the skill with one concrete
    // worked example. Learner-facing voice ("Look at the card..."). Names the thing to do and
    // what a right answer looks like. Never asks a question the child must answer here.
    teach: "...",
    // GUIDED PRACTICE (easier form, adult alongside). A task + 3 answer choices + the index of
    // the correct one + the one hint the adult may give.
    guided: { prompt: "...", choices: ["...", "...", "..."], correct: 0, hint: "..." },
    // INDEPENDENT PRACTICE (on level). New instance of the task, no hint in the prompt.
    practice: { prompt: "...", choices: ["...", "...", "..."], correct: 1 },
    // MATCH (independent). 3–4 pairs the child matches; left = item, right = where it goes /
    // what it means. Every pair is a correct match (the renderer shuffles the right side).
    sort: { prompt: "...", pairs: [["...", "..."], ["...", "..."], ["...", "..."]] },
    // FORMATIVE CHECK (on level, a third new instance). Decides reteach vs transfer.
    check: { prompt: "...", choices: ["...", "...", "..."], correct: 2 },
    // RETEACH. 3–5 sentences: a slower, more concrete path to the SAME skill (a different
    // way in — hands first, one piece at a time, a comparison, a rhyme), ending with the
    // child trying one step.
    reteach: "...",
    // TRANSFER (harder or a new setting). `setting` is 2–5 words naming where (used in the
    // title); the task moves the skill to new objects, a new place or a bigger set.
    transfer: { setting: "at the sand table", prompt: "...", choices: ["...", "...", "..."], correct: 0 },
    // SUMMATIVE. One keyed check plus the rubric the adult scores: `what` completes
    // "Whether the learner ..."; notYet / partly / yes are what the adult SEES.
    show: {
      prompt: "...", choices: ["...", "...", "..."], correct: 0,
      rubric: { what: "...", notYet: "...", partly: "...", yes: "..." },
    },
  },
};
```

## Rules the validator enforces (and the reviewer expects)

- **Skill-specific.** Every prompt is written for THIS skill's evidence statements, with real
  objects, places and words a kindergartener knows. No two skills may share a `teach`,
  `reteach` or task prompt; near-identical prompts across skills are template clones and are
  rejected.
- **Read aloud, never read by the child.** Prompts are what the adult or device says; the child
  answers by tapping, pointing, matching or one word. No task requires reading or writing.
- **Keyed.** `choices` has 3 entries (2–4 allowed), all different, exactly one correct
  (`correct` is its index). Distractors are plausible, not silly. `sort.pairs` has 3–4 pairs
  with distinct lefts; two lefts may share a right-hand answer (a category), but the rights must
  name at least two different answers.
- **Distractors belong to their prompt.** No two keyed tasks anywhere in the subject may share the
  same set of wrong answers (the content-pack validator rejects identical distractor sets as
  template clones); write wrong answers that fit each task's own scenario.
- **Independent tasks elicit the answer.** The prompt of `practice`, `transfer` and `show` must not
  print a sentence-length correct choice (three words or more) word for word.
- **Every prompt is its own.** Within a lesson no two activities may share a prompt (the guided task
  and the practice task must be different scenarios, not the same sentence).
- **No speed.** Never "as fast as you can", "beat the timer", "within N seconds". Difficulty
  comes from set size, contrast, a new setting or less support — never from time.
- **No placeholders.** No TODO, TBD, lorem, "[insert", "sample item", "example item".
- **Lengths.** `teach` and `reteach` ≥ 120 characters; every task prompt ≥ 40 characters;
  every choice label ≥ 3 characters; rubric descriptors ≥ 20 characters.
- **Honest about help.** Guided has exactly one `hint`; the summative rubric's `yes` describes
  an answer given without help, `partly` a near-miss or helped answer, `notYet` what the adult
  sees when the skill is not shown yet (never "fails" or "wrong").
- **Respect the band's conventions.** Speech (Echo) lessons never judge how a child's speech
  sounds and always allow a pass; world-languages exposure never claims a proficiency level;
  PE lessons adapt every movement for seated or supported participation; SEL never grades a
  feeling as wrong.

The generated pack files are marked GENERATED and must not be hand-edited: edit the source and
re-run the generator (`pnpm k12:k-lessons`); CI runs `pnpm k12:k-lessons:check` for drift.
