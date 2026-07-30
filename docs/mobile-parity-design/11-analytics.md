# 11 · Analytics (namespace link_* / parity_*)

link_received {source, hasParams, hasQuery, hasFragment, ageMs}; link_resolved {screen, subview, mode}; link_recovery_shown {variant}; link_web_handoff {exceptionId}; link_dropped {reason} (target: 0 silent drops).
subview_entered {screen, subview, from: intent|tap}; context_reroot {sameLearner: bool}.
homework_session_{opened|resumed|capture_added{kind}|tutor_handoff|saved_exit|submitted|turned_in|failed{code}}; pin_gate_{shown|passed} {learnerPinned: true}.
quiz_{linked|details|started|resumed|submitted|result|gate{expired|not_assigned|completed}}.
teacher_quiz_{created|question_saved|reordered|published|unpublished|shared|results_viewed|duplicated|archived|v2_branch}.
grades_{score_edited|bulk_saved{rows, failures}|invalid{code}|conflict{resolution}|category_saved}.
curriculum_{unit_saved|validation_blocked{code}|published{scope}|conflict{resolution}}.
resource_{opened{via}|saved|progress{pct}|shared|related_tap}.
report_{filtered|requested{kind}|generating|ready|previewed|downloaded|shared|expired_regen|failed}.
onboarding_step_{viewed|completed|parked{reason}|skipped} {step}; onboarding_resumed {step}.
Privacy: opaque ids, no free text, learner events minimal (COPPA/FERPA).
North-star: deep-link success rate (rendered-requested-record / links received); guardrails: recovery rate by variant, silent-drop 0, subview-mismatch 0.
