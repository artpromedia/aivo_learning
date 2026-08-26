# Activation v2 — content & terminology matrix

Voice: warm, competent educator-advocate (DS). Sentence case everywhere,
including buttons. Named tutors always capitalized. All strings live in
`i18n/activation.en.json` (namespace `activation.*`) and merge into
`apps/web/messages/en.json` + the 9 sibling catalogs.

| Concept | Say | Never say | Where |
| --- | --- | --- | --- |
| Provisional profile | "Starter learning profile" / "starter profile" | "diagnosis", "assessment results", "Virtual Brain" (yet) | D1–D2, store P3 |
| Mature profile | "Virtual Brain" (proper noun), "full profile" | "the algorithm", "AI model of your child" | F2 review item, store P4 |
| Snapshot | "quick questions", "snapshot" | "test", "screening", "evaluation" | C4–C5 |
| Consent | "consent", "your choice", "you approve" | "terms", "waiver", legalese in body copy | B1–B5, G1 |
| Partner AI | "outside AI helpers", "partner AI processing" | vendor brand names in-flow (live registry only in Settings → Privacy) | B3–B4 |
| Decline outcome | "full experience — Aivo's own models only" | any feature-loss threat | B4 |
| Learner | by nickname; "your learner/your child" (parent), first person "I/me" (learner UI) | "user", "student" (except school contexts), deficit framing | all |
| Support levels | "5 support levels", "Level N learner" | "low/high-functioning" | store, C3 |
| Money | store-localized price + "per learner / month"; "{n}-day free trial" | hard-coded renewal prices in copy, "only $…", urgency ("today!") | F1, store |
| Free plan | "Free" + what it includes (7 core tutors, 60 min/week) | "basic", "limited", "trial" | F1 |
| First session | "first activity", "a real win" | scores, percentiles, invented gains | E5, store P2 |
| Interruptions | "saved", "pick up where you left off" | blame ("you failed to…") | C5–C6, G1–G4 |
| Errors | "our end", "not your phone" + retry | error codes as headlines (codes go in detail line) | G4, D4, F1d |

Casing/format rules: numbers as hooks ("14 AI tutors", "5 support levels");
green-check bullet = included, red ✕ = never-do; emoji only as tutor/feature
signifiers (🔢 Nova, 🧠 Brain) — never decoration.
