# Owner decisions

The lead records each answer here with its date. Agents treat an open decision as a stop: build the parts that do not depend on it and say what waits.

| ID | Decision | Status | Blocks |
| --- | --- | --- | --- |
| D0 | Production release before the hosted-vendor window closes | Open, urgent (before 2026-12-16) | Wave 0 |
| D1 | Visual system | Direction given 2026-12-12; variants chosen at Gate A | Codex Wave 2 onward |
| D2 | Serving model and data agreement for 2027 | Open | Devin DV2-6, production AI |
| D3 | AAC symbol licence | Open, needs legal review | Pre-symbolic and AAC work |
| D4 | Crisis resources by locale and clinical sign-off | Open | Devin DV2-5 |
| D5 | Mobile E2E fixture isolation for PR runs | Open | Lead Wave 1 |
| D6 | Phone lesson layout deviates from V2 | Open, decided at Gate A | Codex CX1-2, Antigravity AG3-2 |
| D7 | V2 backend extensions (Gate B) | Open, after Devin's DV2-7 proposal | Devin Wave 3, V2 rollout |
| D8 | Branch and pull-request clean-up policy | Open | Lead Wave 2 |
| D9 | Web-only production promotions while mobile evidence is red | Open | Lead Wave 0 and 1 |
| D10 | Learning organised by subject; the Cloud Coach as the one character; the AI tutor only in homework help | **Decided 2026-12-13** | Codex Gate A samples, Devin DV2-8 (Gate B), Antigravity AG3-5 |
| D11 | The design works at every functioning level and every grade, and adapts to any lesson the Aivo models generate | **Owner direction 2026-12-13** | Every agent; Codex CX1-4, Devin DV2-9, Antigravity AG2-8, lead L2-6 |

## D0 · Release before 2026-12-16

