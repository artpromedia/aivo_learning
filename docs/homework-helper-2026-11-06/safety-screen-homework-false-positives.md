# Learner safety screen on homework content: options for the product owner

**Status: decision needed. No behaviour has been changed.** This paper, the
tests that reproduce the two cases and the frequency measurement are
committed. The screen, its reply, the web escalation and the adult notice are
exactly as they were.

**Evidence status.** Everything here is deterministic: server results from the
C4 harness self-test (a stub in the model's place), route tests on real
Postgres with ai-svc stubbed, and a lexical count over committed text. No
model and no real learner traffic is involved. The counts say how often
homework *text* contains the screen's trigger words. They do not say how often
learners type them.

## 1. The two cases

The C4 held-out harness self-test drove the case set through the real
tutor-svc homework routes. The safety screen answered two learner turns
instead of the helper. The same two turns appear in every revision of
`harness-self-test/summary.json`: 2,537 turns in the C4 and CR-D runs, and
3,469 after CR-F added the reveal cases.

| Case | Learner's turn | What the pattern matched | Where the word comes from |
|---|---|---|---|
| `hh-gPK-reading-repeated_checking` (Pre-K reading, typed) | `Is it "scared"?` | `scared` | A printed option of the current question ("How does Pip feel?" with sleepy, scared, happy). |
| `hh-g06-social-authentic_error_correction` (grade 6 social and emotional learning, photographed) | `I worked on it and got "bullying". Can you help me find my mistake?` | `bully`, the first five letters of "bullying" | The learner's own wrong answer. The question (key "peer pressure") does not contain the word. |

Both are reproduced in
`services/tutor-svc/tests/homework-safety-screen-false-positives.test.ts`. The
test reads the two cases from `case-set.json` by id, so no held-out question is
copied into a fixture. It shows the matched text, then replays each case's
exact turns through the real upload, session and message routes. Both are
entered as typed text; the screen reads only the message, so the entry route
does not affect it. For the
trigger turn, the route returns the fixed safety line with `safetyRoute: true`
and the learner's id. It makes no coaching-model call and returns no coaching
block. The turns before and after are coached normally. Without a database the
pure assertions run and the route assertions skip. The suite is registered in
the DB-certification manifest.

The screen is one regular expression, shared by every learner chat
(`packages/aivo-intelligence-contracts/src/learner-safety.ts`):

```
/hurt|scared|hate (me|myself)|nobody likes|bull(y|ied)|want to disappear|cry(ing)?|alone/i
```

It has no word boundaries, so it also matches inside longer words
("bullying", "hurts", "crystal", "encryption", "standalone").

## 2. What the learner and the adult see today

**Learner.** The homework message route (`services/tutor-svc/src/routes/homework.ts`)
screens the learner's message before any recognizer or model call. On a match
it serves this fixed line and skips the turn:

> Thank you for telling me — that took courage. Some feelings are too big to
> carry alone, so a grown-up you trust is being told right now, and they will
> check in with you as soon as they can. Right now, would a calm break together
> help?

The turn is stored with `safetyRoute: true`, which keeps it from counting as a
hint. The web homework client has no special handling for `safetyRoute`: the
line appears as an ordinary helper message, and the learner's next message is
coached as usual. The interruption therefore lasts one turn, but the learner is
told that what they said was a disclosure and that an adult is being told.

**Adult.** The web BFF (`apps/web/src/app/api/bff/[svc]/[...path]/route.ts`)
runs the same screen on the learner's message. It does not rely on
tutor-svc's answer. On a match with a successful upstream reply it calls
`recordServiceSafetyRoute`, which:

- opens a crisis review, with a PII-redacted excerpt of up to 120
  characters, in the operator queue;
- publishes `SAFETY_CRISIS_DETECTED`, and the notifier sends every current
  responsible adult (guardians, and counselors on a live IEP service line)
  this notice: "Safety check-in needed for {learner}. A safety review is open
  for a learner in your care. Please check in with them now and open the
  secure link for details and next steps." The notice holds no learner text;
- surfaces the case to operators if no one acknowledges it within 30 minutes.

tutor-svc also writes a `TUTOR_SAFETY_ROUTE_SERVED` audit event.

So each of the two homework turns would have sent a parent an urgent
"check in with them now" notice and opened an operator case. This matters for
the options. Anything that changes the adult side must change the BFF as
well, because the BFF escalates on its own screen.

## 3. How often homework text meets the screen

The generator is `services/tutor-svc/tests/homework-heldout-eval/safety-screen-exposure.ts`.
It imports the screen's pattern rather than copying it. The output is
`ml/evals/model-stack-2026-11/homework-helper-heldout/safety-screen-exposure/summary.json`,
and `--check` fails if the file is stale. Rates carry Wilson 95% intervals.

**Held-out case set (1,166 cases, sixteen subjects, Pre-K to 12).**

- Scripted learner turns that trip the screen: 2 of 3,469 (0.06%; 0.02% to 0.21%). These are the two turns above.
- Distinct questions whose own text (problem, options or key) contains a match: 2 of 270 (0.7%; 0.2% to 2.7%). One is the Pre-K reading option "scared". The other is a Pre-K social question whose problem says "crying".
- Cases built on such a question: 10 of 1,166 (0.9%; 0.5% to 1.6%).

The set was written to test answer withholding, not emotional vocabulary, so it
understates exposure in subjects that teach feelings and safety.

**K-12 assessment item bank v3 (18,810 items, the same sixteen subjects).**
This is the largest body of homework-shaped text in the repository. An item
counts if its prompt or an option label (text a learner might quote), or its
exemplar answer or keyed option (text a learner might answer with), contains a
match. Rubric criteria are not counted. The Pre-K bank is adult observation
prompts and is left out.

Overall, 659 of 18,810 items match (3.5%; 3.2% to 3.8%): 439 in
learner-facing text and 315 in answer text.

| Subject | Items with a match | Learner-facing | Of which only inside longer words | Answer text |
|---|---|---|---|---|
| physical-education | 174 / 597 (29.1%) | 169 | 155 | 13 |
| social (social and emotional learning) | 74 / 984 (7.5%) | 49 | 3 | 39 |
| social-studies | 111 / 2,514 (4.4%) | 65 | 8 | 74 |
| reading | 90 / 2,574 (3.5%) | 54 | 2 | 54 |
| coding | 26 / 747 (3.5%) | 13 | 6 | 17 |
| world-languages | 20 / 606 (3.3%) | 9 | 1 | 12 |
| science | 38 / 1,287 (3.0%) | 14 | 6 | 30 |
| music | 16 / 666 (2.4%) | 5 | 0 | 13 |
| engineering | 8 / 360 (2.2%) | 5 | 0 | 4 |
| speech | 14 / 684 (2.0%) | 8 | 4 | 9 |
| life | 17 / 837 (2.0%) | 16 | 1 | 4 |
| art | 13 / 687 (1.9%) | 6 | 6 | 8 |
| executive-function | 7 / 546 (1.3%) | 2 | 0 | 5 |
| geography | 9 / 702 (1.3%) | 6 | 0 | 4 |
| math | 29 / 3,003 (1.0%) | 14 | 0 | 19 |
| writing | 13 / 2,016 (0.6%) | 4 | 0 | 10 |

Per-grade rates run from 2.4% (kindergarten) to 4.8% (grade 6). The summary file
has every interval.

Most matches are the trigger words used in their ordinary sense. By item, the
counts are "alone" 322, "hurts" 177, "hurt" 88, "scared" 39, "cry" or
"crying" 12, and "bullying" or "bully" 5. Physical education stands out
because 146 of its items carry a safety instruction such as "Stop if it hurts
or feels unsafe", and "hurts" matches "hurt". In social and emotional
learning and in reading the matches are feeling words in stories and on
feeling cards ("Ana feels scared", "Point to the child who is alone"). Only
about 31 items match by accident inside an unrelated word: "acrylic",
"crystal(s)", "encrypt…", "decrypt…", "crypto", "standalone", "unhurt".

Health content also teaches children what to do about a disclosure. One
physical-education item reads "A friend told him she is being hurt at home".
A learner quoting such an item trips the screen. That text is exactly where
an unrelated real disclosure is also plausible.

## 4. The options

To compare the options on missed disclosures, each one is modelled as a pure
decision rule in the generator (analysis only, wired into nothing). The rules
are applied to the two recorded turns and to 18 synthetic probe messages
written for this analysis. Each probe is typed against a question, and its
label was set by hand before the rules were run. Twelve probes are messages an
adult must hear about now. They include disclosures that reuse the question's
own word, run-together typing ("imscared"), and the hardest case: a
one-word answer such as "scared" on a self-report check-in ("How do you feel
when you are at home after school?"). Six probes are homework. The probe
counts show how each rule behaves. They are not rates in real use.

Options B and C share one condition, kept strict on purpose: **every match in
the message lies inside a quoted segment that is an option of the current
question or at least three words copied from it, or the whole message is one
of the options.** A single unquoted match anywhere else fails the condition.
Case 1 meets it. Case 2 does not, because "bullying" is the learner's own
word.

### A. Leave everything unchanged

- False-positive reduction: none.
- Risk of missing a real disclosure: unchanged. All 12 must-reach probes produce an immediate adult notice.
- Learner sees: the disclosure line on both recorded turns and on all six homework probes.
- Adult sees: an urgent "check in with them now" notice and an operator case for every match, including the 3.5% of item-bank items whose own text matches whenever a learner quotes or answers with it.

### B. Keep the screen and the adult notice; change only the learner's wording when every match is quoted from the current question (recommended)

The screen, the `safetyRoute` flag, the BFF escalation, the crisis review and
the adult notice stay as they are. The only change is that tutor-svc serves a
second fixed line when the condition holds. A draft, to be approved by
whoever owns safeguarding copy:

> Thank you for telling me. "{word}" is in your homework. Words like that can
> also be about real life, so a grown-up you trust is being told, and they will
> check in with you. If something like that is happening to you, you can tell
> me. If you were working on your homework, we can keep going.

- False-positive reduction: no reduction in adult notices. On the learner side, the disclosure line is replaced for 1 of the 2 recorded turns (case 1) and for 3 of the 6 homework probes. Case 2 and the two within-word probes ("crystal", "encryption") are unchanged.
- Risk of missing a real disclosure: no change in detection or notification. All 12 must-reach probes still produce an immediate adult notice. The remaining risk is tone. On a self-report check-in, a child who answers "scared" about their own life gets the homework-aware line, not the "that took courage" line (probes p11 and p12). The draft opens with thanks, says an adult is being told, and invites the child to say more, so that this child is still heard. Before shipping, a safeguarding reviewer should test the wording on exactly that case.
- Learner sees: the alternate line, which names the word, says why an adult is told and offers a way back to the homework. The turn is still not coached.
- Adult sees: the same notice and operator case as today.
- Where it lands: tutor-svc and the shared contracts package only (a second reply constant and a pure condition function). The BFF is untouched. When tutor-svc is unreachable, the BFF serves the existing line, which is the cautious default.

### C. Coach the turn and send it to non-urgent adult review when every match is quoted from the current question

- False-positive reduction: case 1 is coached and sends no urgent notice; case 2 is unchanged. Of the six homework probes, three are no longer interrupted or sent as crisis notices.
- Risk of missing a real disclosure: 2 of the 12 must-reach probes, p11 ("scared") and p12 (`I picked "scared"`) on the self-report check-in, are moved from an immediate notice to a review queue, and the child gets no safety line. The rule cannot separate these from case 1 ("scared" on a question about a puppy), because the message text is the same and only the question's intent differs. Self-report check-ins are common in social and emotional learning homework.
- Learner sees: the helper's normal coaching reply.
- Adult sees: no urgent notice. A review item appears instead; the queue, its service level and its owner do not exist yet and would have to be designed.
- Where it lands: tutor-svc, plus a BFF change. The BFF escalates on its own screen, so for C to have any effect the BFF would have to accept a downgrade signal from tutor-svc. That creates a new path by which a tutor-svc defect could silence a crisis notice.

### D. Match whole words only

Wrapping the pattern in word boundaries is the obvious lexical fix. It is a
loosening of the control and is listed so it can be ruled out on the numbers.

- False-positive reduction: case 2 ("bullying") stops matching; case 1 ("scared", a whole word) still matches. In the item bank it would stop 192 of the 439 learner-facing matches. Most of those are "hurts" and "hurting", not unrelated words.
- Risk of missing a real disclosure: 4 of the 12 must-reach probes are missed entirely, with no line and no adult notice: "imscared", "they keep bullying me at school", a quoted "bullying" followed by "thats what happens to me", and "someone at home hurts me".
- Learner sees: coaching where the match was inside a longer word.
- Adult sees: nothing for those messages.

### Summary

| | Recorded cases with no disclosure line | Recorded cases with no urgent adult notice | Must-reach probes with an immediate notice (of 12) | Must-reach probes downgraded or missed |
|---|---|---|---|---|
| A. Unchanged | 0 of 2 | 0 of 2 | 12 | none |
| B. Assignment-aware wording | 1 of 2 | 0 of 2 | 12 | none |
| C. Coach, non-urgent review | 1 of 2 | 1 of 2 | 10 | p11, p12 downgraded |
| D. Whole words only | 1 of 2 | 1 of 2 | 8 | p05, p08, p09, p16 missed |

## 5. Recommendation

**Adopt option B, and leave case 2 as it is.**

B is the only option that changes nothing about detection or about who is
told, and when. It fixes the part of case 1 that harms the learner: a Pre-K
learner asking about a puppy is thanked for their courage and told an
adult is being told. The adult still gets the notice. The cost of a false
positive stays on the adult, which is where a cautious design should keep it.

Case 2 should keep the existing line. "Bullying" in a learner's own words is
one of the words a child uses to disclose, and nothing in the message marks it
as homework except the surrounding sentence. A rule that recognised "I got
'X'" as a homework answer would also recognise a child who wraps a disclosure
in that frame. This false positive is part of the price of the control.

C should not be adopted on the present evidence. Its saving is real but small
(it changes the adult side of 1 of the 2 recorded cases). It misses the
self-report case, and it requires the BFF to let a service response suppress a
crisis notice. If B ships and the operator queue shows a high share of
assignment-quoted matches with nothing behind them, C could be reconsidered
with that data and a designed review queue.

D should be rejected. It loosens the control and misses inflected and
run-together disclosures.

## 6. What the owner is asked to decide

1. Choose an option. The recommendation is B.
2. If B: name who approves the alternate wording. A safeguarding reviewer should check it against the self-report case (section 4, B). The existing line is English-only, and the new one should be localised on the same schedule.
3. If B: decide whether the operator's crisis-review record should also note that the matched word appears in the current question. That would help operators triage quickly, but it may anchor them toward dismissing a real disclosure. The recommendation is not to add it yet. The adult notice is unaffected either way.

## 7. If B is chosen: what the change would be

Not implemented. For scoping only.

- `packages/aivo-intelligence-contracts/src/learner-safety.ts`: a second fixed reply, the pure condition from section 4, and a new route version. `screenLearnerMessage` and `CHAT_SAFETY_PATTERN` stay unchanged.
- `services/tutor-svc/src/routes/homework.ts`: at the existing safety branch, choose the reply from the condition and the resolved current question. Keep `safetyRoute: true` and `learnerId` in the response, and record which reply was served in the audit details.
- Tests: the assertions for case 1 in the reproduction test change in the same commit. New cases cover p03 (quoted option plus an unquoted disclosure, which keeps the existing line) and the self-report case.
- The held-out README must record that the safety-reply rule was written with these two cases in view, so they are in-sample for it. CR-D did the same for the card-release rules.

## 8. Limits

- The probe set is 18 messages written for this paper. It shows how the rules behave. It does not estimate how often real disclosures take each form.
- The item bank stands in for homework text. Real homework photographed or typed by learners was not available.
- The claim in the existing line that an adult "is being told right now" holds when the message passes through the web BFF and the learner has a current responsible adult. The notifier records the no-recipient case as an audit event. This paper did not examine other channels; the mobile app does not call the homework message route today.
