"""ADR 0024 — deterministic dual-model routing for the AIVO tutoring plane.

The package is the ONE place a learner task is mapped to a serving pool:

  * :mod:`taxonomy`   — closed vocabularies (task types, pools, reason codes,
                        validation stages) and the typed RoutingSignals /
                        RoutingDecision contracts;
  * :mod:`flags`      — the feature flag, kill switch and staged rollout;
  * :mod:`policy`     — the deterministic routing rules (policy-versioned);
  * :mod:`router`     — flags + policy → one RoutingDecision per request;
  * :mod:`validation` — the educational validation pipeline the served
                        output must pass (schema, grounding, deterministic
                        math, citations, reading level, age, policy, claims,
                        hallucination indicators, answer leakage,
                        accessibility, safety escalation, PII);
  * :mod:`templates`  — the ten versioned prompt families and their typed
                        response schemas;
  * :mod:`orchestrator` — the bounded escalation / fallback flow;
  * :mod:`review_queue` — the human review queue high-impact tasks fail
                        safely into (never a silent downgrade);
  * :mod:`metrics`    — bounded-cardinality counters (no learner identity).

Nothing here talks to a model directly: the orchestrator reaches the
self-hosted plane only through ``services.self_hosted_route.try_self_hosted``
(the single sanctioned caller of the model-serving gateway).
"""
