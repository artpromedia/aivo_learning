# Design slice manifest (machine version: design-slices.json)

| Slice | Boards | Surface | Status |
|---|---|---|---|
| LP-FOUNDATIONS-00 | 1k | shared: `PlacementPrecisionLabel`, coverage chip, `ProfileRevisionBanner`, DTO types 2.0, copy roots | sliced |
| LP-PARENT-OVERVIEW-01 | 1a · 1b · 1c | web: header facts, `DiscoveryBundleProgress`, `SubjectPlacementOverview` | sliced |
| LP-PARENT-ACADEMIC-02 | 1a · 1b · 1c | web: `SubjectPlacementCard` (Math, ELA with reading/writing) | sliced |
| LP-PARENT-SPEECH-SEL-03 | 1a · 1b · 1c | web: `CommunicationProfileCard`, `SELProfileCard` incl. deferred/assessing/conflict bodies | sliced |
| LP-PARENT-DRAWER-04 | 1d | web: `SubjectEvidenceDrawer` | sliced |
| LP-NATIVE-05 | 1e · 1f · 1g | mobile: `LearningProfile` screen, deep link, offline, wrong learner, revoked | sliced |
| LP-CARE-TEAM-06 | 1h · 1i · 1j | web: `RoleScopedPlacementSummary` teacher/therapist/caregiver | sliced |
| LP-STATES-07 | 1k · 1b · 1c | web+mobile: full state matrix wiring, retry, 409 path | sliced |
| LP-LEARNER-08 | 1l | learner Discovery progress tile copy/visuals (no grades) | sliced |
| LP-RESPONSIVE-10 | 2a · 2b · 2c · 2d | web tablet/phone rules, teacher tile fallback, native tablet two-pane | sliced |
| LP-CERT-09 | all | axe, keyboard/VoiceOver/TalkBack, visual baselines 1440/768/390, i18n parity, P07 journey hooks | designed |

Recreation baseline: 0a (current production tab). Every slice: states → 03; fields → 20; props → 16; target files → 22; order → 26; backend gates → 28.

Code for every sliced row lives in `code-slices/` (see `code-slices/README.md` for the file map and the verify-before-merge list).
