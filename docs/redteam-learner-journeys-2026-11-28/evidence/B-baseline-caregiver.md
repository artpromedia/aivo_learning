# B: Learner baseline vs caregiver assessments (linkage and metric validity)

Repository head 32cfd1e7 (same commit as origin/release/completeness). Read-only audit; no repository files were changed.

## Bottom line

Caregiver input does **not** decide which domains or skills the baseline measures. It does **not** set priors or starting difficulty, and it is **not** reconciled against the learner's measured results. That is mostly deliberate: ADR 0009 "Rule A" says adult reports never touch theta or placement, and the code enforces it. Caregiver input reaches the baseline in four narrow ways:

1. Presentation supports: read-aloud, AAC or partner mode admissibility, reduced motion, breaks, extended time.
2. A light-reading tie-break during item selection.
3. A routing switch that sends some learners to an "observational" path where nothing is measured.
4. A teacher-reported grade used as a seed only when the enrolled grade is missing. This path is dead from the web and mobile clients.

After the baseline, adult evidence is merged into a separate "synthesis" revision. That revision is pending until a human approves it, and the baseline finalizer does not trigger it.

Against the product intent (caregiver input should shape what is measured and how results are read), the answer is no. Four things make it worse:

- **The routing switch mis-fires on a motor-access answer.** It is the one place caregiver input changes what is measured. A primary parent who picks "With a partner's help" or "Hand-under-hand" sets the learner to PRE_SYMBOLIC, and the learner then gets no academic measurement at all.
- **Several caregiver items are collected and never read by any service.** These include the SLP/OT/PT/BCBA focus areas, switch scan and eye-gaze dwell settings, the AAC layout, and family priorities.
- **The Speech area can never be filled from the web SLP form,** because the sync bridge drops the fields the Speech producer reads.
- **Baseline neutral defaults override adult attention evidence in the profile.** They also hide that they are defaults.

## Linkage diagram (as implemented)

```
CAREGIVER INSTRUMENT (UI)                    TABLE                         CONSUMERS (what actually reads it)
---------------------------------------------------------------------------------------------------------------------------
Role instrument, parent                      parent_assessments            - learners.functioningLevel/communicationMode
  web: app/onboarding/assessment               (scalars + responses JSONB    (primary parent only) -> PRE_SYMBOLIC routing
       (RoleAssessmentRunner)                  with flat "section.ID" keys   - baseline access context (presentation tiers)
  mobile: screens/Onboarding, Assessment       + canonical "sections")       - readiness gate (access trio only)
  -> BFF /api/assessments/:id/submit                                         - evidence ledger -> synthesizer (pending rev)
  -> outbox -> sync.ts -> POST /parent                                       - parent insights (LLM-free, read by caregivers)
                                                                             - J4 parentReport (reads comfort; always null
                                                                               for role-instrument rows)
                                                                             - personalizer / LLM forward body (refused in prod)
Role instrument, caregiver                   parent_assessments            same as above, minus functioningLevel and gate
  web: app/assessment/[learnerId]              (submitterRelationship
  (AssessmentInvitee)                          = "caregiver")
Role instrument, teacher                     teacher_assessments           - access context (accommodation list + bag)
  -> sync.ts -> POST /teacher                  (strengths, accommodations,   - evidence ledger -> synthesizer
  (sends strengths, ACM-01, CTX-01 only)       observations; responses)      - theta seed via gradeLevel (never sent by web)
                                                                             - parent insights (visible to caregivers)
Role instrument, therapist                   therapist_assessments         - access context
  -> sync.ts -> POST /therapist                (discipline, strengths,       - evidence ledger -> synthesizer
  (sends strengths, REG-01, ACM-02,            regulationStrategies,         - Speech producer (discipline=speech; reads
   MEAS-01 only)                               recommendedAccommodations)      areasOfFocus/challenges/communicationNotes:
                                                                               never sent) -> speech_profile
                                                                             - SEL producer (discipline=behavioral only)
Legacy 6-section instrument (old drafts)     parent_assessments            - only path that yields reading/math "comfort"
  (AssessmentRunner, instrument.ts)
PreK / K observations (adults)               prek_observation_evidence     - PreK/K per-subject status (not theta)
caregiver_observations (family-svc)          caregiver_observations        - LLM forward body only (retired in prod),
                                                                               recommendation-svc signals
sensory_profiles (no app UI found)           sensory_profiles              - tutor-svc interestLoader only; not baseline
IEP (iep-svc / assessment-svc)               iep_profiles, iep_goals       - accommodations, categories, comm system, AT
                                                                               -> access context + synthesizer
                                                                             - iep_goals: not read by baseline or synthesis

LEARNER BASELINE                             adaptive_baseline_sessions -> learner_profiles (theta per subject)
  legacy selection (default; discovery       -> learner_adaptive_profiles (revisionReason=baseline, reviewStatus
  sections need AIVO_BASELINE_DISCOVERY_         default "approved", governs immediately)
  _SECTIONS, not set in infra)               -> curriculum alignment deliveryLevels per subject (drives lessons)
                                             -> speech_profile / sel_profile (therapist rows only)

SYNTHESIS (auto on each caregiver submit;    assessment_evidence, assessment_bundle_snapshots
  NOT on baseline finalize)                  -> learner_adaptive_profiles (revisionReason=evidence_synthesis,
                                                pending_review; placements copied verbatim from baseline)
```

