# Routing-Policy Specification

Server-controlled editor over model-serving-svc policy store. Routes available: AIVO EduCore · optional AIVO Math · optional AIVO Code · hosted fallback · deterministic fallback.

Row fields: task class · tutor scope · primary model (deployment ref) · specialist model (or "not deployed (optional)") · fallback sequence (ordered chips: self-hosted → hosted → deterministic) · rollout ref · tenant policy overlay · latency budget · token budget · enabled state · policy version.

Change flow (mirrors platform-config console): draft → validate → diff → justify → step-up → apply/schedule → receipt. Policies are versioned (RP-n); the applied version + actor render in the console footer.

Hard prohibitions (schema-enforced at validation, not convention): no predicate on disability, diagnosis, race, ethnicity, religion, gender, socioeconomic status or any sensitive attribute — validation rejects the draft and the rejection is audited. No client-supplied model override parameter exists in any serving API. A blocked tutor (cert not run) renders its route as BLOCKED with deterministic-only fallback, disabled state, red tint.

States: loading, unavailable, draft-in-review, superseded (older version viewed read-only with banner), permission denied.