On `main`, `infra/helm/aivo-service/values-production-ai-svc.yaml` sets `AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL: "2026-12-16"`. After that date production ai-svc stops using the hosted model and lessons fall back to authored templates. `claude/busy-goldberg-upcblj` (PR #598) moves the date to 2026-12-27 and carries the production host-routing fixes from #596 and #597. The lead needs the owner's approval to merge PR #598 and run Deploy — Production before 2026-12-16. The 11-day extension only buys time for D2.

## D1 · Visual system

**Direction given (2026-12-12):** keep Aivo's colours (violet) and make the platform as clean as the reference in `reference/clean-direction/`: neutral canvas, white cards, one accent used sparingly, one restrained type system, generous space. This supersedes the forest-green palette of the Gate 1 proposal (`design/proposal.md`) unless the owner says otherwise.

**What "our colours" covers.** Violet is the action colour in V2 (`#6331C8`), the canonical tokens (`#7C3AED`) and the live warm theme (`#6836AA`). The live warm theme that production web and mobile show today also uses a cream page (`#FFFAF1`) and forest-green ink (`#143F35`) with Manrope and DM Sans (`packages/design-tokens/tokens.json:42-46`). The V2 review recommends V2's action `#6331C8` for interface use, `#7C3AED` for the logo only, V2's blue focus ring (`#1649AD`), and one token source built from the `root.access` group in `tokens.json`, which already matches V2 (`evidence/v2-ux.md` section 3.3).

**Still to choose at Gate A, from Codex's samples:**

- Whether the forest ink and cream page of today's warm theme are part of "our colours" to keep, or give way to V2's violet-tinted ink (`#28233F`) and near-white page (`#F9F8FE`) as in the clean direction.
- Learner type: V2's Fredoka headings and Nunito body, or one neutral sans across the platform. Fredoka and Nunito cover Latin only, so Arabic and other scripts need a paired family either way.
- Adult primary buttons: ink (`#28233F`) with violet kept for brand moments, or violet.
- Whether to license the reference template. Without a licence, agents use it as reference only and copy none of its assets, copy or layouts.

## D2 · Serving model for 2027

Production lesson generation runs on a hosted test bridge with a dated window, no owned or fine-tuned model, and no sealed evaluation scorecard (`evidence/special-ed.md`, SE-02, SE-04). Options: a contracted hosted vendor under a signed data-processing agreement and parental consent covering learner data; a self-hosted model; or authored templates only. Needs the owner and legal counsel. Devin's evaluation harness (DV2-6) measures whichever is chosen.

## D3 · AAC symbol licence

Learners who communicate with symbols get no symbols today (SE-07). Candidate sets: Mulberry Symbols (published under CC BY-SA, which allows commercial use with attribution and share-alike), ARASAAC (CC BY-NC-SA, non-commercial, so legal review is needed before use in a paid product), or a commercial licence such as SymbolStix or PCS. Licence terms must be confirmed by counsel before any symbol ships.

## D4 · Crisis resources

`CRISIS_RESOURCES` is an empty list (SE-15), so a learner who discloses distress gets no locale-appropriate help line. The owner provides an approved list per supported locale (ten in the web catalogue), names the clinician who signs it off, and sets a review date. Devin wires it in DV2-5; no agent invents numbers.

## D5 · Mobile E2E fixture isolation

Three Mobile E2E runs (#1632 PR #598, #1633 integration branch, #1634 scheduled `main`) ran at once and contended for the same fixture leases. Options: set `MOBILE_E2E_FIXTURE_FAMILIES=split` so PR lanes use their own fixture family (more staging capacity), or serialise PR lanes behind the exact-release lane (longer queues). Recommendation: split for PR lanes, and one concurrency group for exact-release and scheduled runs.

## D6 · Phone lesson layout

On a 390 × 844 phone, V2's lesson puts the activity below the fold. Fixing it means collapsing the six-beat path on phones, which changes an approved design. Codex samples the fix (CX1-2 item 2); the owner approves or rejects it at Gate A.

## D7 · V2 backend extensions (Gate B)

V2 needs server changes before it can be switched on for any learner: an eligibility decision, 18 new template IDs, a cap of two selection-type slots per lesson (32 of 44 stored plans exceed it), the "Spark" band and "Muse" scoring. Devin writes the proposal in DV2-7; the owner approves it before Devin's Wave 3.

## D8 · Branch and pull-request clean-up

The repository has 847 remote branches and 42 open pull requests, the oldest from July. Proposal from the lead in Wave 2: close pull requests with no activity for 60 days after a comment that names the replacement, delete branches whose pull requests merged, and keep one integration branch per handoff. Closing pull requests is visible to everyone, so it waits for the owner's yes.

## D9 · Web-only promotions while mobile evidence is red

Deploy — Production #125 passed `verify-mobile-evidence` through an emergency waiver (`require_mobile=false`, "Web/backend-only promotion approved by @artpromedia; no store release in this candidate"). Decide whether that waiver stays allowed for web and backend releases until Mobile E2E is green, and for how long. No store release ships under the waiver.

## D10 · Subjects first, one guide, the tutor in homework help (decided 2026-12-13)

The owner agreed on 2026-12-13 to simplify what a learner sees so that every part of it adds learning value. Today the 14 "tutors" are the 14 subjects with a character on each (`packages/billing-entitlements/src/tutors.ts`), learner paths are keyed by tutor (`/learner/path/[tutorId]`), the tutor chats inside lessons, and the learner navigation has 10 items.

**Decided:**

1. **Direct learning is organised by subject, then topic area, then skill,** using the skill map that already exists (`packages/skill-graphs/data/catalogue.generated.json`, fields `subject` and `subDomain`: for example 19 math topic areas and 10 science branches). The learner sees "Math: Fractions", not a tutor's name. The AI keeps adapting every lesson to the learner's profile behind the scenes.
2. **One consistent guide in every lesson,** not 14 personalities. It reads aloud, models, hints and gives feedback. There is no free chat in lessons; help is a closed set of actions: Read it to me, Show me again, Hint, Break, Get my adult.
3. **The conversational AI tutor lives only in homework help:** one helper that detects the subject (it exists at `/learner/homework`), with the no-answers guardrails unchanged.
4. **The special-education areas are first-class:** social-emotional learning (`social`), executive function, speech and AAC, life skills (`life`) and handwriting (`writing`, sub-domain `handwriting-transcription`, 26 skills from pre-K to grade 5).
5. **Handwriting practice:** letter formation on screen, checked against model strokes (start point, direction, stroke order, size on the lines, spacing), using pressure and tilt where the stylus reports them. No handwriting recognition is needed. Grip cannot be seen by a tablet, so it is taught with a short model and an adult's check (did it alone, with a prompt, shown how). Printable practice sheets come from the same skills, and the adult records the result in one tap. Depends on the pen fixes AG1-5 and AG2-5.
6. **Four learner destinations:** Today, Subjects, Homework help and My work, with the Calm corner always reachable. Quizzes, rewards, play and the other extras stop being separate destinations. Projects, portfolio and voice stay off.
7. **Subjects shown by default:** Reading, Writing, Math, Science, Social studies and Geography (owner, 2026-12-13), plus the four support areas. Coding, music, art, PE and health, world languages and engineering appear only when a parent or teacher turns them on. No content is deleted.

8. **The guide is the Cloud Coach** (owner, 2026-12-13): the existing mascot (`apps/web/public/assets/cloud-coach.png`, the same file as `apps/mobile/assets/cloud-coach.png`), already shown in about 20 web components and 7 mobile screens. It is the one character a learner engages with, in lessons and in homework help; subject expertise stays behind it, and the subject tutors' characters leave learner screens. Before it carries that role it needs:
   - a pose set for the guide's jobs (presenting, showing on the work, hint, reading aloud and listening, break, getting an adult, a quiet well done) plus a small icon version, replacing the art planned for the subject tutors;
   - a backdrop or outline on light pages, because its white body measures 1.04:1 against V2's page (`#F9F8FE`) and only soft shading defines its shape;
   - a teen treatment (smaller, simpler, less often on screen), since a round cloud with rosy cheeks can read as young for teenagers;
   - a static, smaller form in low-stimulation mode, with no animation anywhere;
   - copy changes: no "cheering for you" tied to badges, no "14 subject tutors plus a Cloud Coach", no "infinite";
   - a redraw by Codex, the design lead, as a vector master character sheet (the current art is one 472 KB raster image, made with Claude Code, owner, 2026-12-13);
   - a rights check by counsel before launch: the character is machine-made, and art without human authorship may not be protectable by copyright in some countries (the US among them), so ask whether a human illustrator's final pass or a trademark filing is needed to protect it as the face of the product.

**Unchanged:** tutor keys stay as internal IDs (`nova` means math) in billing, the persona registry and existing routes; plans already bundle by subject, so billing needs no migration.


**Consequences:** marketing stops selling "14 AI tutors" (copy and `packages/public-claims-registry`); V2's Tutors tab becomes Subjects and its tutor bubble becomes the Cloud Coach; Maestro and Playwright flows that open a tutor change with the screens.

## D11 · Every functioning level, every grade, any generated lesson (owner direction, 2026-12-13)

The owner's direction to Codex, in summary: the design must work for learners at every functioning level and in every grade, so that each of them can still use it, and it must adapt to the lessons the Aivo learning models generate.

What it means in the platform's terms (`evidence/d11-alignment.md`):

- **Functioning levels** are served through the learner's support profile and its presentation (`presentationFor`): choice load 2, 3, 4 or 6; reading load none, symbols, short or grade; response modes typing, speech, touch, switch, eye gaze, AAC and partner-assisted; pacing; low stimulation; CVI presentation; captions; audio; confirm before submit; plus the access settings (minimum target size, one-handed use, scan and dwell timing). The five legacy labels are combinations of these.
- **Grades** are served through the four registers (pre-K to 2, grades 3 to 5, 6 to 8, 9 to 12). The register follows the learner's age or enrolled grade; the content level follows the placement; target size is the larger of the register floor and the learner's own minimum.
- **Generated lessons** are served by designing per carrier (choose, guided, check-in, reflect, order, manipulate, draw, speak) and per Studio task, so any lesson built from the template contract renders. A new activity design names its template and carrier so the generator can fill it and the server can check it.

What has to change for it to hold: lessons must stop being refused for low-verbal, non-verbal and pre-symbolic learners (DV1-1); the apps must be told the full presentation (DV2-9, AG2-8); the design must cover the whole matrix (CX1-4); and CI must check that every carrier renders across registers and key presentations (L2-6).