## Verdict table

| Question | Verdict | Key evidence |
|---|---|---|
| (a) Caregiver input selects or prioritises baseline domains/items | **No.** The subject set comes from the bank alone | adaptive-baseline-runner.ts:97-117 |
| (a') The one caregiver-driven change to what is measured | **Yes, wrongly:** motor-access answers turn measurement off entirely | legacy-functioning-level.ts:47-58, baseline-run.ts:1080-1085 |
| (b) Caregiver input sets priors or starting difficulty | **No** in practice. Teacher gradeLevel is used only if the enrolled grade is missing, and web never sends it | baseline-run.ts:1285-1310, sync.ts:172-185 |
| (b') Caregiver-shaped item personalization | **Off in prod** (refused for prod-like env). Generated items are never served or scored anyway | baseline-item-mode.ts:428-429, baseline-personalizer.ts:313-323 |
| (c) Caregiver vs learner reconciliation after baseline | **No.** Only adult-vs-adult contradictions are handled. The one adult-vs-baseline check (J4) is always null for current clients | profile-synthesizer.ts:374-412, canonical-assessment.ts:389-401 |
| (d) Caregiver data in final profile with provenance and weighting | **Partial.** Field provenance exists but needs human approval. Weights depend on role label, not method. Baseline defaults override adult attention evidence | profile-synthesizer.ts:79-86, 602-608 |
| Baseline can run before caregiver input | Teacher and therapist input: yes, always. Parent: blocked by the default strict gate, but an all-"unsure" submission satisfies it | baseline-readiness.ts:1328-1369, 716-721 |
| Recompute when caregiver input arrives later | Readiness plus a pending synthesis only. No re-baseline. No synthesis after the baseline finalizes | evidence-ledger.ts:484-517 (callers: 3 caregiver routes and a manual route) |
| Metrics aligned to lessons (functional level per subject) | Yes for math, reading, writing (and science and social studies in legacy). Speech and SEL come from therapists only | baseline-finalizer.ts:796-822 |
| Metrics aligned to IEP goals | **No.** iep_goals is not evidence and does not touch baseline selection | evidence-extractor.ts:512-539 |
| RLS on caregiver/profile tables | **None found** on parent/teacher/therapist_assessments, assessment_evidence, bundle snapshots, learner_adaptive_profiles | packages/db/drizzle (RLS only on web_* mirrors, e.g. 0050:62) |

---

## Findings

### B-01 (P0): A parent's motor-access answer switches academic measurement off

- Parent-facing copy promises the opposite: `packages/prelearner/src/constructs.ts:550` "This chooses how Aivo presents and listens — it is never a measure of understanding." Device options include `partner_assisted: "With a partner's help", hand_over_hand: "Hand-under-hand"` (constructs.ts:566-567).
- `services/assessment-svc/src/services/legacy-functioning-level.ts:47-53`:
  `communicationMode === "pre_symbolic" || deviceInteraction === "partner_assisted" || deviceInteraction === "hand_over_hand"` → `level: "PRE_SYMBOLIC" ... assessmentMode: "OBSERVATIONAL"`.
- `services/assessment-svc/src/routes/parent-assessment.ts:462-471` writes that level to `learners.functioningLevel` (primary parent, no governing revision; that is the normal state before the first baseline).
- `services/assessment-svc/src/services/baseline-item-presenter.ts:225-227`: `return level === "PRE_SYMBOLIC" || comm === "pre_symbolic";`
- `services/assessment-svc/src/routes/baseline-run.ts:1080-1085` routes such a learner to `completePrekObservationalBaseline`. `services/assessment-svc/src/services/prek-observational.ts:150-151`: `{ gradeBand: enrolledBand, measuredBand: null, status: "not_measured" }`.
- The scored run already supports partner mode (`baseline-access-modes.ts:42,109`). The instrument even asks for the partner protocol (ACC-PARTNER-01, e.g. "Learner points/gazes and partner enters selection").
- Impact: a child with a physical disability who reads and does math at or near grade level, and who answers through a partner, is never tested. They are placed at the enrolled grade with every subject "not measured". Lessons then start from the enrolled grade, not from what the child can do. Re-baselining takes the same path.
- Fix: route to observational only on `communicationMode === "pre_symbolic"` plus an adult confirmation. Treat `partner_assisted` and `hand_over_hand` as access modes for the scored run. Stop using the legacy access-compat level for routing, and read the canonical access fields instead.

### B-02 (P1): The Speech area cannot be filled from the web or mobile SLP form

- The Speech producer reads only `areasOfFocus`, `challenges` and `communicationNotes` to find needs (`services/assessment-svc/src/services/speech-sel-producer.ts:172-177`). It returns null when there are no dimensions (:236).
- The web bridge never sends those fields for therapists. `apps/web/src/server/services/assessment/sync.ts:186-201` sends only `therapyDiscipline, strengths, regulationStrategies, recommendedAccommodations, observations`.
- The SLP's own focus question, SVC-SLP-01 ("Receptive language & multi-step directions", "Phonological awareness & speech sound production", constructs.ts:466-478), stays in the responses JSON. No service reads it: a repo-wide search finds it only in constructs.ts.
- STR-01 strength labels ("Solving puzzles", ...) match no dimension keyword (speech-sel-producer.ts:139-153).
- `instrumentVersion` is the AIVO questionnaire version `role-instrument/1.0.0` (constructs.ts:18), yet the producer labels it `kind: "external_assessment"` (:217).
- Impact: for learners whose main need is speech and language, the Speech area stays empty or provisional even after an SLP fills in the form. If it did fill, it would present the AIVO intake as an external standardized measure.
- Fix: map `service.SVC-SLP-01` into `areasOfFocus` in sync.ts (or read it in the producer). Do not treat the role instrument version as an external measure reference.

### B-03 (P1): Baseline neutral defaults override adult attention evidence and are not flagged as defaults

- The baseline writer stores fixed defaults: `services/assessment-svc/src/services/adaptive-profile-writer.ts:462` `attentionEnduranceMinutes: 15`, plus `workingMemorySupport: "none"` and others (the comment says "adult evidence refines this via synthesis").
- The synthesizer gives the baseline value precedence: `services/assessment-svc/src/services/profile-synthesizer.ts:602-603` `baseCognitive.attentionEnduranceMinutes ?? (efEv.some(...) ? 8 : ...)`.
- The "defaulted" flag checks only for `undefined` (:590-601), so a baseline-sourced 15 or "none" is not listed as defaulted. `isDefault` is forced false whenever a baseline exists (:618).
- Impact: once a learner has a baseline, a teacher and parent who both report "rarely stays on task 10+ minutes" do not change the attention window lessons use. The profile shows 15 minutes and "no working-memory support" with adult evidence cited as provenance, and no limitation note. When an approved synthesis is carried into the next baseline (adaptive-profile-writer.ts:781-787), whatever value got there first is frozen.
- Fix: have the baseline writer omit the fields it cannot measure, or mark them `source: "default"`. In the synthesizer, prefer adult evidence over a baseline default, and flag defaults by source, not by `undefined`.

### B-04 (P1): Caregiver input never shapes which domains or skills are measured, or where the run starts

- Subject selection comes from the bank alone: `services/assessment-svc/src/services/adaptive-baseline-runner.ts:97-117` (every bank subject with at least 4 items becomes a core subject, the same for every learner).
- Starting point: `services/assessment-svc/src/routes/baseline-run.ts:1269-1310`. It uses the prior theta, then the enrolled grade, then the teacher gradeLevel. The teacher field is never sent by web (sync.ts:172-185).
- The only caregiver-to-selection lever is `readingDifficulty` from a read-aloud accommodation (baseline-run.ts:1396-1399). It biases toward light-reading items (`packages/adaptive-baseline/src/index.ts:372`).
- A reported "Dyslexia" (HIS-01), "Reading confidence" priority (PRI-01) or attention concerns do nothing to selection, stopping or the number of items.
- Personalization that does use caregiver context is refused in production (`services/assessment-svc/src/services/baseline-item-mode.ts:428-429`). Even when allowed, generated items are `uncalibrated` and never served or scored (`baseline-personalizer.ts:151, 313-323`), so it changes no measurement.
- Impact: a learner flagged by family and school for a reading difficulty gets the same 4-item-per-subject floor as everyone else, so the flagged domain is measured with the least precision allowed. A learner far below grade starts at enrolled-grade difficulty with no adult hint.
- Fix (product decision): let verified adult concerns raise the item floor or precision target for the flagged subject, and add targeted sub-skill probes. This needs no change to scoring. Optionally use adult reports as a bounded starting hypothesis, the way the enrolled grade already is, and log the seed source.

### B-05 (P1): Many caregiver items are collected and never read; canonical sections are dead fields

- These items exist only in `packages/prelearner/src/constructs.ts`; a repo-wide search finds no consumer:
  - ACC-SW-01 (switch scan speed, eye-gaze dwell; constructs.ts:284-302)
  - ACC-PARTNER-01 (partner protocol)
  - COM-AAC-01 (AAC layout, e.g. "2–4 symbol grid")
  - SVC-SLP-01, SVC-OT-01 (tap targets, keyguard), SVC-PT-01, SVC-BCBA-01
  - TRAN-01
- Extracted but never consumed by the synthesizer: PRI-01 family priorities (the UI says "the team reads these first", constructs.ts:404-409), RTI-01, CHA-01, FOC-01, ACC-DEVICE, COM-NOTES, SVC-FOCUS, OBS-NARRATIVE, MEAS-01. I checked each against profile-synthesizer.ts. ADL-01, ADL-02, COM-03, APA-01 and APA-02 are used only in the contradiction scan (:375).
- SEN-01 sensory presentation (reduced motion, lower volume) is stored under the key `attention.SEN-01`. The extractor maps only `sensory.sensory` (evidence-extractor.ts:99). The default access-context path reads only `sensory.*` keys (baseline-access-context.ts:420-431); `attention.SEN-01` is read only for prepared runs (:741).
- Canonical sections `workingMemory, taskInitiation, planningOrganization, cognitiveFlexibility, emotionalRegulation, adaptiveSkills, safetyAwareness` (canonical-assessment.ts:37-66) are never filled from any client key in `normalizeToCanonical` (:214-343). No current instrument asks them.
- Impact: a switch or eye-gaze user takes a timed baseline with default scan and dwell timing even though the parent entered their settings. The family's stated priorities and the therapists' focus areas never reach the profile or the lessons.
- Fix: add explicit consumers for each access-timing item (baseline presenter, accessProfile) and for PRI-01 (profile `familyPriorities` with provenance). Remove canonical sections no instrument fills, or add the items.

### B-06 (P1): No adult-vs-learner reconciliation; the one comparison that exists is always empty and uses mismatched scales

- J4 parent report: `services/assessment-svc/src/services/canonical-assessment.ts:393-399` reads only `reading/writing/math.comfort`. These are filled only from the legacy instrument keys `comfort.reading_comfort` and `comfort.math_comfort` (:242-249).
- New parents get the role instrument (`apps/web/src/app/onboarding/assessment/page.tsx:309-323`), which has no academic items, so `parentReport` is null (baseline-finalizer.ts:994).
- When it does fire, the scale is wrong: `services/recommendation-svc/src/services/placement-parent-report.ts` maps the affect answer `"loves"` to rank 3 "above grade" and `"new"` to "well below grade". A child who loves reading but reads below grade shows as "disagrees".
- The synthesizer only finds adult-vs-adult contradictions (profile-synthesizer.ts:374-412). Adult concerns are never compared with measured placements.
- Impact: the reviewer who approves placement never sees "the parent and teacher say reading is a struggle, but the baseline put reading at grade". That is the disagreement that should trigger a re-check.
- Fix: add one comparable academic item per subject to the role instrument (for example, "reads grade-level text independently: rarely ... almost always" for parent and teacher). Map it to grade-relative ranks with a stated construct, and flag large gaps against the measured placement for review.

### B-07 (P2): Synthesis is not re-run when the baseline finalizes

- `maybeAutoSynthesizeProfile` is called only from the parent, teacher and therapist routes (parent-assessment.ts:532, teacher-assessment.ts:375, therapist-assessment.ts:386). It is not called from baseline-finalizer.ts or baseline-run.ts.
- A synthesis built before the baseline records `PLACEMENT ... "No finalized adaptive baseline"` (profile-synthesizer.ts:276-282). It is still the review task the family is notified about (evidence-ledger.ts:308-315).
- Impact: after the baseline, no combined "measured plus adult evidence" revision exists until another adult submits or a reviewer clicks Synthesize (ProfileReviewClient.tsx:200). The pending review item the family sees is stale.
- Fix: call `maybeAutoSynthesizeProfile` after the finalize transaction commits.

### B-08 (P2): Confidence weighting follows role labels, not how the evidence was gathered

- The same questionnaire with the same construct IDs is labelled `informant_report` for parents (evidence-extractor.ts:192) and `direct_observation` for teachers and therapists (:265, :314).
- Weights: `direct_observation: 0.7` vs `informant_report: 0.5`, and the single-report cap of 0.5 applies only to reports (profile-synthesizer.ts:79-86, 121-124).
- Also: `derivedAttentionMinutes` takes the most restrictive adult answer regardless of contradiction (:604-608). That conflicts with the "never resolved, publish range" rule.
- Impact: a teacher's checkbox answer outweighs a parent's answer to the same question. Home and school views are not treated as equal informants.
- Fix: set evidenceKind by method (questionnaire vs a structured observation protocol), not by role. Keep setting as the differentiator.

### B-09 (P2): Counselor SEL observations are dropped; SEL and Speech have no parent or teacher input

- `packages/prelearner/src/constructs.ts:745` maps `Counseling: "other"`. The SEL producer reads only `therapy_discipline='behavioral'` (speech-sel-producer.ts:445), and Speech reads only `'speech'` (:404).
- Parent and teacher COM-01 and COM-03 answers never feed speech_profile. Regulation answers never feed sel_profile.
- Impact: a school counselor's SEL input, and every family and classroom communication observation, are absent from the governed Speech and SEL sections.
- Fix: map Counseling to a SEL-eligible discipline. Decide explicitly whether parent and teacher constructs contribute as sources to SEL and Speech.

### B-10 (P2): The readiness gate checks only that three access fields exist

- `services/assessment-svc/src/services/baseline-readiness.ts:486-498`: requirement grade = `completedAt` plus non-empty communicationMode, deviceInteraction and responseMethod.
- All-"unknown" answers satisfy it (`:716-721` → `"submitted_with_declared_unknowns"`).
- The default set requires only the primary parent (`:1350-1366`). Teachers and therapists are never required by default.
- Impact: this is a valid "nobody is forced to guess" design. Still, the "strict" gate guarantees nothing measurement-relevant, and school input is optional for every learner by default.
- Fix: show the gate's actual contents in readiness UI and reports. Consider a district template that requires teacher input for school-enrolled learners.

### B-11 (P2): Legacy selection uses one global theta for all subjects

- `packages/adaptive-baseline/src/index.ts:368`: `const gap = Math.abs(it.difficulty - state.theta);`
- Discovery mode runs per section (baseline-discovery-session.ts:189-195). It is on only when `AIVO_BASELINE_DISCOVERY_SECTIONS` is "1" or "true" (baseline-coverage.ts:58-59), and that variable is not set anywhere in infra/.
- Impact: in legacy mode, a learner strong in math and weak in reading gets reading items at a math-driven difficulty. The per-subject estimate from 4 items is then less informative. Uneven profiles are common among the learners caregivers flag.
- Fix: use subject-conditional theta for selection, or enable discovery sections in production. Psychometrics owns this decision.

### B-12 (P1, data governance): No database RLS on caregiver and profile tables

- I found no `ENABLE ROW LEVEL SECURITY` in packages/db/drizzle or packages/db/migrations for any of these: `parent_assessments`, `teacher_assessments`, `therapist_assessments`, `assessment_evidence`, `assessment_bundle_snapshots`, `learner_adaptive_profiles`, `sensory_profiles`, `prek_observation_evidence`. RLS exists on the `web_*` mirrors (e.g. 0050_web_domain_rls.sql:62, 0110:8, 0113:8).
- `selectBundleSources` ignores its `tenantId` argument and filters by learnerId only (evidence-ledger.ts:81-91).
- Impact: tenant isolation for diagnoses, therapist notes and profiles depends entirely on application checks. One missed check exposes everything.
- Fix: add tenant RLS (FORCE) on these tables, and scope the ledger reads by tenant.

### B-13 (P1, data governance): Accepted caregivers can read diagnoses and school/therapy notes through parent insights

- `services/assessment-svc/src/routes/parent-insights.ts:46-58` allows the primary parent or any ACCEPTED `learner_caregivers` link.
- The response is built from the latest completed parent row of any submitter, plus every teacher and therapist row's strengths, challenges, observations and communication notes (:104-139). It includes `documentedConditions` (audited at :167).
- Impact: a babysitter or relative with a caregiver link sees reported diagnoses and clinical notes that the parent and school did not choose to share with them.
- Fix: limit caregiver access to their own submission and presentation supports. Require the primary parent's explicit sharing for diagnoses and professional notes.

### B-14 (P2, data governance): Revoked contributors keep shaping the profile and the baseline

- The evidence ledger (evidence-ledger.ts:87-111) and the access context (baseline-access-context.ts:618-623, 657-688) select completed rows by learner only. They do not join to a live `learner_caregivers`, `learner_teachers` or `learner_therapists` status.
- Impact: when a teacher or caregiver link ends, their answers still feed new synthesis revisions and baseline presentation.
- Fix: filter by live relationship status at read time, or mark rows from revoked contributors as historical.

### B-15 (P2): Role label rules are inconsistent between components (latent)

- parent-assessment.ts:296-297: any relationship except "parent" counts as "caregiver".
- evidence-extractor.ts:183-184 and evidence-ledger.ts:363: any relationship except "caregiver" counts as "parent".
- `submitterRelationship` is free text (parent-assessment.ts:245). Current web and mobile clients send only role names (RoleAssessmentRunner.tsx:184), so this is not hit today.
- Impact: if a client sends "grandparent", readiness and the evidence ledger give it opposite roles.
- Fix: one shared enum and normalizer for relationship.

---

## Inventory

### Caregiver instruments (current clients: web RoleAssessmentRunner / AssessmentInvitee, mobile AssessmentForm; all go through web BFF `/api/assessments/:id/submit` and then sync.ts)

| Respondent | Sections and constructs asked | Stored |
|---|---|---|
| Parent | educationContext (EDU-*), strengths (STR-01, INT-01), communication (COM-01, COM-AAC-01, ACC-01, ACC-SW-01, ACC-PARTNER-01), attention (EF-01 freq, REG-01, SEN-01), home (ADL-01 freq, REG-02, PRI-01, HIS-01, TRAN-01 for middle/high school), access intake (communicationMode, deviceInteraction, responseMethod) | parent_assessments (scalars + responses JSONB) |
| Caregiver | core sections, routines (ADL-02, COM-03 freq, REG-02, TRAN-01), access intake | parent_assessments (relationship "caregiver") |
| Teacher | core sections, classroom (APA-01/02 freq, ACM-01, RTI-01, CTX-01). Web sends only strengths, ACM-01, CTX-01 as columns; the rest stays in the responses bag | teacher_assessments |
| Therapist | core sections, service (SVC-01/02, REG-03, ACM-02, SVC-SLP/OT/PT/BCBA-01, MEAS-01). Web sends strengths, REG-01, ACM-02, MEAS-01 | therapist_assessments |
| Legacy parent draft | focus subjects, interests, sensory, energy, comfort (reading/math), goals | parent_assessments |
| Adults, PreK/K | skill-ladder observations | prek_observation_evidence |
| Family-svc | free-text observations | caregiver_observations |
| (no UI found) | sensory profile | sensory_profiles |

None of the current role instruments asks about academic skill level, working memory, task initiation, language receptive/expressive level or motor rating.

### Learner baseline

- **Engine:** `packages/adaptive-baseline` CAT (2-PL/3-PL SGD theta, SE stop 0.5, absolute cap 36, frustration ceiling, light-reading tie-break, 4-item subject floor).
- **Legacy selection:** bank subjects (comment at adaptive-baseline-runner.ts:94-95: "math, reading, writing, science, social studies + sel"), about 32 items. Discovery-v1 (off unless env set): math, ELA reading, ELA writing (IRT), SEL tasks (unscored), Speech (no learner tasks).
- **Outputs:**
  - global theta and per-subject theta: learner_profiles.subjectThetas
  - per-subject placements (independent and supported): learner_adaptive_profiles.academicPlacements
  - delivery levels per subject: curriculum alignment
  - processing latency, frustration rate, attention run length (telemetry)
  - exit ticket
  - speech_profile and sel_profile: from therapist rows only
- **No direct measure of** attention or executive function, adaptive skills, sensory needs or speech production.

### Caregiver-flagged domains the baseline cannot measure

- attention (EF-01), working memory and the other EF items
- adaptive routines (ADL-01/02)
- regulation and sensory
- communication in familiar settings (COM-03)
- academic participation (APA-01/02)
- transition and self-advocacy

These can enter the profile only as adult-reported fields, and B-03 shows the attention field is overridden.

### Baseline domains with no caregiver counterpart in the current instrument

- math, reading, writing, science, social studies: only the PRI-01 priority labels and HIS-01 "Dyslexia" relate to them, and neither is read for measurement.

---

## Infra and flags

- `infra/helm/aivo-service/values-production-assessment-svc.yaml:31-32` pins only `AIVO_BASELINE_ITEM_MODE: "reviewed_bank"`. The comment says production assessment-svc does not mount the enterprise flags ConfigMap, so code defaults apply:
  - `evidenceProfileSynthesis` defaults to true (packages/feature-flags/src/enterprise-flags.ts:325-328), so auto-synthesis is on.
  - `baselineLlmPersonalization` defaults to true (:305-309), but it is refused when the environment is prod-like.
- `AIVO_BASELINE_DISCOVERY_SECTIONS` (baseline-coverage.ts:58) and `AIVO_BASELINE_ALLOW_UNCALIBRATED_POOL` are not set anywhere in infra/, so legacy selection is the repo-declared production behaviour.
- `infra/k8s/base/enterprise/feature-flags-configmap.yaml:89,97` sets ADAPTIVE_BASELINE_V2 and LLM_PERSONALIZATION to true for the services that mount it.

## Could not verify

- Runtime cluster env: discovery sections or other variables could be set outside the repo.
- Whether the live bank tags reading items `lightReading`. That decides whether the read-aloud tie-break reduces reading items for flagged learners (B-04).
- How often reviewers approve synthesis revisions, which controls whether adult evidence ever governs lessons.
- Whether any non-web client sends free-text `submitterRelationship` (B-15).
- Consent before a teacher or therapist submits about a child. The baseline start is consent-gated (baseline-run.ts:951-993); the caregiver submit routes have no consent check in assessment-svc, and I did not trace the web BFF pre-collection gate.
- I read no test results and ran no tests. All findings come from reading code at 32cfd1e7.
