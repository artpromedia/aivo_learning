# Teacher flow — AIVO Syllabus Builder
Prototype: `Teacher Syllabus Builder.dc.html` (rail = stages; Tweaks = MODEL_UNAVAILABLE).

## Entry points (all preserve upload/paste/author)
1. Header "✦ Build with AIVO" on /teacher/syllabus
2. IntakeModal 4th mode "Guide me" (7 start options incl. photograph, LMS import, course outline, answer-questions, resume saved session)
3. Parent request card "✦ Start with AIVO" (preloads learner/subject/grade/course/request id)
4. Classroom Sync "Turn imported topics into a curriculum draft"
5. Empty state "I don't have a formal syllabus"

## Stages
1. **Source** — source card: type, filename, ownership/provenance chip, malware→extraction→parse→draft pipeline states, retry, "Use another source"; prompt-injection notice (source = material, not instructions).
2. **What AIVO understood** — 10 structured facts, each stamped Confirmed-from-source / Inferred–needs-confirmation / Missing / Conflicts-with-AIVO / Verified-against-AIVO, with inline Confirm/Correct.
3. **Clarifying questions** — only unresolved items; structured controls first (segmented, select, date, number, multi-select, confirm/correct); resolved questions collapse with "Change".
4. **Proposal workbench** — desktop 3-pane: SourceEvidencePanel (anchored excerpt + confidence) | CurriculumProposalEditor (unit cards: topics, objectives, vocabulary, standards chips, low-confidence amber border + sentence) | assistant/validation. Controls: rename, reorder (↑↓, keyboardable), merge, split, add/remove, duration, edit objective, map standard, mark optional, restore AI proposal, compare with source, ✦ ask AIVO to revise (→ ProposalDiff → accept → receipt). Tablet: two-pane, source/validation in secondary panel. Phone: stacked flow, persistent proposal summary, one unit at a time.
5. **Standards validation** — statuses: Proposed-by-AI, Recognized, Valid, Unrecognized, Invalid, Pending-verification. Unrecognized = publish blocker with verified replacement chips + affected objectives. Pending = existing ack policy in PublishSheet. Copy: "Green means the district's catalogue confirmed it — nothing else."
6. **Pacing** — verified effective calendar; week grid with unit bars, breaks shaded, 🔒 locked units (AI never moves silently), overloaded weeks amber, unscheduled units dashed red, published-version overlap warning; drag + duration + lock + "Rebalance unlocked units" + "Restore AIVO suggestion".
7. **What AIVO will teach** — preview by classroom/learner/subject/date; "Same learning goal, different path" split card: class goal + standard (unchanged, left) vs ✦ AIVO adaptation (simpler language, visuals, chunks, read-aloud, alt response, worked examples); pacing week, source freshness, degradation state; privacy footer.
8. **Publish handoff** — summary (version, scope, dates, units/objectives, standards tallies, pacing issues, supersedes, parent-notification impact) + blockers; "Open publish sheet" → EXISTING PublishSheet + server-authoritative endpoint. The assistant never publishes.
