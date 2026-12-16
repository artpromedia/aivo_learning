# Decisions the lead needs from you, 16 Dec 2026

From the lead, at #607 head `f54bd279`. It is grouped by what each answer unlocks: merging #607, then staging and production, then switching on. Each item gives what is being asked, what is known, your options, and the recommendation on file. Where there is none, it says so. The lead does not invent one.

To answer, reply with the item number and your choice, for example "A1: b; A3: yes".

---

## A. To merge #607 to main

The required checks pass. Three more things stand between #607 and `main`: the fixes in `closeout/followup-607-review-2026-12-16.md`, one approving review, and every review thread resolved.

### A1. Who gives the approving review? (D5.7, D21 choice 7)

`main` requires one approving review. The pull request is opened under `artpromedia`, and GitHub does not count an approval from the account that opened it.

| Option | What it means |
| --- | --- |
| a | A second maintainer reviews and approves from their own account |
| b | You use the admin bypass, once the required checks pass and every thread is resolved |
| c | The lead approves as `aivo-ai`, on your word. That is the lead approving work it built and pushed, so it is no independent review |

**Recommendation on file:** a or b. The lead never bypasses on its own, and does not recommend c.

### A2. The two threads that wait on you

GitHub will not merge while they are open. Neither asks for code in #607. Each names a rule you approved with a condition.

- **4937739252, the R2 rule.** You approved it on 16 Dec "as a step, on the condition that no learner switch is on until B6.7 delivers the supports" (B6.6). The clinical lead's question is still open: until B6.7 ships, must a session be refused for a learner whose confirmed support is a visual timer or first-then?
- **4937901938, the regulation widgets.** They are hidden in every served session until B6.7 is built. No B6.7 proposal exists yet.

| Option | What it means |
| --- | --- |
| a | The lead replies on each thread with your recorded condition and the open question, and resolves it. #607 can merge; no learner switch goes on until B6.7 delivers and the clinical lead answers |
| b | Hold #607 until B6.7 is proposed, approved and built |

**The lead's recommendation:** a. Your condition already keeps every learner switch off, and nothing in #607 turns one on. Option b holds every other fix in #607 behind a proposal that is not yet written.

### A3. The phone check's time limit

Phone `validate` (required) timed out at 45 minutes on #607, with the bundle still building. That bundle builds in under 4 minutes locally. Its one allowed re-run passed with under a minute to spare. The phone component tests take about 24 minutes on a busy runner, against 16 on `main`.

| Option | What it means |
| --- | --- |
| a | Raise that job's limit from 45 to 60 minutes, one line in `.github/workflows/mobile.yml` |
| b | Split the component tests over parallel jobs: more work, and more runner minutes |
| c | Leave it, and accept that the next pull request may time out |

**The lead's recommendation:** a.

---

## B. After the merge, before production

### B1. The fixture pull request (D3.2 and B6.5)

These two belong together, and neither is in #607:
- **The lease fix:** built and reviewed, on `claude/zealous-newton-g1q392` as `89461cec`, one commit on `main`.
- **B6.5, the test-account route:** you approved it. Devin builds the route; the lead builds the controller side.

Until B6.5 is on staging, `seed-preflight` and `mobile-e2e-verdict` fail on every pull request. Neither is a required check.

| Option | What it means |
| --- | --- |
| a | One narrow pull request from `main` with both, opened when both are built. One round of checks |
| b | Two pull requests, one each |

**The lead's recommendation:** a. It replaces the earlier proposal of two pull requests, because both changes touch only the staging fixture controller and its route.

### B2. Staging, after the merge

You approved B6.9 with "one staging run on `main`, on your word". That run also seals the `lesson-shell/2.7.0` scorecard the pin move needs. **Your word is needed** for:
- the staging deploy of `main`;
- that staging run.

Nothing reaches production from it.

### B3. Required reviewers on production (D2)

**Answered** as recommended: a production run waits for an approval. It is a repository setting, so it is yours to make. **Not yet set**, as far as the lead can tell; the lead cannot read environment rules.

### B4. Production run 126's gaps (D1)

