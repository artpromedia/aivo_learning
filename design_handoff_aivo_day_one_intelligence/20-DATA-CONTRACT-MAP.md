# Data contract map (per surface; ✱ = required backend addition → 28-…)

## Learner Today (L01/L02)
| UI | Contract field | State | Mutation | Gate | Fallback |
|---|---|---|---|---|---|
| Plan cards | planItems[]: {kind, tutorId, goalLearnerSafe, estMin, modes[], due, required, whyThis{}, altOptions[]} ✱(whyThis, altOptions) | live/stale/partial | POST plan/{id}/start·resume·choose | learner session | deterministic plan |
| Progress dots | planProgress {done,total} | live | — | — | hide counts (younger) |
| Sync chip | sourceEnvelope.state | live/partial/degraded | — | — | banner + queued writes |
| Why drawer | whyThis {toward, whyNow, help, unchanged, evidence[]} | live/not-enough | — | age policy hides probabilities | generic explain |

## Review / Idea (L03/L04)
retrievalCheck {skillId, delayDays, prompt, choices[], outcome: remembered|almost|restored, nextReviewAt} ✱(outcome vocabulary) · ideaCheck {hypothesisId learner-hidden, compareA/B, probe, lifecycle: checking|repairing|resolved, evidenceCount} — learner sees no IDs/terms.

## Studios (L05/L06)
oralReading {passageId, langCert, micState, uncertainSpans[{span, options[]}], results{celebrations[2], focus, replayOptIn}, retention} · mathWork {modes[], recognitionSpans[{alts[], confirmed}], steps[{expr, verified|uncertain}], firstDivergence, hintPolicy} ✱(uncertainSpans confirm API).

## Parent
familyOverview {weekProgress, levels[{subject, goal, independent, supported, freshness}], retained[], supportsSummary, checking[], attention[]} · profileRevision {rev, strengths, levels, diff[{kind,text,source}], confidence, conflicts, status} + approve/requestCorrection → receipt · supports[{required, whereUsed, evidenceCount, freshness, verdict, recommendation}] + parentSignal ✱ · planChanges[{what, why, evidence, unchanged, action}] · privacy {purposes[{key, ttl, enabled}], research, export, erase} → receipts.

## Teacher
classMap[{standard, pctInd, pctSup, pctBld, retained, freshness}] · queue[{learnerRef, type, urgency, reasonCodes[], evidence, constraint, proposed, expiry, status}] + approve/modify/dismiss(reason) ✱(receipt) · coPlan {items[{locked, source}], workload, learnerPreview} + approve · studio {inputs, gates[{key, pass, note}], sources[], certify, assign} · mediaCases[{kind, spans, permissions, resolve|reclassify|exclude}] · report rows explicitly separate activity/immediate/independent/supported/retained + Unknown.

## Care team
scope {relationship, goals[], evidence[]} · contribution {setting, observed, supportUsed, outcome, confidence, attribution} → CE receipt (never writes mastery) · supportChangeReview {proposal, uncertainty, requiredExclusions, decision} → receipt.

## Admin (aggregate only; drilldown = step-up + scope)
capabilities[{cap, surface, locale, worker, state, fallback, verifiedAt, owner}] ✱(verification receipts feed) · stateHealth metrics · retentionOps · detectorQuality (severity column mandatory) · multimodalPlanes · groundingGates · localeMatrix · supportEfficacy · planHealth · incidents[{sev, scope, learnerImpactCopy, actions: kill|rollback|hold — step-up + receipt}].