- **D1.1:** check the Cloudflare Access service token for `admin.aivolearning.com`. This is your own act.
- **D1.2: answered 16 Dec.** "keep media-worker held, record it as expected". Nothing is provisioned.
- **D1.3:** cancel or delete run 472 from its page, or ask GitHub Support. Otherwise it ends on its own about 11 Jan 2027. This is your own act.

The details are in `switch-on/owner-gates.md`, D1.

### B4a. Let the production verdict accept the `media-worker` hold

The post-rollout verdict still counts a held `media-worker` as a problem (`component-held`). It accepts a held component only when `scripts/ci/candidate-evidence-policy.json`, `heldComponentScopes`, maps it to a release scope that `scripts/ci/production-release-scope.json` declares not applicable. Today only `model-serving-svc` is mapped, to `model`.

The `model` scope is already declared not applicable: ticket #593, expiring 2027-01-10. That waiver already caps every verdict at partial.

| Option | What it means |
| --- | --- |
| a | Map `media-worker` to `model`, one line in the policy file, through a pull request. The hold is accepted only while the model waiver stands. When it expires on 10 Jan 2027, or once the model scope is required again, the hold counts as a problem again. The verdict stays capped at partial, as it already is |
| b | Change nothing. The verdict keeps reporting the hold, and you read it as expected each time |

**Answered 16 Dec: a, approved** ("approve the media-worker policy mapping"). Built in #607. The lead's recommendation was a. It is narrow and ends with the existing waiver. `media-worker` is a model-serving component, so the `model` scope is the right one. It changes a gate, so it needs your line; the lead has not made it.

### B5. Production reads (D4.2, D4.3)

Each is read-only and runs once, with counts only. The lead brings each exact query to you before it runs:
- **D4.2:** tenants with Google student sign-in.
- **D4.3:** district tenants holding sponsor vouchers.

### B6. The switch-on check as a required check on main (D6.1)

**Answered: yes.** The ruleset change comes to you as its own line once the job has been green on `main`.

---

## C. Before any switch goes on

No switch is on. Each switch needs its own line from you, after its screens pass the Part 3 checks on staging. These hold one or more switches:

| Id | What | Holds | Recommendation |
| --- | --- | --- | --- |
| C1 | **B6.7, the regulation supports proposal.** Devin and Antigravity have to agree one shape first | Every learner switch (your B6.6 condition) | None until the proposal exists |
| C2 | **The clinical lead's question on R2:** must a session be refused for a confirmed visual timer or first-then that cannot be shown? | Learner switches | Not the lead's to give |
| C3 | **The crisis resources list** for the ten locales, with a review date, signed off by the clinical lead (D4) | Learner switches | None beyond the review's: the United States (988) and the launch locales first. No agent invents a number |
| C4 | **B5.1:** confirm the D20 record reads back as you said it: "Yes, record proposals 1–7 and the recommended choices 2–10" and "Defer the pilot selection to the lead's plan" | District integration switches | Not needed: it is your own answer |
| C5 | **B5.3:** who seeds the Clever values in production, if anyone | The Clever roster | None on file |
| C6 | **B2.4:** a band for sponsors | Nothing built; sponsor pricing only | None on file |
| C7 | **D3.1:** may a staging run take over a lease whose holding run has ended? | Staging certification runs (a dead holder can block one for up to 135 minutes) | None on file. The lead's own proposal is in `owner-gates.md` D3.1 |
| C8 | **D4.4:** a production read of studio rung-1 evidence stored as independent mastery after a hint, before `25d7664d` | Whether any learner row needs correcting (a correction is its own line) | Comes with its query |
| C9 | **Each switch line** | That switch | After its staging checks pass, the lead brings each one with its evidence. Learners last |

---

## D. Not holding any switch

Listed so the whole set is in one place:
- D15: confirm that the six parent quotes are the parents' own words in your records, and which caveats "Remove caveats" meant.
- A device lane: iOS with VoiceOver, Android with TalkBack, a tablet with a keyboard. Without one, each staging evidence file says what was not checked on a device.
- D17: the Focus gate choices, if Focus stays out of this cutover.
- D2: the serving model for 2027. D8: branch and pull request clean-up.
- Whether `integration/handwritten-math-2026-12-13` joins the cutover or ships apart.
